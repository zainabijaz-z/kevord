import crypto from 'node:crypto';
import {Router, type Request, type Response} from 'express';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  decryptGitHubToken,
  encryptGitHubToken,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveOAuthSession,
} from '../lib/oauthHelpers.ts';
import {canOwnerManageUpdates, isOfficialOwnerEmail} from '../lib/ownerAccess.ts';
import {buildUnifiedDiff, type SiteFileChangeEntry, type SiteGitHubMeta} from '../lib/siteSnapshot.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_SCOPE = 'repo read:user';

const SAFE_SLUG_RE = /^[A-Za-z0-9_.-]{1,100}$/;
const SAFE_BRANCH_RE = /^[A-Za-z0-9_./-]{1,160}$/;
const MAX_COMPARE_FILES = 1500;
const MAX_DIFF_BYTES = 350_000;

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

export interface StoredGitHubAccount {
  id: string;
  ownerId: string;
  githubUserId: string;
  login: string;
  displayName: string;
  avatarUrl: string;
  htmlUrl: string;
  scope: string;
  encryptedToken: string;
  connectedAt: string;
  updatedAt: string;
}

export interface PublicGitHubAccount {
  id: string;
  githubUserId: string;
  login: string;
  displayName: string;
  avatarUrl: string;
  htmlUrl: string;
  scope: string;
  connectedAt: string;
}

const globalGhStore = globalThis as typeof globalThis & {
  __githubConnectionsMemory?: Map<string, StoredGitHubAccount>;
};
const memoryConnections = (globalGhStore.__githubConnectionsMemory ??= new Map());

function isMissingGitHubTableError(error: {message?: string; code?: string} | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /github_connections|schema cache|does not exist/i.test(error.message ?? '')
  );
}

function toPublicAccount(row: StoredGitHubAccount): PublicGitHubAccount {
  return {
    id: row.id,
    githubUserId: row.githubUserId,
    login: row.login,
    displayName: row.displayName,
    avatarUrl: row.avatarUrl,
    htmlUrl: row.htmlUrl,
    scope: row.scope,
    connectedAt: row.connectedAt,
  };
}

function mapDbConnectionRow(row: Record<string, unknown>): StoredGitHubAccount {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id ?? ''),
    githubUserId: String(row.github_user_id ?? ''),
    login: String(row.login ?? ''),
    displayName: String(row.display_name ?? row.login ?? ''),
    avatarUrl: String(row.avatar_url ?? ''),
    htmlUrl: String(row.html_url ?? ''),
    scope: String(row.scope ?? GITHUB_SCOPE),
    encryptedToken: String(row.encrypted_token ?? ''),
    connectedAt: String(row.connected_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function isSafeRepoName(fullName: string): {owner: string; repo: string} | null {
  const parts = fullName.trim().split('/');
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (!SAFE_SLUG_RE.test(owner) || !SAFE_SLUG_RE.test(repo)) return null;
  return {owner, repo};
}

function isSafeGitPath(filePath: string): boolean {
  const trimmed = filePath.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.includes('\\') || trimmed.includes('\0')) {
    return false;
  }
  const segments = trimmed.split('/');
  return segments.every((s) => s.length > 0 && s !== '.' && s !== '..');
}

