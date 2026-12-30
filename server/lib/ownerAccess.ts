import type {SupabaseClient} from '@supabase/supabase-js';

export const OFFICIAL_OWNER_EMAILS = [
  'zainabijaz6633@gmail.com',
  'aliahmad20091023@gmail.com',
] as const;
export const PRIMARY_OWNER_EMAIL = 'zainabijaz6633@gmail.com';
export const PRIMARY_OWNER_NAME = 'KEVORD Official';

export interface OwnerUpdatesAccessEntry {
  id: string;
  fullName: string;
  email: string;
  initials: string;
  avatarUrl?: string;
  isPrimaryOwner: boolean;
  canManageUpdates: boolean;
  locked: boolean;
}

const globalAccessStore = globalThis as typeof globalThis & {
  __siteUpdatesAllowedOwnerIds?: Map<string, boolean>;
};

const memoryAccessMap = (globalAccessStore.__siteUpdatesAllowedOwnerIds ??= new Map());

export function isOfficialOwnerEmail(email?: string | null): boolean {
  const normalized = String(email ?? '').trim().toLowerCase();
  return (OFFICIAL_OWNER_EMAILS as readonly string[]).includes(normalized);
}

export function isPrimaryOwnerEmail(email?: string | null): boolean {
  return isOfficialOwnerEmail(email);
}

export function isPrimaryOwnerProfile(profile?: {
  email?: string | null;
  full_name?: string | null;
} | null): boolean {
  if (!profile) return false;
  return isPrimaryOwnerEmail(profile.email);
}

function isMissingAccessTableError(error: {message?: string; code?: string} | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /site_updates_access|schema cache|does not exist/i.test(error.message ?? '')
  );
}

export async function ensurePrimaryOwnerFlags(
  _admin: SupabaseClient,
  _userId: string,
  _email?: string | null
): Promise<void> {
  // Intentional no-op: official owner emails have full platform access via isOfficialOwnerEmail()
  // even when their visual Owner badge is not turned on.
}

export async function canOwnerManageUpdates(
  admin: SupabaseClient | null,
  ownerId: string,
  ownerEmail?: string | null
): Promise<boolean> {
  if (isOfficialOwnerEmail(ownerEmail)) {
    return true;
  }
  if (!admin) {
    return memoryAccessMap.get(ownerId) ?? true;
  }

  const {data, error} = await admin
    .from('site_updates_access')
    .select('can_manage_updates')
    .eq('owner_id', ownerId)
    .maybeSingle();

  if (error) {
    if (isMissingAccessTableError(error)) {
      return memoryAccessMap.get(ownerId) ?? true;
    }
    return false;
  }

  if (data) {
    return Boolean((data as {can_manage_updates?: boolean}).can_manage_updates);
  }
  return memoryAccessMap.get(ownerId) ?? true;
}

