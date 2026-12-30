import cookieParser from 'cookie-parser';
import express, {type Express, type NextFunction, type Request, type Response} from 'express';
import {createAuthRouter} from './routes/auth.ts';
import {createBillingRouter} from './routes/billing.ts';
import {createBrandingRouter} from './routes/branding.ts';
import {createCommunitiesRouter} from './routes/communities.ts';
import {createCoursesRouter} from './routes/courses.ts';
import {createGitHubRouter, handleGitHubOAuthCallback} from './routes/github.ts';
import {createNotificationsRouter} from './routes/notifications.ts';
import {createOpportunitiesRouter} from './routes/opportunities.ts';
import {createPassportRequestsRouter} from './routes/passportRequests.ts';
import {createPostsRouter, fetchPublicPostsForAuthor} from './routes/posts.ts';
import {createProfilesRouter, mapProfileRow} from './routes/profiles.ts';
import {createSiteUpdatesRouter, isCustomHtmlOverrideLive} from './routes/siteUpdates.ts';
import {createSupportersRouter} from './routes/supporters.ts';
import {createVentRouter} from './routes/vent.ts';
import {createOfficialRouter} from './routes/official.ts';
import {createEcosystemRouter} from './routes/ecosystem.ts';
import {createLiveEventsRouter} from './lib/liveEvents.ts';
import {isSessionActive} from './lib/activeSessions.ts';
import {isOfficialOwnerEmail} from './lib/ownerAccess.ts';
import {resolveDualPassportFlags} from './lib/passportFlags.ts';
import {
  getSupabaseAdmin,
  getSupabaseConfigStatus,
  verifyBearerUser,
} from './lib/supabaseAdmin.ts';

const privilegedRoleCache = new Map<
  string,
  {isPrivileged: boolean; expiresAt: number}
>();

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = await verifyBearerUser(req.headers.authorization);
  if (!user) {
    res.status(401).json({error: 'Valid authentication session required.'});
    return;
  }
  res.locals.user = user;
  next();
}