function encodeGitHubPath(filePath: string): string {
  return filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

async function resolveOwnerCaller(
  req: Request,
  res: Response
): Promise<{id: string; fullName: string} | null> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return {id: 'preview-owner', fullName: 'Preview Owner'};
  }
  const user = await verifyBearerUser(req.headers.authorization);
  if (!user) {
    res.status(401).json({error: 'Valid authentication session required.'});
    return null;
  }
  const {data: profile} = await admin
    .from('profiles')
    .select('id, email, full_name, is_owner, is_manager')
    .eq('id', user.id)
    .maybeSingle();

  const email = String(profile?.email || user.email || '').trim().toLowerCase();
  const isOfficialOwner = isOfficialOwnerEmail(email);

  if (!profile || (!profile.is_owner && !profile.is_manager && !isOfficialOwner)) {
    res.status(403).json({error: 'Only Owners or Managers can manage website updates and GitHub.'});
    return null;
  }
  const allowed = await canOwnerManageUpdates(admin, String(profile.id), email);
  if (!allowed) {
    res.status(403).json({
      error: 'You do not have Updates access. Ask another Owner or Manager with Updates access to enable it.',
    });
    return null;
  }
  return {
    id: String(profile.id),
    fullName: isOfficialOwner
      ? 'KEVORD Official'
      : String(profile.full_name || email || 'Owner'),
  };
}

async function listConnectionsForOwner(ownerId: string): Promise<StoredGitHubAccount[]> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return Array.from(memoryConnections.values()).filter((c) => c.ownerId === ownerId);
  }
  const {data, error} = await admin
    .from('github_connections')
    .select('*')
    .eq('owner_id', ownerId)
    .order('connected_at', {ascending: false});

  if (error) {
    if (isMissingGitHubTableError(error)) {
      return Array.from(memoryConnections.values()).filter((c) => c.ownerId === ownerId);
    }
    throw new Error('Failed to load connected GitHub accounts.');
  }
  const rows = (data ?? []).map((r) => mapDbConnectionRow(r as Record<string, unknown>));
  for (const r of rows) {
    memoryConnections.set(r.id, r);
  }
  return rows;
}

export async function getOwnerGitHubConnection(
  ownerId: string,
  connectionId: string
): Promise<{account: StoredGitHubAccount; token: string} | null> {
  const all = await listConnectionsForOwner(ownerId);
  const account = all.find((c) => c.id === connectionId);
  if (!account) return null;
  const token = decryptGitHubToken(account.encryptedToken);
  if (!token) return null;
  return {account, token};
}

async function saveGitHubConnection(entry: Omit<StoredGitHubAccount, 'id'>): Promise<StoredGitHubAccount> {
  const admin = getSupabaseAdmin();
  const memKey = `${entry.ownerId}:${entry.githubUserId}`;
  const existingMem = Array.from(memoryConnections.values()).find(
    (c) => c.ownerId === entry.ownerId && c.githubUserId === entry.githubUserId
  );
  const fallbackRecord: StoredGitHubAccount = {
    id: existingMem?.id ?? crypto.randomUUID(),
    ...entry,
  };

  if (!admin) {
    memoryConnections.set(fallbackRecord.id, fallbackRecord);
    return fallbackRecord;
  }

  const {data, error} = await admin
    .from('github_connections')
    .upsert(
      {
        owner_id: entry.ownerId === 'preview-owner' ? null : entry.ownerId,
        github_user_id: entry.githubUserId,
        login: entry.login,
        display_name: entry.displayName,
        avatar_url: entry.avatarUrl || null,
        html_url: entry.htmlUrl || null,
        scope: entry.scope,
        encrypted_token: entry.encryptedToken,
        updated_at: entry.updatedAt,
      },
      {onConflict: 'owner_id,github_user_id'}
    )
    .select('*')
    .maybeSingle();

  if (error || !data) {
    if (isMissingGitHubTableError(error)) {
      memoryConnections.set(fallbackRecord.id, fallbackRecord);
      return fallbackRecord;
    }
    throw new Error(`Failed to persist GitHub connection (${memKey}).`);
  }

  const mapped = mapDbConnectionRow(data as Record<string, unknown>);
  memoryConnections.set(mapped.id, mapped);
  return mapped;
}

async function githubFetchJson<T>(
  path: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  headers.set('Accept', 'application/vnd.github+json');
  headers.set('X-GitHub-Api-Version', '2022-11-28');
  headers.set('User-Agent', 'Kevord-Updates-Manager');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const resp = await fetch(`${GITHUB_API_BASE}${path}`, {
    ...init,
    headers,
  });

  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg =
      typeof (payload as {message?: unknown})?.message === 'string'
        ? (payload as {message: string}).message
        : `GitHub API error (${resp.status})`;
    throw new Error(msg);
  }
  return payload as T;
}