export async function listOwnersWithUpdatesAccess(
  admin: SupabaseClient | null
): Promise<OwnerUpdatesAccessEntry[]> {
  if (!admin) {
    return [
      {
        id: 'preview-owner',
        fullName: 'Preview Owner',
        email: 'owner@kevord.app',
        initials: 'PO',
        isPrimaryOwner: false,
        canManageUpdates: memoryAccessMap.get('preview-owner') ?? true,
        locked: false,
      },
    ];
  }

  const [{data: ownerRows, error: ownerErr}, {data: accessRows, error: accessErr}] = await Promise.all([
    admin
      .from('profiles')
      .select('id, full_name, email, initials, avatar_url, is_owner, is_manager, is_admin')
      .or('is_owner.eq.true,is_manager.eq.true,is_admin.eq.true')
      .order('full_name', {ascending: true}),
    admin.from('site_updates_access').select('owner_id, can_manage_updates'),
  ]);

  let resolvedOwnerRows: Array<Record<string, unknown>> | null =
    ownerRows as Array<Record<string, unknown>> | null;
  if (ownerErr) {
    const fallback = await admin
      .from('profiles')
      .select('id, full_name, email, initials, avatar_url, is_owner, is_admin')
      .or('is_owner.eq.true,is_admin.eq.true')
      .order('full_name', {ascending: true});
    if (fallback.error) {
      const onlyOwners = await admin
        .from('profiles')
        .select('id, full_name, email, initials, avatar_url, is_owner')
        .eq('is_owner', true)
        .order('full_name', {ascending: true});
      resolvedOwnerRows = onlyOwners.data as Array<Record<string, unknown>> | null;
    } else {
      resolvedOwnerRows = fallback.data as Array<Record<string, unknown>> | null;
    }
  }

  const accessLookup = new Map<string, boolean>();
  if (!accessErr && Array.isArray(accessRows)) {
    for (const row of accessRows) {
      const r = row as {owner_id: string; can_manage_updates: boolean};
      accessLookup.set(String(r.owner_id), Boolean(r.can_manage_updates));
    }
  } else {
    for (const [k, v] of memoryAccessMap.entries()) {
      accessLookup.set(k, v);
    }
  }

  const entries: OwnerUpdatesAccessEntry[] = [];

  for (const row of resolvedOwnerRows ?? []) {
    const r = row as {
      id: string;
      full_name?: string;
      email?: string;
      initials?: string;
      avatar_url?: string | null;
      is_owner?: boolean;
      is_manager?: boolean;
    };
    const id = String(r.id);
    const name = String(r.full_name || r.email || 'Owner');
    const explicit = accessLookup.has(id)
      ? accessLookup.get(id)!
      : memoryAccessMap.get(id);
    entries.push({
      id,
      fullName: name,
      email: String(r.email ?? ''),
      initials: String(r.initials || name.slice(0, 2).toUpperCase()),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : undefined,
      isPrimaryOwner: false,
      canManageUpdates: explicit ?? true,
      locked: false,
    });
  }

  entries.sort((a, b) => a.fullName.localeCompare(b.fullName));

  return entries;
}

export async function setOwnerUpdatesAccess(input: {
  admin: SupabaseClient | null;
  targetOwnerId: string;
  allowed: boolean;
  grantedByEmail: string;
}): Promise<{ok: boolean; error?: string; status?: number}> {
  const {admin, targetOwnerId, allowed, grantedByEmail} = input;

  if (!admin) {
    if (!allowed) {
      const currentEntries = await listOwnersWithUpdatesAccess(null);
      const remaining = currentEntries.filter(
        (e) => e.id !== targetOwnerId && e.canManageUpdates
      );
      if (remaining.length === 0) {
        return {
          ok: false,
          status: 400,
          error: 'At least one Owner must keep Updates access.',
        };
      }
    }
    memoryAccessMap.set(targetOwnerId, allowed);
    return {ok: true};
  }

  const {data: target} = await admin
    .from('profiles')
    .select('id, email, is_owner, is_manager, is_admin')
    .eq('id', targetOwnerId)
    .maybeSingle();

  if (!target) {
    return {ok: false, status: 404, error: 'Account not found.'};
  }

  const targetRow = target as {
    id: string;
    email?: string;
    is_owner?: boolean;
    is_manager?: boolean;
    is_admin?: boolean;
  };
  if (!targetRow.is_owner && !targetRow.is_manager && !targetRow.is_admin) {
    return {
      ok: false,
      status: 400,
      error: 'Only users with the Owner, Manager, or Admin badge can be granted Updates access.',
    };
  }

  if (!allowed) {
    const currentEntries = await listOwnersWithUpdatesAccess(admin);
    const remaining = currentEntries.filter(
      (e) => e.id !== targetOwnerId && e.canManageUpdates
    );
    if (remaining.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'At least one Owner must keep Updates access.',
      };
    }
  }

  memoryAccessMap.set(targetOwnerId, allowed);

  const {error} = await admin.from('site_updates_access').upsert(
    {
      owner_id: targetOwnerId,
      can_manage_updates: allowed,
      granted_by_email: grantedByEmail,
      updated_at: new Date().toISOString(),
    },
    {onConflict: 'owner_id'}
  );

  if (error && !isMissingAccessTableError(error)) {
    return {ok: false, status: 500, error: 'Failed to save Updates permission.'};
  }

  return {ok: true};
}

