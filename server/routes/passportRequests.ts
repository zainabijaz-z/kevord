import crypto from 'crypto';
import {Router, type Request, type Response} from 'express';
import {generateTreasuryReference, recordTreasuryEntry} from '../lib/jazzcash.ts';
import {rememberUserPassports, resolveDualPassportFlags} from '../lib/passportFlags.ts';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';
import {isOfficialOwnerEmail} from '../lib/ownerAccess.ts';
import {mapProfileRow} from './profiles.ts';

export type PassportType = 'talent' | 'employer';
export type PassportRequestStatus =
  | 'requested'
  | 'pending'
  | 'payment_submitted'
  | 'confirmed'
  | 'rejected'
  | 'cancelled';

export interface PassportHistoryEntry {
  event:
    | 'requested'
    | 'accepted'
    | 'payment_submitted'
    | 'confirmed'
    | 'rejected'
    | 'cancelled';
  actorName: string;
  note: string;
  at: string;
}

export interface PassportRequestRecord {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterInitials: string;
  requesterEmail?: string;
  passportType: PassportType;
  amountPkr: number;
  status: PassportRequestStatus;
  acceptedByOwnerId?: string;
  acceptedByOwnerName?: string;
  acceptedAt?: string;
  raastNumber?: string;
  raastQrUrl?: string;
  payerAccountName?: string;
  payerAccountNumber?: string;
  paymentSubmittedAt?: string;
  confirmedByOwnerId?: string;
  confirmedByOwnerName?: string;
  confirmedAt?: string;
  issuedPassportId?: string;
  history: PassportHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export const PASSPORT_PLANS: Record<
  PassportType,
  {type: PassportType; label: string; shortLabel: string; pricePkr: number; description: string}
> = {
  talent: {
    type: 'talent',
    label: 'Silver E-Passport',
    shortLabel: 'Silver E-Passport',
    pricePkr: 13500,
    description:
      'For members doing everything except hiring, posting jobs, or publishing courses. Required to apply and get hired for opportunities.',
  },
  employer: {
    type: 'employer',
    label: 'Golden E-Passport',
    shortLabel: 'Golden E-Passport',
    pricePkr: 25000,
    description:
      'For organizations and recruiters who post jobs and hire talent across Kevord.',
  },
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// In-memory fallback store used in preview mode or if the 002 migration table hasn't been applied yet
const memoryRequests: PassportRequestRecord[] = [];
const memoryRaastByOwner = new Map<string, string>();

export function getPassportTypeLabel(type: PassportType): string {
  return PASSPORT_PLANS[type]?.label ?? 'Silver E-Passport';
}

function isSafeQrImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed.length <= 2_500_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}



function mapDbRow(row: Record<string, unknown>): PassportRequestRecord {
  const rawHistory = Array.isArray(row.history) ? row.history : [];
  const history: PassportHistoryEntry[] = rawHistory
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      event: String(item.event ?? 'requested') as PassportHistoryEntry['event'],
      actorName: String(item.actorName ?? ''),
      note: String(item.note ?? ''),
      at: String(item.at ?? ''),
    }));

  const rawStatus = String(row.status ?? 'requested') as PassportRequestStatus;
  const lastHistoryEvent = history[history.length - 1]?.event;
  const normalizedStatus: PassportRequestStatus =
    lastHistoryEvent === 'cancelled' ? 'cancelled' : rawStatus;

    const acceptedByName = row.accepted_by_owner_name
      ? String(row.accepted_by_owner_name)
      : undefined;
    const confirmedByName = row.confirmed_by_owner_name
      ? String(row.confirmed_by_owner_name)
      : undefined;
  return {
    id: String(row.id ?? ''),
    requesterId: String(row.requester_id ?? ''),
    requesterName: String(row.requester_name ?? 'Member'),
    requesterInitials: String(row.requester_initials ?? 'M'),
    requesterEmail: row.requester_email ? String(row.requester_email) : undefined,
    passportType: row.passport_type === 'employer' ? 'employer' : 'talent',
    amountPkr: Number(row.amount_pkr) || PASSPORT_PLANS.talent.pricePkr,
    status: normalizedStatus,
    acceptedByOwnerId:
      acceptedByName === 'KEVORD Official'
        ? 'kevord-official'
        : row.accepted_by_owner_id
          ? String(row.accepted_by_owner_id)
          : undefined,
    acceptedByOwnerName: acceptedByName,
    acceptedAt: row.accepted_at ? String(row.accepted_at) : undefined,
    raastNumber: row.raast_number ? String(row.raast_number) : undefined,
    raastQrUrl: row.raast_qr_url ? String(row.raast_qr_url) : undefined,
    payerAccountName: row.payer_account_name ? String(row.payer_account_name) : undefined,
    payerAccountNumber: row.payer_account_number ? String(row.payer_account_number) : undefined,
    paymentSubmittedAt: row.payment_submitted_at ? String(row.payment_submitted_at) : undefined,
    confirmedByOwnerId:
      confirmedByName === 'KEVORD Official'
        ? 'kevord-official'
        : row.confirmed_by_owner_id
          ? String(row.confirmed_by_owner_id)
          : undefined,
    confirmedByOwnerName: confirmedByName,
    confirmedAt: row.confirmed_at ? String(row.confirmed_at) : undefined,
    issuedPassportId: row.issued_passport_id ? String(row.issued_passport_id) : undefined,
    history,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function isMissingRelationError(error: {code?: string; message?: string} | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /passport_requests|schema cache|does not exist/i.test(error.message ?? '')
  );
}