interface GitHubTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
}

interface GitHubTreeResponse {
  sha: string;
  truncated?: boolean;
  tree: GitHubTreeItem[];
}

interface GitHubBlobResponse {
  content: string;
  encoding: string;
  size: number;
  sha: string;
}

function decodeBase64Utf8(rawBase64: string): {text: string; isBinary: boolean} {
  const clean = rawBase64.replace(/\s+/g, '');
  const buf = Buffer.from(clean, 'base64');
  // Detect binary content via NUL bytes
  const sampleLen = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) {
      return {text: `[Binary file, ${buf.byteLength.toLocaleString()} bytes]`, isBinary: true};
    }
  }
  return {text: buf.toString('utf8'), isBinary: false};
}

export async function handleGitHubOAuthCallback(req: Request, res: Response): Promise<void> {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  const pendingState = consumeOAuthState(state, stateNonce);
  if (error || !code || !pendingState) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, {errorMessage: error || 'Invalid or expired OAuth state.'}));
    return;
  }

  const clientId = (process.env['GITHUB_CLIENT_ID'] ?? '').trim();
  const clientSecret = (process.env['GITHUB_CLIENT_SECRET'] ?? '').trim();
  if (!clientId || !clientSecret) {
    res
      .status(500)
      .type('html')
      .send(
        renderOAuthCallbackHtml(false, {
          errorMessage: 'GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET are not configured.',
        })
      );
    return;
  }

  try {
    const tokenResp = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
      }),
    });

    const tokenData = (await tokenResp.json().catch(() => ({}))) as {
      access_token?: string;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const ghUser = await githubFetchJson<{
      id: number;
      login: string;
      name?: string | null;
      avatar_url?: string | null;
      html_url?: string | null;
    }>('/user', tokenData.access_token);

    const nowIso = new Date().toISOString();
    await saveGitHubConnection({
      ownerId: pendingState.ownerId,
      githubUserId: String(ghUser.id),
      login: ghUser.login,
      displayName: ghUser.name || ghUser.login,
      avatarUrl: ghUser.avatar_url || '',
      htmlUrl: ghUser.html_url || `https://github.com/${ghUser.login}`,
      scope: tokenData.scope || GITHUB_SCOPE,
      encryptedToken: encryptGitHubToken(tokenData.access_token),
      connectedAt: nowIso,
      updatedAt: nowIso,
    });

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveOAuthSession(sessionId, pendingState.ownerId, pendingState.ownerName);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.type('html').send(
      renderOAuthCallbackHtml(true, {
        accountLogin: ghUser.login,
        accountAvatarUrl: ghUser.avatar_url || '',
      })
    );
  } catch (err) {
    console.error('GitHub OAuth callback error:', err);
    // Avoid 502/503/504 (intercepted by AI Studio proxy warmup.html)
    res.status(500).type('html').send(
      renderOAuthCallbackHtml(false, {
        errorMessage: err instanceof Error ? err.message : 'GitHub token exchange failed.',
      })
    );
  }
}

export interface GitHubApplyCombineInput {
  ownerId: string;
  sourceAccountId: string;
  sourceRepo: string;
  sourceBranch: string;
  targetAccountId: string;
  targetRepo: string;
  targetBranch: string;
  commitMessage: string;
  operations: {
    path: string;
    action: 'add' | 'replace' | 'keep' | 'remove' | 'skip';
  }[];
}

export interface GitHubApplyCombineResult {
  githubMeta: SiteGitHubMeta;
  filesChanged: SiteFileChangeEntry[];
}

