import crypto from 'node:crypto';
import {Router, type Request, type Response} from 'express';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

export type EcosystemKind =
  | 'service'
  | 'freelance_project'
  | 'marketplace_order'
  | 'collab_project'
  | 'collab_invitation'
  | 'collab_task'
  | 'event'
  | 'skill_exchange'
  | 'organization'
  | 'saved_item';

export interface EcosystemRecord {
  id: string;
  kind: EcosystemKind;
  ownerId: string;
  status: string;
  title: string;
  payload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

const VALID_KINDS = new Set<EcosystemKind>([
  'service',
  'freelance_project',
  'marketplace_order',
  'collab_project',
  'collab_invitation',
  'collab_task',
  'event',
  'skill_exchange',
  'organization',
  'saved_item',
]);

function isMissingEcosystemError(error: {code?: string; message?: string} | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /ecosystem_records|schema cache|does not exist/i.test(error.message ?? '')
  );
}

const nowIso = (offsetHours = 0) =>
  new Date(Date.now() + offsetHours * 3600 * 1000).toISOString();

const memoryRecords: EcosystemRecord[] = [
  // Services
  {
    id: 'svc-1',
    kind: 'service',
    ownerId: 'sup-7',
    status: 'active',
    title: 'Design System & Accessibility Audit',
    payload: {
      providerName: 'Nadia Brooks',
      providerInitials: 'NB',
      category: 'Design & UI',
      priceLabel: 'PKR 45,000',
      deliveryDays: '5 days',
      description:
        'Full WCAG 2.1 AA review, spacing/type token consolidation, and component remediation roadmap for React/Tailwind apps.',
    },
    createdAt: nowIso(-36),
    updatedAt: nowIso(-36),
  },
  {
    id: 'svc-2',
    kind: 'service',
    ownerId: 'sup-8',
    status: 'active',
    title: 'API Architecture & Postgres Indexing Review',
    payload: {
      providerName: 'Daniel Park',
      providerInitials: 'DP',
      category: 'Backend & Cloud',
      priceLabel: 'PKR 60,000',
      deliveryDays: '7 days',
      description:
        'Query plan profiling, idempotent webhook review, connection pooling guidance, and zero-downtime migration checklist.',
    },
    createdAt: nowIso(-20),
    updatedAt: nowIso(-20),
  },
  // Freelance Projects
  {
    id: 'fl-1',
    kind: 'freelance_project',
    ownerId: 'sup-25',
    status: 'open',
    title: 'Build OAuth PKCE Verification Flow',
    payload: {
      clientName: 'Aisha Khan',
      budgetLabel: 'PKR 95,000',
      duration: '2 weeks',
      skills: ['TypeScript', 'OAuth 2.0', 'Node.js'],
      description:
        'Implement strict server-side state validation, token rotation, and audit logging for an enterprise SaaS workspace.',
    },
    createdAt: nowIso(-18),
    updatedAt: nowIso(-18),
  },
  // Collaboration Projects
  {
    id: 'cp-1',
    kind: 'collab_project',
    ownerId: 'demo-self',
    status: 'active',
    title: 'OpenPass Credential Toolkit',
    payload: {
      leadName: 'Maya Lin',
      category: 'Open Source',
      stage: 'Active Sprint',
      membersCount: 4,
      memberCount: 4,
      requiredMembers: 6,
      duration: '6 weeks',
      description:
        'Modular TypeScript toolkit for issuing, inspecting, and validating verifiable skill credentials with zero runtime bloat.',
      skills: ['TypeScript', 'WebCrypto', 'React'],
      isMember: true,
    },
    createdAt: nowIso(-120),
    updatedAt: nowIso(-2),
  },
  {
    id: 'cp-2',
    kind: 'collab_project',
    ownerId: 'sup-7',
    status: 'active',
    title: 'GridKit Enterprise UI Patterns',
    payload: {
      leadName: 'Nadia Brooks',
      category: 'Design Engineering',
      stage: 'Recruiting Contributors',
      membersCount: 6,
      memberCount: 6,
      requiredMembers: 8,
      duration: '2 months',
      description:
        'Accessible SaaS dashboard templates, keyboard-roving menus, and high-density table specifications built with Tailwind CSS.',
      skills: ['Design Systems', 'ARIA', 'CSS'],
      isMember: false,
    },
    createdAt: nowIso(-72),
    updatedAt: nowIso(-5),
  },
  // Collaboration Tasks (Team Workspace)
  {
    id: 'ct-1',
    kind: 'collab_task',
    ownerId: 'demo-self',
    status: 'in_progress',
    title: 'Finalize Ed25519 signature verifier tests',
    payload: {
      projectId: 'cp-1',
      projectTitle: 'OpenPass Credential Toolkit',
      assigneeName: 'Maya Lin',
      priority: 'High',
      dueLabel: 'Jan 4, 2027',
    },
    createdAt: nowIso(-12),
    updatedAt: nowIso(-3),
  },
  {
    id: 'ct-2',
    kind: 'collab_task',
    ownerId: 'sup-8',
    status: 'todo',
    title: 'Publish CLI verification docs & examples',
    payload: {
      projectId: 'cp-1',
      projectTitle: 'OpenPass Credential Toolkit',
      assigneeName: 'Daniel Park',
      priority: 'Medium',
      dueLabel: 'Jan 9, 2027',
    },
    createdAt: nowIso(-10),
    updatedAt: nowIso(-10),
  },
  // Collaboration Invitation
  {
    id: 'ci-1',
    kind: 'collab_invitation',
    ownerId: 'sup-7',
    status: 'pending',
    title: 'GridKit Enterprise UI Patterns',
    payload: {
      projectId: 'cp-2',
      inviterName: 'Nadia Brooks',
      role: 'Core Reviewer',
      note: 'Would love your feedback on our accessible navigation rail and table keyboard patterns.',
      recipientId: 'demo-self',
    },
    createdAt: nowIso(-6),
    updatedAt: nowIso(-6),
  },
  // Events
  {
    id: 'ev-1',
    kind: 'event',
    ownerId: 'kevord-official',
    status: 'upcoming',
    title: 'KEVORD Global Architecture Summit',
    payload: {
      hostName: 'KEVORD Official',
      isOfficial: true,
      dateLabel: 'Jan 18, 2027 · 6:00 PM PKT',
      format: 'Online Keynote & Workshops',
      attendees: 148,
      rsvpedIds: ['demo-self'],
      description:
        'Deep dives into distributed systems, high-trust marketplaces, and enterprise frontend craft with live Q&A.',
    },
    createdAt: nowIso(-48),
    updatedAt: nowIso(-48),
  },
  {
    id: 'ev-2',
    kind: 'event',
    ownerId: 'sup-8',
    status: 'upcoming',
    title: 'PostgreSQL Tuning Office Hours',
    payload: {
      hostName: 'Daniel Park',
      isOfficial: false,
      dateLabel: 'Jan 11, 2027 · 8:00 PM PKT',
      format: 'Interactive Session',
      attendees: 42,
      rsvpedIds: [],
      description:
        'Bring slow query plans and indexing bottlenecks for live review with Systems & Cloud mentors.',
    },
    createdAt: nowIso(-24),
    updatedAt: nowIso(-24),
  },
  // Skill Exchange
  {
    id: 'sx-1',
    kind: 'skill_exchange',
    ownerId: 'sup-7',
    status: 'open',
    title: 'Design System Critique for TypeScript Perf Review',
    payload: {
      memberName: 'Nadia Brooks',
      memberInitials: 'NB',
      offering: 'UI/UX & Design System Critique',
      seeking: 'TypeScript Bundle & Rendering Audit',
      duration: '60 min session',
      notes: 'Happy to do a live Figma or PR walkthrough in exchange for profiling advice.',
    },
    createdAt: nowIso(-30),
    updatedAt: nowIso(-30),
  },
  {
    id: 'sx-2',
    kind: 'skill_exchange',
    ownerId: 'sup-25',
    status: 'open',
    title: 'OAuth Security Review for Portfolio Storytelling',
    payload: {
      memberName: 'Aisha Khan',
      memberInitials: 'AK',
      offering: 'Auth & Security Architecture Review',
      seeking: 'Technical Writing & Portfolio Polish',
      duration: '45 min session',
      notes: 'Looking to refine case studies for senior security roles.',
    },
    createdAt: nowIso(-16),
    updatedAt: nowIso(-16),
  },
  // Organizations
  {
    id: 'org-1',
    kind: 'organization',
    ownerId: 'kevord-official',
    status: 'verified',
    title: 'KEVORD Platform Team',
    payload: {
      initials: 'KV',
      sector: 'Education & Professional Ecosystem',
      location: 'Global · Remote',
      membersCount: 28,
      verified: true,
      description:
        'Official engineering, design, trust & safety, and community operations team building KEVORD.',
      memberIds: ['demo-self', 'sup-7', 'sup-8'],
    },
    createdAt: nowIso(-240),
    updatedAt: nowIso(-24),
  },
  {
    id: 'org-2',
    kind: 'organization',
    ownerId: 'sup-8',
    status: 'verified',
    title: 'Northstar Labs',
    payload: {
      initials: 'NL',
      sector: 'Cloud Infrastructure & Design Tooling',
      location: 'Lahore & Toronto',
      membersCount: 64,
      verified: true,
      description:
        'Product engineering collective hiring verified engineers for design systems, API gateways, and observability tools.',
      memberIds: ['sup-8', 'sup-7'],
    },
    createdAt: nowIso(-180),
    updatedAt: nowIso(-12),
  },
];