async function generateUniquePassportId(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>
): Promise<string> {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const prefix = Array.from(
      {length: 4},
      () => alphabet[Math.floor(Math.random() * alphabet.length)]
    ).join('');
    const digits = String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
    const candidate = `${prefix}-${digits}`;
    const {data: collision} = await admin
      .from('profiles')
      .select('id')
      .eq('passport_id', candidate)
      .maybeSingle();
    if (!collision) return candidate;
  }
  return `AXON-${String(Date.now()).slice(-6)}`;
}

export function createPassportRequestsRouter(): Router {
  const router = Router();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // GET /api/passport-requests
  router.get('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.json({
        requests: [...memoryRequests].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        owners: [],
        plans: PASSPORT_PLANS,
        pendingActionCount: memoryRequests.filter(
          (r) => r.status === 'requested' || r.status === 'payment_submitted'
        ).length,
      });
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;

    const [{data: callerProfile}, ownerManagerRes] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin
        .from('profiles')
        .select('*')
        .or('is_owner.eq.true,is_manager.eq.true,is_admin.eq.true')
        .order('full_name', {ascending: true}),
    ]);

    let ownerRows = ownerManagerRes.data;
    if (ownerManagerRes.error) {
      const fallbackOwners = await admin
        .from('profiles')
        .select('*')
        .or('is_owner.eq.true,is_admin.eq.true')
        .order('full_name', {ascending: true});
      if (fallbackOwners.error) {
        const onlyOwners = await admin
          .from('profiles')
          .select('*')
          .eq('is_owner', true)
          .order('full_name', {ascending: true});
        ownerRows = onlyOwners.data;
      } else {
        ownerRows = fallbackOwners.data;
      }
    }

    const callerIsOwner =
      Boolean((callerProfile as {is_owner?: boolean} | null)?.is_owner) ||
      isOfficialOwnerEmail(user.email);
    const callerIsManager = Boolean(
      (callerProfile as {is_manager?: boolean} | null)?.is_manager
    );
    const callerIsAdmin = Boolean((callerProfile as {is_admin?: boolean} | null)?.is_admin);
    const callerCanManageRequests = callerIsOwner || callerIsManager || callerIsAdmin;
    const savedRaast =
      String((callerProfile as {raast_number?: string} | null)?.raast_number ?? '').trim() ||
      memoryRaastByOwner.get(user.id) ||
      '';

    let requests: PassportRequestRecord[] = [];
    const query = admin
      .from('passport_requests')
      .select('*')
      .order('created_at', {ascending: false})
      .limit(200);

    const {data: dbRows, error} = callerCanManageRequests
      ? await query
      : await query.eq('requester_id', user.id);

    if (error) {
      if (!isMissingRelationError(error)) {
        res.status(500).json({error: 'Failed to load E-Passport requests.'});
        return;
      }
      requests = callerCanManageRequests
        ? [...memoryRequests]
        : memoryRequests.filter((r) => r.requesterId === user.id);
    } else {
      requests = (dbRows ?? []).map((r) => mapDbRow(r as Record<string, unknown>));
    }

    requests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const owners = (ownerRows ?? []).map((o) => {
      const row = o as Record<string, unknown>;
      const rowEmail = row.email ? String(row.email) : null;
      const rowIsOfficial = isOfficialOwnerEmail(rowEmail);
      const rowIsOwner = rowIsOfficial ? false : Boolean(row.is_owner);
      const rowIsManager = Boolean(row.is_manager);
      const flags = resolveDualPassportFlags(
        row as Parameters<typeof resolveDualPassportFlags>[0]
      );
      return {
        id: rowIsOfficial ? 'kevord-official' : String(row.id),
        fullName: rowIsOfficial
          ? 'KEVORD Official'
          : String(row.full_name ?? (rowIsOwner ? 'Owner' : 'Manager')),
        initials: rowIsOfficial
          ? 'KV'
          : String(row.initials ?? (rowIsOwner ? 'OW' : 'MG')),
        avatarUrl: rowIsOfficial
          ? undefined
          : row.avatar_url
            ? String(row.avatar_url)
            : undefined,
        headline: rowIsOfficial
          ? 'Official Kevord Platform'
          : String(
              row.headline ?? (rowIsOwner ? 'Kevord Owner' : 'Kevord Manager')
            ),
        isOnline: Boolean(row.last_seen_at),
        isOwner: rowIsOwner,
        isManager: rowIsManager,
        isAdmin: Boolean(row.is_admin),
        isInstructor: Boolean(row.is_instructor),
        isVerified: flags.hasSilverPassport || flags.hasGoldenPassport,
        passportType: flags.passportType,
        hasSilverPassport: flags.hasSilverPassport,
        hasGoldenPassport: flags.hasGoldenPassport,
      };
    });

    const pendingActionCount = callerCanManageRequests
      ? requests.filter(
          (r) => r.status === 'requested' || r.status === 'payment_submitted'
        ).length
      : 0;

    res.json({
      requests,
      owners,
      plans: PASSPORT_PLANS,
      pendingActionCount,
      savedRaastNumber: savedRaast || undefined,
    });
  });

  // GET /api/passport-requests/:id (requester or Owner only)
  router.get('/:id', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      const found = memoryRequests.find((r) => r.id === req.params.id);
      if (!found) {
        res.status(404).json({error: 'Request not found.'});
        return;
      }
      res.json({request: found});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;

    const reqId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(reqId)) {
      res.status(400).json({error: 'Invalid request ID.'});
      return;
    }

    const [{data: callerProfile}, {data: dbRow, error}] = await Promise.all([
      admin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      admin.from('passport_requests').select('*').eq('id', reqId).maybeSingle(),
    ]);

    const callerCanManageRequests = Boolean(
      (callerProfile as {is_owner?: boolean} | null)?.is_owner ||
        (callerProfile as {is_manager?: boolean} | null)?.is_manager ||
        (callerProfile as {is_admin?: boolean} | null)?.is_admin ||
        isOfficialOwnerEmail(user.email)
    );
    let record: PassportRequestRecord | null = null;

    if (error && !isMissingRelationError(error)) {
      res.status(500).json({error: 'Failed to load request.'});
      return;
    }
    if (error && isMissingRelationError(error)) {
      record = memoryRequests.find((r) => r.id === reqId) ?? null;
    } else if (dbRow) {
      record = mapDbRow(dbRow as Record<string, unknown>);
    }

    if (!record) {
      res.status(404).json({error: 'E-Passport request not found.'});
      return;
    }
    if (record.requesterId !== user.id && !callerCanManageRequests) {
      res.status(403).json({error: 'You do not have permission to view this request.'});
      return;
    }

    res.json({request: record});
  });

  // POST /api/passport-requests (user submits a request for 'talent' or 'employer' E-Passport)
  router.post('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;

    const rawType = String(req.body?.passportType ?? 'talent').trim();
    if (rawType !== 'talent' && rawType !== 'employer') {
      res.status(400).json({error: 'Select a valid E-Passport type.'});
      return;
    }
    const passportType: PassportType = rawType;
    const plan = PASSPORT_PLANS[passportType];

    const {data: profileRow} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!profileRow) {
      res.status(404).json({error: 'Profile not found.'});
      return;
    }

    const pRow = profileRow as {
      id?: string;
      full_name?: string;
      initials?: string;
      email?: string;
      has_passport?: boolean;
      is_verified?: boolean;
      passport_type?: string | null;
      has_silver_passport?: boolean | null;
      has_golden_passport?: boolean | null;
    };

    const currentFlags = resolveDualPassportFlags(pRow);
    const alreadyHoldsRequested =
      passportType === 'employer'
        ? currentFlags.hasGoldenPassport
        : currentFlags.hasSilverPassport;

    if (alreadyHoldsRequested) {
      res.status(400).json({
        error: `You already hold an active ${plan.label}.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const initialHistory: PassportHistoryEntry[] = [
      {
        event: 'requested',
        actorName: String(pRow.full_name ?? 'Member'),
        note: `Requested ${plan.label} (PKR ${plan.pricePkr.toLocaleString()})`,
        at: nowIso,
      },
    ];

    const {data: existingOpenRows, error: checkErr} = await admin
      .from('passport_requests')
      .select('id, status, passport_type')
      .eq('requester_id', user.id)
      .in('status', ['requested', 'pending', 'payment_submitted']);

    let createdRecord: PassportRequestRecord;

    if (checkErr && isMissingRelationError(checkErr)) {
      const openMem = memoryRequests.find(
        (r) =>
          r.requesterId === user.id &&
          r.passportType === passportType &&
          (r.status === 'requested' ||
            r.status === 'pending' ||
            r.status === 'payment_submitted')
      );
      if (openMem) {
        res.status(409).json({
          error: `You already have an active ${plan.label} request in progress.`,
        });
        return;
      }
      createdRecord = {
        id: crypto.randomUUID(),
        requesterId: user.id,
        requesterName: String(pRow.full_name ?? 'Member'),
        requesterInitials: String(pRow.initials ?? 'M'),
        requesterEmail: pRow.email ? String(pRow.email) : user.email,
        passportType,
        amountPkr: plan.pricePkr,
        status: 'requested',
        history: initialHistory,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      memoryRequests.unshift(createdRecord);
    } else if (checkErr) {
      res.status(500).json({error: 'Unable to check existing requests.'});
      return;
    } else {
      const sameTypeOpen = (existingOpenRows ?? []).filter(
        (r) => String((r as {passport_type?: string}).passport_type ?? '') === passportType
      );
      if (sameTypeOpen.length > 0) {
        res.status(409).json({
          error: `You already have an active ${plan.label} request in progress.`,
        });
        return;
      }
      const {data: inserted, error: insertErr} = await admin
        .from('passport_requests')
        .insert({
          requester_id: user.id,
          requester_name: String(pRow.full_name ?? 'Member'),
          requester_initials: String(pRow.initials ?? 'M'),
          requester_email: pRow.email ? String(pRow.email) : user.email ?? null,
          passport_type: passportType,
          amount_pkr: plan.pricePkr,
          status: 'requested',
          history: initialHistory,
        })
        .select('*')
        .single();

      if (insertErr || !inserted) {
        res.status(500).json({error: 'Failed to submit E-Passport request.'});
        return;
      }
      createdRecord = mapDbRow(inserted as Record<string, unknown>);
    }

    // Notify all Owner, Manager, and Admin badge holders
    let reviewersRes = await admin
      .from('profiles')
      .select('id')
      .or('is_owner.eq.true,is_manager.eq.true,is_admin.eq.true');
    if (reviewersRes.error) {
      reviewersRes = await admin
        .from('profiles')
        .select('id')
        .or('is_owner.eq.true,is_admin.eq.true');
      if (reviewersRes.error) {
        reviewersRes = await admin
          .from('profiles')
          .select('id')
          .eq('is_owner', true);
      }
    }
    const owners = reviewersRes.data;

    const ownerNotifs = (owners ?? [])
      .filter((o) => String(o.id) !== user.id)
      .map((o) => ({
        user_id: String(o.id),
        actor_id: user.id,
        title: `${createdRecord.requesterName} requested ${plan.label} (PKR ${plan.pricePkr.toLocaleString()})`,
        target_tab: 'owner_requests',
      }));

    if (ownerNotifs.length > 0) {
      await admin.from('notifications').insert(ownerNotifs);
    }

    broadcastLiveEvent('passport_requests');
    broadcastLiveEvent('notifications');
    res.status(201).json({request: createdRecord});
  });

  // POST /api/passport-requests/:id/accept (Owner accepts and sends Raast number + QR code)
  router.post('/:id/accept', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;

    const reqId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(reqId)) {
      res.status(400).json({error: 'Invalid request ID.'});
      return;
    }

    const {data: callerProfile} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const callerCanAccept = Boolean(
      (callerProfile as {is_owner?: boolean} | null)?.is_owner ||
        (callerProfile as {is_manager?: boolean} | null)?.is_manager ||
        (callerProfile as {is_admin?: boolean} | null)?.is_admin ||
        isOfficialOwnerEmail(user.email)
    );
    if (!callerCanAccept) {
      res.status(403).json({
        error: 'Only Owners, Managers, or Admins can accept E-Passport requests.',
      });
      return;
    }

    const raastNumber = String(req.body?.raastNumber ?? '')
      .trim()
      .replace(/[^A-Za-z0-9\-+\s]/g, '')
      .slice(0, 60);
    if (raastNumber.length < 6) {
      res.status(400).json({
        error: 'Enter your valid Raast number / mobile / IBAN (at least 6 characters).',
      });
      return;
    }

    const rawQrUrl = String(req.body?.raastQrUrl ?? '').trim();
    if (rawQrUrl && !isSafeQrImageUrl(rawQrUrl)) {
      res.status(400).json({
        error: 'Uploaded QR code must be a valid image (PNG, JPEG, WebP, or HTTPS URL).',
      });
      return;
    }

    const {data: dbRow, error: loadErr} = await admin
      .from('passport_requests')
      .select('*')
      .eq('id', reqId)
      .maybeSingle();

    const useMemory = Boolean(loadErr && isMissingRelationError(loadErr));
    if (loadErr && !useMemory) {
      res.status(500).json({error: 'Failed to load request.'});
      return;
    }

    const existing = useMemory
      ? memoryRequests.find((r) => r.id === reqId) ?? null
      : dbRow
        ? mapDbRow(dbRow as Record<string, unknown>)
        : null;

    if (!existing) {
      res.status(404).json({error: 'E-Passport request not found.'});
      return;
    }
    if (existing.status !== 'requested') {
      res.status(409).json({
        error: `This request has already been accepted (status: ${existing.status}).`,
      });
      return;
    }

    const isOfficialActor = isOfficialOwnerEmail(user.email);
    const ownerName = isOfficialActor
      ? 'KEVORD Official'
      : String(callerProfile.full_name ?? 'Owner');
    const finalQrUrl = rawQrUrl || undefined;

    const nowIso = new Date().toISOString();
    const nextHistory: PassportHistoryEntry[] = [
      ...existing.history,
      {
        event: 'accepted',
        actorName: ownerName,
        note: `Accepted request and sent Raast details (${raastNumber})`,
        at: nowIso,
      },
    ];

    memoryRaastByOwner.set(user.id, raastNumber);
    // Best effort persist owner's last used Raast number
    try {
      await admin
        .from('profiles')
        .update({raast_number: raastNumber})
        .eq('id', user.id);
    } catch {
      // Column may not exist yet if 002 migration hasn't been run
    }

    let updatedRecord: PassportRequestRecord;
    if (useMemory) {
      Object.assign(existing, {
        status: 'pending' as PassportRequestStatus,
        acceptedByOwnerId: user.id,
        acceptedByOwnerName: ownerName,
        acceptedAt: nowIso,
        raastNumber,
        raastQrUrl: finalQrUrl,
        history: nextHistory,
        updatedAt: nowIso,
      });
      updatedRecord = existing;
    } else {
      const {data: updatedRow, error: updateErr} = await admin
        .from('passport_requests')
        .update({
          status: 'pending',
          accepted_by_owner_id: user.id,
          accepted_by_owner_name: ownerName,
          accepted_at: nowIso,
          raast_number: raastNumber,
          raast_qr_url: finalQrUrl ?? null,
          history: nextHistory,
          updated_at: nowIso,
        })
        .eq('id', reqId)
        .eq('status', 'requested')
        .select('*')
        .maybeSingle();

      if (updateErr || !updatedRow) {
        res.status(409).json({
          error: 'Could not accept request. Another owner may have already accepted it.',
        });
        return;
      }
      updatedRecord = mapDbRow(updatedRow as Record<string, unknown>);
    }

    const planLabel = getPassportTypeLabel(updatedRecord.passportType);
    await admin.from('notifications').insert({
      user_id: updatedRecord.requesterId,
      actor_id: isOfficialActor ? null : user.id,
      title: `${ownerName} accepted your ${planLabel} request. Click to view Raast payment details.`,
      target_tab: `epassport_payment:${updatedRecord.id}`,
    });

    broadcastLiveEvent('passport_requests');
    broadcastLiveEvent('notifications');
    res.json({request: updatedRecord});
  });

  // POST /api/passport-requests/:id/submit-payment (user sends payer account name + number)
  router.post('/:id/submit-payment', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;

    const reqId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(reqId)) {
      res.status(400).json({error: 'Invalid request ID.'});
      return;
    }

    const payerAccountName = String(req.body?.payerAccountName ?? '')
      .trim()
      .slice(0, 100);
    const payerAccountNumber = String(req.body?.payerAccountNumber ?? '')
      .trim()
      .replace(/[^A-Za-z0-9\-+\s]/g, '')
      .slice(0, 40);

    if (payerAccountName.length < 2) {
      res.status(400).json({
        error: 'Enter the account name you sent payment from.',
      });
      return;
    }
    if (payerAccountNumber.length < 6) {
      res.status(400).json({
        error: 'Enter the account or mobile number you sent payment from.',
      });
      return;
    }

    const {data: dbRow, error: loadErr} = await admin
      .from('passport_requests')
      .select('*')
      .eq('id', reqId)
      .maybeSingle();

    const useMemory = Boolean(loadErr && isMissingRelationError(loadErr));
    if (loadErr && !useMemory) {
      res.status(500).json({error: 'Failed to load request.'});
      return;
    }

    const existing = useMemory
      ? memoryRequests.find((r) => r.id === reqId) ?? null
      : dbRow
        ? mapDbRow(dbRow as Record<string, unknown>)
        : null;

    if (!existing) {
      res.status(404).json({error: 'E-Passport request not found.'});
      return;
    }
    if (existing.requesterId !== user.id) {
      res.status(403).json({error: 'Only the requester can submit payment details.'});
      return;
    }
    if (existing.status !== 'pending') {
      res.status(409).json({
        error: 'This request is not awaiting payment confirmation.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const nextHistory: PassportHistoryEntry[] = [
      ...existing.history,
      {
        event: 'payment_submitted',
        actorName: existing.requesterName,
        note: `Submitted payment from ${payerAccountName} (${payerAccountNumber})`,
        at: nowIso,
      },
    ];

    let updatedRecord: PassportRequestRecord;
    if (useMemory) {
      Object.assign(existing, {
        status: 'payment_submitted' as PassportRequestStatus,
        payerAccountName,
        payerAccountNumber,
        paymentSubmittedAt: nowIso,
        history: nextHistory,
        updatedAt: nowIso,
      });
      updatedRecord = existing;
    } else {
      const {data: updatedRow, error: updateErr} = await admin
        .from('passport_requests')
        .update({
          status: 'payment_submitted',
          payer_account_name: payerAccountName,
          payer_account_number: payerAccountNumber,
          payment_submitted_at: nowIso,
          history: nextHistory,
          updated_at: nowIso,
        })
        .eq('id', reqId)
        .eq('status', 'pending')
        .select('*')
        .maybeSingle();

      if (updateErr || !updatedRow) {
        res.status(409).json({error: 'Unable to submit payment details right now.'});
        return;
      }
      updatedRecord = mapDbRow(updatedRow as Record<string, unknown>);
    }

    const planLabel = getPassportTypeLabel(updatedRecord.passportType);
    let reviewersRes = await admin
      .from('profiles')
      .select('id')
      .or('is_owner.eq.true,is_manager.eq.true,is_admin.eq.true');
    if (reviewersRes.error) {
      reviewersRes = await admin
        .from('profiles')
        .select('id')
        .or('is_owner.eq.true,is_admin.eq.true');
      if (reviewersRes.error) {
        reviewersRes = await admin
          .from('profiles')
          .select('id')
          .eq('is_owner', true);
      }
    }
    const owners = reviewersRes.data;

    const ownerNotifs = (owners ?? [])
      .filter((o) => String(o.id) !== user.id)
      .map((o) => ({
        user_id: String(o.id),
        actor_id: user.id,
        title: `${updatedRecord.requesterName} submitted payment for ${planLabel} (${payerAccountName} · ${payerAccountNumber}). Ready to confirm.`,
        target_tab: 'owner_requests',
      }));

    if (ownerNotifs.length > 0) {
      await admin.from('notifications').insert(ownerNotifs);
    }

    broadcastLiveEvent('passport_requests');
    broadcastLiveEvent('notifications');
    res.json({request: updatedRecord});
  });

  // POST /api/passport-requests/:id/confirm (Owner clicks Confirm -> grants E-Passport immediately)
  router.post('/:id/confirm', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;

    const reqId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(reqId)) {
      res.status(400).json({error: 'Invalid request ID.'});
      return;
    }

    const {data: callerProfile} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const callerCanConfirm = Boolean(
      (callerProfile as {is_owner?: boolean} | null)?.is_owner ||
        (callerProfile as {is_manager?: boolean} | null)?.is_manager ||
        (callerProfile as {is_admin?: boolean} | null)?.is_admin ||
        isOfficialOwnerEmail(user.email)
    );
    if (!callerCanConfirm) {
      res.status(403).json({
        error: 'Only Owners, Managers, or Admins can confirm E-Passport payments.',
      });
      return;
    }

    const {data: dbRow, error: loadErr} = await admin
      .from('passport_requests')
      .select('*')
      .eq('id', reqId)
      .maybeSingle();

    const useMemory = Boolean(loadErr && isMissingRelationError(loadErr));
    if (loadErr && !useMemory) {
      res.status(500).json({error: 'Failed to load request.'});
      return;
    }

    const existing = useMemory
      ? memoryRequests.find((r) => r.id === reqId) ?? null
      : dbRow
        ? mapDbRow(dbRow as Record<string, unknown>)
        : null;

    if (!existing) {
      res.status(404).json({error: 'E-Passport request not found.'});
      return;
    }
    if (existing.status !== 'payment_submitted') {
      res.status(409).json({
        error: 'Payment details must be submitted before confirming.',
      });
      return;
    }

    const isOfficialActor = isOfficialOwnerEmail(user.email);
    const ownerName = isOfficialActor
      ? 'KEVORD Official'
      : String(callerProfile.full_name ?? 'Owner');
    const newPassportId = await generateUniquePassportId(admin);
    const nowIso = new Date().toISOString();
    const planLabel = getPassportTypeLabel(existing.passportType);

    // Load requester's existing passport flags so acquiring Golden preserves Silver (and vice versa)
    const {data: existingRequesterRow} = await admin
      .from('profiles')
      .select('*')
      .eq('id', existing.requesterId)
      .maybeSingle();

    const existingFlags = resolveDualPassportFlags(
      (existingRequesterRow ?? {id: existing.requesterId}) as Parameters<
        typeof resolveDualPassportFlags
      >[0]
    );
    const nextHasSilver =
      existingFlags.hasSilverPassport || existing.passportType === 'talent';
    const nextHasGolden =
      existingFlags.hasGoldenPassport || existing.passportType === 'employer';
    const nextPassportType: 'talent' | 'employer' | 'both' =
      nextHasSilver && nextHasGolden
        ? 'both'
        : nextHasGolden
          ? 'employer'
          : 'talent';

    rememberUserPassports(existing.requesterId, {
      hasSilverPassport: nextHasSilver,
      hasGoldenPassport: nextHasGolden,
    });

    const existingPassportId = String(
      (existingRequesterRow as {passport_id?: string | null} | null)?.passport_id ?? ''
    ).trim();
    const effectivePassportId = /^[A-Z]{4}-\d{6}$/.test(existingPassportId)
      ? existingPassportId
      : newPassportId;

    // Grant the requested E-Passport without automatically changing the user's status badge
    const existingBadgeRaw = String(
      (existingRequesterRow as {badge?: string} | null)?.badge ?? 'none'
    );
    const targetBadge: 'none' | 'available' | 'hiring' =
      existingBadgeRaw === 'available' || existingBadgeRaw === 'hiring'
        ? existingBadgeRaw
        : 'none';
    const baseUpdate = {
      has_passport: true,
      is_verified: true,
      passport_id: effectivePassportId,
      badge: targetBadge,
      updated_at: nowIso,
    };

    let activatedProfile: Record<string, unknown> | null = null;
    const {data: withDual, error: withDualErr} = await admin
      .from('profiles')
      .update({
        ...baseUpdate,
        has_silver_passport: nextHasSilver,
        has_golden_passport: nextHasGolden,
        passport_type: nextPassportType,
      })
      .eq('id', existing.requesterId)
      .select('*')
      .maybeSingle();

    if (withDualErr) {
      const {data: withType, error: withTypeErr} = await admin
        .from('profiles')
        .update({
          ...baseUpdate,
          passport_type: nextPassportType === 'both' ? 'employer' : nextPassportType,
        })
        .eq('id', existing.requesterId)
        .select('*')
        .maybeSingle();

      if (withTypeErr) {
        const {data: withoutType, error: fallbackErr} = await admin
          .from('profiles')
          .update(baseUpdate)
          .eq('id', existing.requesterId)
          .select('*')
          .maybeSingle();
        if (fallbackErr || !withoutType) {
          res.status(500).json({error: 'Failed to activate E-Passport on user profile.'});
          return;
        }
        activatedProfile = withoutType as Record<string, unknown>;
      } else {
        activatedProfile = withType as Record<string, unknown>;
      }
    } else {
      activatedProfile = withDual as Record<string, unknown>;
    }

    const nextHistory: PassportHistoryEntry[] = [
      ...existing.history,
      {
        event: 'confirmed',
        actorName: ownerName,
        note: `Confirmed payment and issued ${planLabel} (${newPassportId})`,
        at: nowIso,
      },
    ];

    let updatedRecord: PassportRequestRecord;
    if (useMemory) {
      Object.assign(existing, {
        status: 'confirmed' as PassportRequestStatus,
        confirmedByOwnerId: user.id,
        confirmedByOwnerName: ownerName,
        confirmedAt: nowIso,
        issuedPassportId: newPassportId,
        history: nextHistory,
        updatedAt: nowIso,
      });
      updatedRecord = existing;
    } else {
      const {data: updatedRow, error: updateErr} = await admin
        .from('passport_requests')
        .update({
          status: 'confirmed',
          confirmed_by_owner_id: user.id,
          confirmed_by_owner_name: ownerName,
          confirmed_at: nowIso,
          issued_passport_id: newPassportId,
          history: nextHistory,
          updated_at: nowIso,
        })
        .eq('id', reqId)
        .eq('status', 'payment_submitted')
        .select('*')
        .maybeSingle();

      if (updateErr || !updatedRow) {
        res.status(409).json({error: 'Request was already confirmed.'});
        return;
      }
      updatedRecord = mapDbRow(updatedRow as Record<string, unknown>);
    }

    const ref = generateTreasuryReference('AXPASS');
    await Promise.allSettled([
      admin.from('transactions').insert({
        user_id: existing.requesterId,
        kind: 'passport_purchase',
        description: `${planLabel} issued (${newPassportId}) via Raast`,
        amount: -existing.amountPkr,
      }),
      recordTreasuryEntry(admin, {
        userId: existing.requesterId,
        kind: 'passport_purchase',
        direction: 'inflow',
        amountPkr: existing.amountPkr,
        referenceId: ref,
        counterpartyAccount: existing.payerAccountNumber,
        counterpartyName: existing.payerAccountName,
        paymentMethod: 'Raast',
        description: `${planLabel} (${newPassportId}) confirmed by ${ownerName}`,
      }),
      admin.from('notifications').insert({
        user_id: existing.requesterId,
        actor_id: isOfficialActor ? null : user.id,
        title: `Confirmed! Your ${planLabel} (${newPassportId}) is now active.`,
        target_tab: 'profile',
      }),
    ]);

    const {count: supporterCount} = await admin
      .from('supporter_requests')
      .select('id', {count: 'exact', head: true})
      .eq('status', 'accepted')
      .or(`sender_id.eq.${existing.requesterId},recipient_id.eq.${existing.requesterId}`);

    broadcastLiveEvent('passport_requests');
    broadcastLiveEvent('profile', {userId: existing.requesterId});
    broadcastLiveEvent('notifications', {userId: existing.requesterId});
    res.json({
      request: updatedRecord,
      profile: activatedProfile
        ? mapProfileRow(
            {
              ...activatedProfile,
              has_silver_passport: nextHasSilver,
              has_golden_passport: nextHasGolden,
              passport_type: nextPassportType,
            } as Parameters<typeof mapProfileRow>[0],
            supporterCount ?? 0
          )
        : undefined,
    });
  });

  // POST /api/passport-requests/:id/cancel (Owner/Manager cancels a non-terminal request)
  router.post('/:id/cancel', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }

    const user = await requireAuth(req, res);
    if (!user) return;

    const reqId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(reqId)) {
      res.status(400).json({error: 'Invalid request ID.'});
      return;
    }

    const {data: callerProfile} = await admin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    const callerCanCancel = Boolean(
      (callerProfile as {is_owner?: boolean} | null)?.is_owner ||
        (callerProfile as {is_manager?: boolean} | null)?.is_manager ||
        (callerProfile as {is_admin?: boolean} | null)?.is_admin ||
        isOfficialOwnerEmail(user.email)
    );
    if (!callerCanCancel) {
      res.status(403).json({
        error: 'Only Owners, Managers, or Admins can cancel E-Passport requests.',
      });
      return;
    }

    const {data: dbRow, error: loadErr} = await admin
      .from('passport_requests')
      .select('*')
      .eq('id', reqId)
      .maybeSingle();

    const useMemory = Boolean(loadErr && isMissingRelationError(loadErr));
    if (loadErr && !useMemory) {
      res.status(500).json({error: 'Failed to load request.'});
      return;
    }

    const existing = useMemory
      ? memoryRequests.find((r) => r.id === reqId) ?? null
      : dbRow
        ? mapDbRow(dbRow as Record<string, unknown>)
        : null;

    if (!existing) {
      res.status(404).json({error: 'E-Passport request not found.'});
      return;
    }
    if (existing.status === 'confirmed') {
      res.status(409).json({
        error: 'Confirmed E-Passport requests cannot be cancelled.',
      });
      return;
    }
    if (existing.status === 'cancelled') {
      res.json({request: existing});
      return;
    }

    const isOfficialActor = isOfficialOwnerEmail(user.email);
    const actorName = isOfficialActor
      ? 'KEVORD Official'
      : String(callerProfile?.full_name ?? 'Owner');
    const reason =
      typeof req.body?.reason === 'string'
        ? req.body.reason.trim().slice(0, 300)
        : '';
    const nowIso = new Date().toISOString();
    const planLabel = getPassportTypeLabel(existing.passportType);
    const nextHistory: PassportHistoryEntry[] = [
      ...existing.history,
      {
        event: 'cancelled',
        actorName,
        note: reason
          ? `Request cancelled by ${actorName}: ${reason}`
          : `Request cancelled by ${actorName}.`,
        at: nowIso,
      },
    ];

    let updatedRecord: PassportRequestRecord;
    if (useMemory) {
      Object.assign(existing, {
        status: 'cancelled' as PassportRequestStatus,
        history: nextHistory,
        updatedAt: nowIso,
      });
      updatedRecord = existing;
    } else {
      let {data: updatedRow, error: updateErr} = await admin
        .from('passport_requests')
        .update({
          status: 'cancelled',
          history: nextHistory,
          updated_at: nowIso,
        })
        .eq('id', reqId)
        .select('*')
        .maybeSingle();

      // Fallback if DB CHECK constraint doesn't yet include 'cancelled' (before migration 008)
      if (
        updateErr &&
        (updateErr.code === '23514' || /check constraint/i.test(updateErr.message ?? ''))
      ) {
        const fallback = await admin
          .from('passport_requests')
          .update({
            status: 'rejected',
            history: nextHistory,
            updated_at: nowIso,
          })
          .eq('id', reqId)
          .select('*')
          .maybeSingle();
        updatedRow = fallback.data;
        updateErr = fallback.error;
      }

      if (updateErr || !updatedRow) {
        res.status(500).json({error: updateErr?.message || 'Failed to cancel request.'});
        return;
      }
      updatedRecord = mapDbRow(updatedRow as Record<string, unknown>);
    }

    await Promise.allSettled([
      admin.from('notifications').insert({
        user_id: existing.requesterId,
        actor_id: isOfficialActor ? null : user.id,
        title: `Your ${planLabel} request was cancelled by ${actorName}.`,
        target_tab: 'billing',
      }),
    ]);

    broadcastLiveEvent('passport_requests');
    broadcastLiveEvent('notifications', {userId: existing.requesterId});
    res.json({request: updatedRecord});
  });

  return router;
}