export async function executeGitHubRepoCombine(
  input: GitHubApplyCombineInput
): Promise<GitHubApplyCombineResult> {
  const srcParsed = isSafeRepoName(input.sourceRepo);
  const tgtParsed = isSafeRepoName(input.targetRepo);
  if (!srcParsed || !tgtParsed) {
    throw new Error('Invalid source or target repository name.');
  }
  if (!SAFE_BRANCH_RE.test(input.sourceBranch) || !SAFE_BRANCH_RE.test(input.targetBranch)) {
    throw new Error('Invalid source or target branch name.');
  }

  const [sourceConn, targetConn] = await Promise.all([
    getOwnerGitHubConnection(input.ownerId, input.sourceAccountId),
    getOwnerGitHubConnection(input.ownerId, input.targetAccountId),
  ]);
  if (!sourceConn) throw new Error('Source GitHub account is not connected or token expired.');
  if (!targetConn) throw new Error('Target GitHub account is not connected or token expired.');

  const activeOps = input.operations.filter(
    (op) =>
      isSafeGitPath(op.path) &&
      (op.action === 'add' || op.action === 'replace' || op.action === 'remove')
  );
  if (activeOps.length === 0) {
    throw new Error('Select at least one file to add, replace, or remove.');
  }

  // Fetch current HEAD refs and trees for both branches
  const [srcRef, tgtRef] = await Promise.all([
    githubFetchJson<{object: {sha: string}}>(
      `/repos/${srcParsed.owner}/${srcParsed.repo}/git/ref/heads/${encodeURIComponent(input.sourceBranch)}`,
      sourceConn.token
    ),
    githubFetchJson<{object: {sha: string}}>(
      `/repos/${tgtParsed.owner}/${tgtParsed.repo}/git/ref/heads/${encodeURIComponent(input.targetBranch)}`,
      targetConn.token
    ),
  ]);

  const [srcCommit, tgtCommit] = await Promise.all([
    githubFetchJson<{sha: string; tree: {sha: string}}>(
      `/repos/${srcParsed.owner}/${srcParsed.repo}/git/commits/${srcRef.object.sha}`,
      sourceConn.token
    ),
    githubFetchJson<{sha: string; tree: {sha: string}}>(
      `/repos/${tgtParsed.owner}/${tgtParsed.repo}/git/commits/${tgtRef.object.sha}`,
      targetConn.token
    ),
  ]);

  const [srcTree, tgtTree] = await Promise.all([
    githubFetchJson<GitHubTreeResponse>(
      `/repos/${srcParsed.owner}/${srcParsed.repo}/git/trees/${srcCommit.tree.sha}?recursive=1`,
      sourceConn.token
    ),
    githubFetchJson<GitHubTreeResponse>(
      `/repos/${tgtParsed.owner}/${tgtParsed.repo}/git/trees/${tgtCommit.tree.sha}?recursive=1`,
      targetConn.token
    ),
  ]);

  const srcBlobMap = new Map(
    srcTree.tree.filter((i) => i.type === 'blob').map((i) => [i.path, i])
  );
  const tgtBlobMap = new Map(
    tgtTree.tree.filter((i) => i.type === 'blob').map((i) => [i.path, i])
  );

  const newTreeItems: {
    path: string;
    mode: '100644' | '100755';
    type: 'blob';
    sha: string | null;
  }[] = [];

  const filesChanged: SiteFileChangeEntry[] = [];

  for (const op of activeOps) {
    if (op.action === 'remove') {
      const tgtItem = tgtBlobMap.get(op.path);
      if (!tgtItem) continue;
      newTreeItems.push({
        path: op.path,
        mode: tgtItem.mode === '100755' ? '100755' : '100644',
        type: 'blob',
        sha: null,
      });
      filesChanged.push({
        path: op.path,
        changeType: 'deleted',
        action: 'remove',
        targetSha: tgtItem.sha.slice(0, 12),
        sizeBytes: tgtItem.size,
      });
      continue;
    }

    const srcItem = srcBlobMap.get(op.path);
    if (!srcItem) continue;
    const tgtItem = tgtBlobMap.get(op.path);

    // Fetch blob content from source repo and create matching blob in target repo
    const srcBlob = await githubFetchJson<GitHubBlobResponse>(
      `/repos/${srcParsed.owner}/${srcParsed.repo}/git/blobs/${srcItem.sha}`,
      sourceConn.token
    );
    const createdBlob = await githubFetchJson<{sha: string}>(
      `/repos/${tgtParsed.owner}/${tgtParsed.repo}/git/blobs`,
      targetConn.token,
      {
        method: 'POST',
        body: JSON.stringify({
          content: srcBlob.content.replace(/\s+/g, ''),
          encoding: 'base64',
        }),
      }
    );

    newTreeItems.push({
      path: op.path,
      mode: srcItem.mode === '100755' ? '100755' : '100644',
      type: 'blob',
      sha: createdBlob.sha,
    });

    filesChanged.push({
      path: op.path,
      changeType: tgtItem ? 'modified' : 'added',
      action: tgtItem ? 'replace' : 'add',
      sourceOrigin: `${sourceConn.account.login}/${input.sourceRepo}@${input.sourceBranch}`,
      sourceSha: srcItem.sha.slice(0, 12),
      targetSha: tgtItem?.sha.slice(0, 12),
      sizeBytes: srcItem.size,
    });
  }

  if (newTreeItems.length === 0) {
    throw new Error('No valid file changes were found to apply.');
  }

  const createdTree = await githubFetchJson<{sha: string}>(
    `/repos/${tgtParsed.owner}/${tgtParsed.repo}/git/trees`,
    targetConn.token,
    {
      method: 'POST',
      body: JSON.stringify({
        base_tree: tgtCommit.tree.sha,
        tree: newTreeItems,
      }),
    }
  );

  const commitMessage =
    input.commitMessage.trim().slice(0, 240) ||
    `Combine ${sourceConn.account.login}/${input.sourceRepo}@${input.sourceBranch} into ${input.targetRepo}@${input.targetBranch}`;

  const createdCommit = await githubFetchJson<{sha: string; html_url: string}>(
    `/repos/${tgtParsed.owner}/${tgtParsed.repo}/git/commits`,
    targetConn.token,
    {
      method: 'POST',
      body: JSON.stringify({
        message: commitMessage,
        tree: createdTree.sha,
        parents: [tgtCommit.sha],
      }),
    }
  );

  await githubFetchJson(
    `/repos/${tgtParsed.owner}/${tgtParsed.repo}/git/refs/heads/${encodeURIComponent(input.targetBranch)}`,
    targetConn.token,
    {
      method: 'PATCH',
      body: JSON.stringify({sha: createdCommit.sha, force: false}),
    }
  );

  return {
    githubMeta: {
      sourceAccountId: sourceConn.account.id,
      sourceAccountLogin: sourceConn.account.login,
      sourceRepo: input.sourceRepo,
      sourceBranch: input.sourceBranch,
      sourceCommitSha: srcCommit.sha.slice(0, 12),
      targetAccountId: targetConn.account.id,
      targetAccountLogin: targetConn.account.login,
      targetRepo: input.targetRepo,
      targetBranch: input.targetBranch,
      resultCommitSha: createdCommit.sha.slice(0, 12),
      resultCommitUrl:
        createdCommit.html_url ||
        `https://github.com/${tgtParsed.owner}/${tgtParsed.repo}/commit/${createdCommit.sha}`,
      commitMessage,
    },
    filesChanged,
  };
}