function mapRow(row: Record<string, unknown>): EcosystemRecord {
  return {
    id: String(row.id),
    kind: String(row.kind) as EcosystemKind,
    ownerId: String(row.owner_id ?? ''),
    status: String(row.status ?? 'active'),
    title: String(row.title ?? ''),
    payload:
      row.payload && typeof row.payload === 'object'
        ? (row.payload as Record<string, unknown>)
        : {},
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

async function resolveCaller(req: Request): Promise<{
  authenticated: boolean;
  userId: string;
}> {
  const admin = getSupabaseAdmin();
  if (!admin) return {authenticated: true, userId: 'demo-self'};
  const user = await verifyBearerUser(req.headers.authorization);
  if (!user) return {authenticated: false, userId: ''};
  return {authenticated: true, userId: user.id};
}

export function createEcosystemRouter(): Router {
  const router = Router();

  // List records by kind (with saved_item strictly scoped to caller!)
  router.get('/:kind', async (req: Request, res: Response) => {
    const kind = String(req.params.kind ?? '').trim() as EcosystemKind;
    if (!VALID_KINDS.has(kind)) {
      res.status(400).json({error: 'Invalid ecosystem resource type.'});
      return;
    }

    const caller = await resolveCaller(req);
    const requiresPrivateScope = kind === 'saved_item' || kind === 'marketplace_order';
    if (requiresPrivateScope && !caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      const items = memoryRecords
        .filter((r) => {
          if (r.kind !== kind) return false;
          if (kind === 'saved_item') return r.ownerId === caller.userId;
          if (kind === 'marketplace_order') {
            return r.ownerId === caller.userId || r.payload.sellerId === caller.userId;
          }
          return true;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({items});
      return;
    }

    let query = admin
      .from('ecosystem_records')
      .select('*')
      .eq('kind', kind)
      .order('created_at', {ascending: false})
      .limit(200);
    if (kind === 'saved_item') {
      query = query.eq('owner_id', caller.userId);
    }

    const {data, error} = await query;
    if (error && isMissingEcosystemError(error)) {
      const items = memoryRecords
        .filter((r) => {
          if (r.kind !== kind) return false;
          if (kind === 'saved_item') return r.ownerId === caller.userId;
          if (kind === 'marketplace_order') {
            return r.ownerId === caller.userId || r.payload.sellerId === caller.userId;
          }
          return true;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.json({items});
      return;
    }
    if (error) {
      res.status(500).json({error: 'Failed to load items.'});
      return;
    }
    let items = (data ?? []).map((r) => mapRow(r as Record<string, unknown>));
    if (kind === 'marketplace_order') {
      items = items.filter(
        (r) => r.ownerId === caller.userId || r.payload.sellerId === caller.userId
      );
    }
    res.json({items});
  });

  // Create record
  router.post('/:kind', async (req: Request, res: Response) => {
    const kind = String(req.params.kind ?? '').trim() as EcosystemKind;
    if (!VALID_KINDS.has(kind)) {
      res.status(400).json({error: 'Invalid ecosystem resource type.'});
      return;
    }
    const caller = await resolveCaller(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Sign in to create this item.'});
      return;
    }
    const title = String(req.body?.title ?? '').trim().slice(0, 160);
    const status = String(req.body?.status ?? 'active').trim().slice(0, 40) || 'active';
    const payload =
      req.body?.payload && typeof req.body.payload === 'object'
        ? (req.body.payload as Record<string, unknown>)
        : {};
    if (!title) {
      res.status(400).json({error: 'Title is required.'});
      return;
    }

    const now = new Date().toISOString();
    const admin = getSupabaseAdmin();
    if (!admin) {
      const record: EcosystemRecord = {
        id: `${kind.slice(0, 3)}-${crypto.randomUUID().slice(0, 8)}`,
        kind,
        ownerId: caller.userId,
        status,
        title,
        payload,
        createdAt: now,
        updatedAt: now,
      };
      memoryRecords.unshift(record);
      res.status(201).json({item: record});
      return;
    }

    const {data, error} = await admin
      .from('ecosystem_records')
      .insert({
        kind,
        owner_id: caller.userId,
        status,
        title,
        payload,
      })
      .select('*')
      .single();

    if (error && isMissingEcosystemError(error)) {
      const record: EcosystemRecord = {
        id: `${kind.slice(0, 3)}-${crypto.randomUUID().slice(0, 8)}`,
        kind,
        ownerId: caller.userId,
        status,
        title,
        payload,
        createdAt: now,
        updatedAt: now,
      };
      memoryRecords.unshift(record);
      res.status(201).json({item: record});
      return;
    }
    if (error || !data) {
      res.status(500).json({error: 'Could not save item.'});
      return;
    }
    res.status(201).json({item: mapRow(data as Record<string, unknown>)});
  });

  // Update record status / payload (e.g. accept invite, toggle RSVP, join org, move task)
  router.patch('/:kind/:id', async (req: Request, res: Response) => {
    const kind = String(req.params.kind ?? '').trim() as EcosystemKind;
    const id = String(req.params.id ?? '').trim();
    if (!VALID_KINDS.has(kind) || !id) {
      res.status(400).json({error: 'Invalid request.'});
      return;
    }
    const caller = await resolveCaller(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const now = new Date().toISOString();
    const admin = getSupabaseAdmin();
    const patchStatus =
      typeof req.body?.status === 'string' ? req.body.status.trim().slice(0, 40) : undefined;
    const patchPayload =
      req.body?.payload && typeof req.body.payload === 'object'
        ? (req.body.payload as Record<string, unknown>)
        : undefined;

    if (!admin) {
      const idx = memoryRecords.findIndex((r) => r.id === id && r.kind === kind);
      if (idx === -1) {
        res.status(404).json({error: 'Item not found.'});
        return;
      }
      const existing = memoryRecords[idx];
      if (kind === 'saved_item' && existing.ownerId !== caller.userId) {
        res.status(403).json({error: 'Not authorized.'});
        return;
      }
      const updated: EcosystemRecord = {
        ...existing,
        ...(patchStatus ? {status: patchStatus} : {}),
        ...(patchPayload ? {payload: {...existing.payload, ...patchPayload}} : {}),
        updatedAt: now,
      };
      memoryRecords[idx] = updated;
      res.json({item: updated});
      return;
    }

    const existingRes = await admin
      .from('ecosystem_records')
      .select('*')
      .eq('id', id)
      .eq('kind', kind)
      .maybeSingle();

    if (existingRes.error && isMissingEcosystemError(existingRes.error)) {
      const idx = memoryRecords.findIndex((r) => r.id === id && r.kind === kind);
      if (idx === -1) {
        res.status(404).json({error: 'Item not found.'});
        return;
      }
      const existing = memoryRecords[idx];
      const updated: EcosystemRecord = {
        ...existing,
        ...(patchStatus ? {status: patchStatus} : {}),
        ...(patchPayload ? {payload: {...existing.payload, ...patchPayload}} : {}),
        updatedAt: now,
      };
      memoryRecords[idx] = updated;
      res.json({item: updated});
      return;
    }

    if (!existingRes.data) {
      res.status(404).json({error: 'Item not found.'});
      return;
    }
    const existing = mapRow(existingRes.data as Record<string, unknown>);
    if (kind === 'saved_item' && existing.ownerId !== caller.userId) {
      res.status(403).json({error: 'Not authorized.'});
      return;
    }

    const {data, error} = await admin
      .from('ecosystem_records')
      .update({
        ...(patchStatus ? {status: patchStatus} : {}),
        ...(patchPayload ? {payload: {...existing.payload, ...patchPayload}} : {}),
        updated_at: now,
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      res.status(500).json({error: 'Failed to update item.'});
      return;
    }
    res.json({item: mapRow(data as Record<string, unknown>)});
  });

  // Delete record (owner only)
  router.delete('/:kind/:id', async (req: Request, res: Response) => {
    const kind = String(req.params.kind ?? '').trim() as EcosystemKind;
    const id = String(req.params.id ?? '').trim();
    if (!VALID_KINDS.has(kind) || !id) {
      res.status(400).json({error: 'Invalid request.'});
      return;
    }
    const caller = await resolveCaller(req);
    if (!caller.authenticated) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      const idx = memoryRecords.findIndex(
        (r) => r.id === id && r.kind === kind && r.ownerId === caller.userId
      );
      if (idx === -1) {
        res.status(404).json({error: 'Item not found or not authorized.'});
        return;
      }
      memoryRecords.splice(idx, 1);
      res.json({deletedId: id});
      return;
    }

    const {data, error} = await admin
      .from('ecosystem_records')
      .delete()
      .eq('id', id)
      .eq('kind', kind)
      .eq('owner_id', caller.userId)
      .select('id');

    if (error && isMissingEcosystemError(error)) {
      const idx = memoryRecords.findIndex(
        (r) => r.id === id && r.kind === kind && r.ownerId === caller.userId
      );
      if (idx !== -1) memoryRecords.splice(idx, 1);
      res.json({deletedId: id});
      return;
    }
    if (error || !data || data.length === 0) {
      res.status(404).json({error: 'Item not found or not authorized.'});
      return;
    }
    res.json({deletedId: id});
  });

  return router;
}