export function escapeXml(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function escapeHtml(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function seoSlug(val: string): string {
  return String(val ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

export function resolvePublicBaseUrl(req: Request): string {
  const candidates = [
    process.env.APP_URL,
    process.env.URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : '',
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  ];
  for (const raw of candidates) {
    const envUrl = String(raw ?? '').trim().replace(/\/+$/, '');
    if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
      return envUrl;
    }
  }
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

export function createExpressApp(options?: {includeApiFallback?: boolean}): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({limit: '4mb'}));
  app.use(cookieParser());
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  // GitHub OAuth callback (both with and without trailing slash)
  app.get(['/auth/callback', '/auth/callback/'], (req, res) => {
    void handleGitHubOAuthCallback(req, res);
  });

  app.use('/api/auth', createAuthRouter());

  // Enforce single active session per account on all authenticated non-auth API routes
  app.use('/api', async (req, res, next) => {
    if (req.path === '/health' || req.path === '/branding' || req.path === '/events') {
      next();
      return;
    }
    if (req.path.startsWith('/passport/verify/')) {
      next();
      return;
    }
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next();
      return;
    }
    let user = await verifyBearerUser(authHeader);
    if (!user) {
      next();
      return;
    }
    const sessionId = String(req.headers['x-session-id'] ?? '').trim();
    let userMeta =
      (user.user_metadata as Record<string, unknown> | undefined) ?? null;
    if (!isSessionActive(user.id, sessionId, userMeta)) {
      // Never evict from a potentially stale cached token snapshot — re-verify live once
      const freshUser = await verifyBearerUser(authHeader, {forceRefresh: true});
      if (!freshUser) {
        next();
        return;
      }
      user = freshUser;
      userMeta =
        (user.user_metadata as Record<string, unknown> | undefined) ?? null;
      if (!isSessionActive(user.id, sessionId, userMeta)) {
        res.status(401).json({
          error: 'Someone else logged in to your account from another browser or device.',
          code: 'SESSION_REPLACED',
        });
        return;
      }
    }
    res.locals.user = user;
    next();
  });

  // Enforce server-side lockout for non-Owner/non-Manager callers whenever a custom HTML page is live
  app.use('/api', async (req, res, next) => {
    if (
      req.path === '/health' ||
      req.path === '/branding' ||
      req.path === '/events' ||
      req.path === '/site-updates/live' ||
      req.path === '/site-updates/history' ||
      req.path.startsWith('/site-updates/custom-html/') ||
      req.path.startsWith('/auth/')
    ) {
      next();
      return;
    }

    let isLive = false;
    try {
      isLive = await isCustomHtmlOverrideLive();
    } catch {
      isLive = false;
    }
    if (!isLive) {
      next();
      return;
    }

    let user = res.locals.user as {id: string} | undefined;
    if (!user && req.headers.authorization?.startsWith('Bearer ')) {
      user = (await verifyBearerUser(req.headers.authorization)) ?? undefined;
    }
    if (!user) {
      res.status(503).json({
        error: 'This site is temporarily updated.',
        code: 'SITE_OVERRIDE_LIVE',
      });
      return;
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({
        error: 'This site is temporarily updated.',
        code: 'SITE_OVERRIDE_LIVE',
      });
      return;
    }

    const cacheKey = user.id;
    const cachedRole = privilegedRoleCache.get(cacheKey);
    const now = Date.now();
    if (cachedRole && cachedRole.expiresAt > now) {
      if (cachedRole.isPrivileged) {
        next();
        return;
      }
      res.status(503).json({
        error: 'This site is temporarily updated.',
        code: 'SITE_OVERRIDE_LIVE',
      });
      return;
    }

    let row: {is_owner?: boolean | null; is_manager?: boolean | null} | null = null;
    const withMgr = await admin
      .from('profiles')
      .select('is_owner, is_manager')
      .eq('id', user.id)
      .maybeSingle();
    if (withMgr.error) {
      const fallback = await admin
        .from('profiles')
        .select('is_owner')
        .eq('id', user.id)
        .maybeSingle();
      row = (fallback.data as {is_owner?: boolean | null} | null) ?? null;
    } else {
      row =
        (withMgr.data as {is_owner?: boolean | null; is_manager?: boolean | null} | null) ??
        null;
    }

    const userWithEmail = user as {id: string; email?: string | null};
    const isPrivileged = Boolean(
      row?.is_owner || row?.is_manager || isOfficialOwnerEmail(userWithEmail.email)
    );
    if (privilegedRoleCache.size >= 500) {
      const oldest = privilegedRoleCache.keys().next().value;
      if (oldest) privilegedRoleCache.delete(oldest);
    }
    privilegedRoleCache.set(cacheKey, {
      isPrivileged,
      expiresAt: now + 5_000,
    });

    if (isPrivileged) {
      next();
      return;
    }

    res.status(503).json({
      error: 'This site is temporarily updated.',
      code: 'SITE_OVERRIDE_LIVE',
    });
  });

  app.use('/api/profiles', createProfilesRouter());
  app.use('/api/posts', createPostsRouter());
  app.use('/api/communities', createCommunitiesRouter());
  app.use('/api/courses', createCoursesRouter());
  app.use('/api/opportunities', createOpportunitiesRouter());
  app.use('/api/notifications', createNotificationsRouter());
  app.use('/api/supporters', createSupportersRouter());
  app.use('/api/vent', createVentRouter());
  app.use('/api/billing', createBillingRouter());
  app.use('/api/branding', createBrandingRouter());
  app.use('/api/passport-requests', createPassportRequestsRouter());
  app.use('/api/github', createGitHubRouter());
  app.use('/api/site-updates', createSiteUpdatesRouter());
  app.use('/api/official', createOfficialRouter());
  app.use('/api/ecosystem', createEcosystemRouter());
  app.use('/api/events', createLiveEventsRouter());

  // Health & Supabase configuration check
  app.get('/api/health', (_req, res) => {
    const status = getSupabaseConfigStatus();
    res.json({
      ok: true,
      supabaseConfigured: status.configured,
      hasClientConfig: status.hasClientConfig,
      missingEnv: status.missingEnv,
    });
  });

  // Public read-only e-Passport verification lookup
  app.get('/api/passport/verify/:passportId', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured yet.'});
      return;
    }

    const passportId = String(req.params.passportId ?? '').trim().toUpperCase();
    if (!/^[A-Z]{2,4}-\d{4,8}$/.test(passportId)) {
      res.status(400).json({error: 'Invalid passport ID format.'});
      return;
    }

    const {data, error} = await admin
      .from('profiles')
      .select('*')
      .eq('passport_id', passportId)
      .maybeSingle();

    if (error) {
      res.status(500).json({error: 'Failed to look up passport.'});
      return;
    }
    const passportFlags = data ? resolveDualPassportFlags(data) : null;
    if (!data || !passportFlags?.hasPassport) {
      res.status(404).json({error: 'Verified e-Passport not found.'});
      return;
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const [{count}, authorPosts] = await Promise.all([
      admin
        .from('supporter_requests')
        .select('id', {count: 'exact', head: true})
        .eq('status', 'accepted')
        .or(`sender_id.eq.${data.id},recipient_id.eq.${data.id}`),
      fetchPublicPostsForAuthor(admin, data.id),
    ]);

    res.json({
      passport: mapProfileRow(data, count ?? 0),
      posts: authorPosts,
    });
  });

  app.get('/api/me', requireAuth, (_req, res) => {
    const user = res.locals.user;
    res.json({id: user.id, email: user.email});
  });

  // Global /api 404 JSON fallback
  if (options?.includeApiFallback !== false) {
    app.use('/api', (_req, res) => {
      res.status(404).json({error: 'API route not found.'});
    });
  }

  // SEO: robots.txt
  app.get('/robots.txt', (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const lines = [
      'User-agent: *',
      'Allow: /',
      'Allow: /communities',
      'Allow: /courses',
      'Allow: /opportunities',
      'Allow: /supporters',
      'Allow: /e-passport',
      'Allow: /official',
      'Allow: /marketplace',
      'Allow: /collaboration',
      'Allow: /events',
      'Allow: /skill-exchange',
      'Allow: /organizations',
      'Allow: /credentials',
      'Allow: /profile/',
      'Disallow: /requests',
      'Disallow: /updates',
      'Disallow: /settings',
      'Disallow: /saved',
      'Disallow: /api/',
      'Disallow: /auth/callback',
      `Sitemap: ${baseUrl}/sitemap.xml`,
    ];
    res.type('text/plain').send(lines.join('\n') + '\n');
  });

  // SEO: dynamic sitemap.xml
  app.get('/sitemap.xml', async (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const urls: {loc: string; priority: string; changefreq: string}[] = [
      {loc: `${baseUrl}/`, priority: '1.0', changefreq: 'daily'},
      {loc: `${baseUrl}/communities`, priority: '0.9', changefreq: 'daily'},
      {loc: `${baseUrl}/courses`, priority: '0.9', changefreq: 'daily'},
      {loc: `${baseUrl}/opportunities`, priority: '0.9', changefreq: 'daily'},
      {loc: `${baseUrl}/marketplace`, priority: '0.8', changefreq: 'daily'},
      {loc: `${baseUrl}/collaboration`, priority: '0.8', changefreq: 'daily'},
      {loc: `${baseUrl}/official`, priority: '0.9', changefreq: 'daily'},
      {loc: `${baseUrl}/events`, priority: '0.8', changefreq: 'weekly'},
      {loc: `${baseUrl}/organizations`, priority: '0.8', changefreq: 'weekly'},
      {loc: `${baseUrl}/supporters`, priority: '0.7', changefreq: 'weekly'},
      {loc: `${baseUrl}/e-passport`, priority: '0.8', changefreq: 'weekly'},
    ];

    const admin = getSupabaseAdmin();
    if (admin) {
      const [commRes, courseRes, oppRes, profRes] = await Promise.allSettled([
        admin.from('communities').select('id, name').limit(500),
        admin.from('courses').select('id, title').limit(500),
        admin.from('opportunities').select('id, title').limit(500),
        admin.from('profiles').select('id, passport_id').limit(500),
      ]);

      if (commRes.status === 'fulfilled' && Array.isArray(commRes.value.data)) {
        for (const c of commRes.value.data as {id?: string; name?: string}[]) {
          if (!c.id) continue;
          const s = seoSlug(c.name || '');
          const seg = s ? `${s}--${encodeURIComponent(c.id)}` : encodeURIComponent(c.id);
          urls.push({loc: `${baseUrl}/communities/${seg}`, priority: '0.8', changefreq: 'weekly'});
        }
      }
      if (courseRes.status === 'fulfilled' && Array.isArray(courseRes.value.data)) {
        for (const c of courseRes.value.data as {id?: string; title?: string}[]) {
          if (!c.id) continue;
          const s = seoSlug(c.title || '');
          const seg = s ? `${s}--${encodeURIComponent(c.id)}` : encodeURIComponent(c.id);
          urls.push({loc: `${baseUrl}/courses/${seg}`, priority: '0.8', changefreq: 'weekly'});
        }
      }
      if (oppRes.status === 'fulfilled' && Array.isArray(oppRes.value.data)) {
        for (const o of oppRes.value.data as {id?: string; title?: string}[]) {
          if (!o.id) continue;
          const s = seoSlug(o.title || '');
          const seg = s ? `${s}--${encodeURIComponent(o.id)}` : encodeURIComponent(o.id);
          urls.push({loc: `${baseUrl}/opportunities/${seg}`, priority: '0.8', changefreq: 'daily'});
        }
      }
      if (profRes.status === 'fulfilled' && Array.isArray(profRes.value.data)) {
        for (const p of profRes.value.data as {id?: string; passport_id?: string | null}[]) {
          const passportId = String(p.passport_id ?? '').trim().toUpperCase();
          const key = passportId || String(p.id ?? '').trim();
          if (!key) continue;
          urls.push({
            loc: `${baseUrl}/profile/${encodeURIComponent(key)}`,
            priority: '0.6',
            changefreq: 'weekly',
          });
        }
      }
    }

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url><loc>${escapeXml(u.loc)}</loc><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`
      ),
      '</urlset>',
    ].join('\n');

    res.type('application/xml').send(xml);
  });

  return app;
}