export function createGitHubRouter(): Router {
  const router = Router();

  // GET /api/github/status — returns whether GitHub OAuth env vars are configured + connected accounts
  router.get('/status', async (req, res) => {
    const owner = await resolveOwnerCaller(req, res);
    if (!owner) return;

    const clientId = (process.env['GITHUB_CLIENT_ID'] ?? '').trim();
    const clientSecret = (process.env['GITHUB_CLIENT_SECRET'] ?? '').trim();
    const configured = Boolean(clientId && clientSecret);

    try {
      const accounts = await listConnectionsForOwner(owner.id);
      res.json({
        configured,
        callbackUrl: getRedirectUri('/auth/callback'),
        accounts: accounts.map(toPublicAccount),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load GitHub status.',
      });
    }
  });

  // GET /api/github/auth/url — returns GitHub OAuth authorize URL for popup login
  router.get('/auth/url', async (req, res) => {
    const owner = await resolveOwnerCaller(req, res);
    if (!owner) return;

    const clientId = (process.env['GITHUB_CLIENT_ID'] ?? '').trim();
    const clientSecret = (process.env['GITHUB_CLIENT_SECRET'] ?? '').trim();
    if (!clientId || !clientSecret) {
      res.status(400).json({
        error:
          'GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be set in AI Studio Settings > Secrets to connect GitHub accounts.',
      });
      return;
    }

    const {state, nonce} = createOAuthState({
      ownerId: owner.id,
      ownerName: owner.fullName,
    });

    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: GITHUB_SCOPE,
      state,
      allow_signup: 'true',
    });

    res.json({url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}`});
  });

  // POST /api/github/accounts/:id/disconnect
  router.post('/accounts/:id/disconnect', async (req, res) => {
    const owner = await resolveOwnerCaller(req, res);
    if (!owner) return;

    // Enforce origin check if cookie session is present without Bearer header
    if (!req.headers.authorization && !isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({error: 'Forbidden origin.'});
      return;
    }

    const connectionId = String(req.params.id ?? '').trim();
    const admin = getSupabaseAdmin();
    memoryConnections.delete(connectionId);

    if (admin) {
      const {error} = await admin
        .from('github_connections')
        .delete()
        .eq('id', connectionId)
        .eq('owner_id', owner.id);
      if (error && !isMissingGitHubTableError(error)) {
        res.status(500).json({error: 'Failed to disconnect GitHub account.'});
        return;
      }
    }

    res.json({ok: true});
  });

  // GET /api/github/accounts/:id/repos
  router.get('/accounts/:id/repos', async (req, res) => {
    const owner = await resolveOwnerCaller(req, res);
    if (!owner) return;

    const conn = await getOwnerGitHubConnection(owner.id, String(req.params.id ?? ''));
    if (!conn) {
      res.status(404).json({error: 'GitHub account not found or token unavailable.'});
      return;
    }

    try {
      const repos = await githubFetchJson<
        {
          id: number;
          name: string;
          full_name: string;
          private: boolean;
          default_branch: string;
          updated_at: string;
          html_url: string;
          owner: {login: string};
        }[]
      >('/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member', conn.token);

      res.json({
        repos: repos.map((r) => ({
          id: r.id,
          name: r.name,
          fullName: r.full_name,
          ownerLogin: r.owner.login,
          isPrivate: Boolean(r.private),
          defaultBranch: r.default_branch || 'main',
          updatedAt: r.updated_at,
          htmlUrl: r.html_url,
        })),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to list GitHub repositories.',
      });
    }
  });

  // GET /api/github/accounts/:id/branches?repo=owner/name
  router.get('/accounts/:id/branches', async (req, res) => {
    const owner = await resolveOwnerCaller(req, res);
    if (!owner) return;

    const repoFull = String(req.query.repo ?? '');
    const parsed = isSafeRepoName(repoFull);
    if (!parsed) {
      res.status(400).json({error: 'Invalid repository name.'});
      return;
    }

    const conn = await getOwnerGitHubConnection(owner.id, String(req.params.id ?? ''));
    if (!conn) {
      res.status(404).json({error: 'GitHub account not found.'});
      return;
    }

    try {
      const branches = await githubFetchJson<{name: string; commit: {sha: string}}[]>(
        `/repos/${parsed.owner}/${parsed.repo}/branches?per_page=100`,
        conn.token
      );
      res.json({
        branches: branches.map((b) => ({
          name: b.name,
          sha: b.commit.sha.slice(0, 12),
        })),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to list branches.',
      });
    }
  });

  // POST /api/github/compare — compares file trees between any two connected accounts/repos/branches
  router.post('/compare', async (req, res) => {
    const owner = await resolveOwnerCaller(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const sourceAccountId = String(body.sourceAccountId ?? '');
    const sourceRepo = String(body.sourceRepo ?? '');
    const sourceBranch = String(body.sourceBranch ?? 'main');
    const targetAccountId = String(body.targetAccountId ?? '');
    const targetRepo = String(body.targetRepo ?? '');
    const targetBranch = String(body.targetBranch ?? 'main');

    const srcParsed = isSafeRepoName(sourceRepo);
    const tgtParsed = isSafeRepoName(targetRepo);
    if (!srcParsed || !tgtParsed) {
      res.status(400).json({error: 'Select valid source and target repositories.'});
      return;
    }
    if (!SAFE_BRANCH_RE.test(sourceBranch) || !SAFE_BRANCH_RE.test(targetBranch)) {
      res.status(400).json({error: 'Select valid source and target branches.'});
      return;
    }

    const [srcConn, tgtConn] = await Promise.all([
      getOwnerGitHubConnection(owner.id, sourceAccountId),
      getOwnerGitHubConnection(owner.id, targetAccountId),
    ]);
    if (!srcConn || !tgtConn) {
      res.status(404).json({error: 'Both source and target GitHub accounts must be connected.'});
      return;
    }

    try {
      const [srcRef, tgtRef] = await Promise.all([
        githubFetchJson<{object: {sha: string}}>(
          `/repos/${srcParsed.owner}/${srcParsed.repo}/git/ref/heads/${encodeURIComponent(sourceBranch)}`,
          srcConn.token
        ),
        githubFetchJson<{object: {sha: string}}>(
          `/repos/${tgtParsed.owner}/${tgtParsed.repo}/git/ref/heads/${encodeURIComponent(targetBranch)}`,
          tgtConn.token
        ),
      ]);

      const [srcTree, tgtTree] = await Promise.all([
        githubFetchJson<GitHubTreeResponse>(
          `/repos/${srcParsed.owner}/${srcParsed.repo}/git/trees/${srcRef.object.sha}?recursive=1`,
          srcConn.token
        ),
        githubFetchJson<GitHubTreeResponse>(
          `/repos/${tgtParsed.owner}/${tgtParsed.repo}/git/trees/${tgtRef.object.sha}?recursive=1`,
          tgtConn.token
        ),
      ]);

      const srcMap = new Map(
        srcTree.tree.filter((i) => i.type === 'blob').map((i) => [i.path, i])
      );
      const tgtMap = new Map(
        tgtTree.tree.filter((i) => i.type === 'blob').map((i) => [i.path, i])
      );

      const allPaths = Array.from(new Set([...srcMap.keys(), ...tgtMap.keys()])).sort();
      const files = allPaths.slice(0, MAX_COMPARE_FILES).map((filePath) => {
        const s = srcMap.get(filePath);
        const t = tgtMap.get(filePath);
        if (s && !t) {
          return {
            path: filePath,
            changeType: 'added' as const,
            defaultAction: 'add' as const,
            sourceSha: s.sha.slice(0, 12),
            sourceSize: s.size ?? 0,
            targetSize: 0,
          };
        }
        if (!s && t) {
          return {
            path: filePath,
            changeType: 'deleted' as const,
            defaultAction: 'keep' as const,
            targetSha: t.sha.slice(0, 12),
            sourceSize: 0,
            targetSize: t.size ?? 0,
          };
        }
        if (s && t && s.sha !== t.sha) {
          return {
            path: filePath,
            changeType: 'modified' as const,
            defaultAction: 'replace' as const,
            sourceSha: s.sha.slice(0, 12),
            targetSha: t.sha.slice(0, 12),
            sourceSize: s.size ?? 0,
            targetSize: t.size ?? 0,
          };
        }
        return {
          path: filePath,
          changeType: 'unchanged' as const,
          defaultAction: 'skip' as const,
          sourceSha: s?.sha.slice(0, 12),
          targetSha: t?.sha.slice(0, 12),
          sourceSize: s?.size ?? 0,
          targetSize: t?.size ?? 0,
        };
      });

      const summary = {
        added: files.filter((f) => f.changeType === 'added').length,
        modified: files.filter((f) => f.changeType === 'modified').length,
        targetOnly: files.filter((f) => f.changeType === 'deleted').length,
        unchanged: files.filter((f) => f.changeType === 'unchanged').length,
        truncated: allPaths.length > MAX_COMPARE_FILES || Boolean(srcTree.truncated || tgtTree.truncated),
      };

      res.json({
        sourceCommitSha: srcRef.object.sha.slice(0, 12),
        targetCommitSha: tgtRef.object.sha.slice(0, 12),
        summary,
        files,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compare repositories.',
      });
    }
  });

  // POST /api/github/diff — fetches exact line-level diff for one file across accounts/repos
  router.post('/diff', async (req, res) => {
    const owner = await resolveOwnerCaller(req, res);
    if (!owner) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const filePath = String(body.path ?? '');
    if (!isSafeGitPath(filePath)) {
      res.status(400).json({error: 'Invalid file path.'});
      return;
    }

    const srcParsed = isSafeRepoName(String(body.sourceRepo ?? ''));
    const tgtParsed = isSafeRepoName(String(body.targetRepo ?? ''));
    if (!srcParsed || !tgtParsed) {
      res.status(400).json({error: 'Invalid repository name.'});
      return;
    }

    const sourceBranch = String(body.sourceBranch ?? 'main');
    const targetBranch = String(body.targetBranch ?? 'main');
    if (!SAFE_BRANCH_RE.test(sourceBranch) || !SAFE_BRANCH_RE.test(targetBranch)) {
      res.status(400).json({error: 'Invalid branch name.'});
      return;
    }

    const [srcConn, tgtConn] = await Promise.all([
      getOwnerGitHubConnection(owner.id, String(body.sourceAccountId ?? '')),
      getOwnerGitHubConnection(owner.id, String(body.targetAccountId ?? '')),
    ]);
    if (!srcConn || !tgtConn) {
      res.status(404).json({error: 'GitHub accounts not connected.'});
      return;
    }

    const fetchTextFile = async (
      repo: {owner: string; repo: string},
      branch: string,
      token: string
    ): Promise<string> => {
      try {
        const resp = await githubFetchJson<{content?: string; size?: number; encoding?: string}>(
          `/repos/${repo.owner}/${repo.repo}/contents/${encodeGitHubPath(filePath)}?ref=${encodeURIComponent(branch)}`,
          token
        );
        if ((resp.size ?? 0) > MAX_DIFF_BYTES) {
          return `[File too large for inline diff: ${(resp.size ?? 0).toLocaleString()} bytes]`;
        }
        if (resp.content && resp.encoding === 'base64') {
          return decodeBase64Utf8(resp.content).text;
        }
        return '';
      } catch {
        return '';
      }
    };

    try {
      const [sourceText, targetText] = await Promise.all([
        fetchTextFile(srcParsed, sourceBranch, srcConn.token),
        fetchTextFile(tgtParsed, targetBranch, tgtConn.token),
      ]);
      const diff = buildUnifiedDiff(targetText, sourceText, 280);
      res.json({
        path: filePath,
        ...diff,
        sourceLength: sourceText.length,
        targetLength: targetText.length,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build file diff.',
      });
    }
  });

  return router;
}
