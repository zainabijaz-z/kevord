import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {
  OwnerDirectoryEntry,
  PassportPlanInfo,
  PassportRequestRecord,
  PassportType,
  UserProfile,
} from '../types';

export interface PassportRequestsOverview {
  requests: PassportRequestRecord[];
  owners: OwnerDirectoryEntry[];
  plans: Record<PassportType, PassportPlanInfo>;
  pendingActionCount: number;
  savedRaastNumber?: string;
}

export const DEFAULT_PASSPORT_PLANS: Record<PassportType, PassportPlanInfo> = {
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

export async function fetchPassportRequests(): Promise<PassportRequestsOverview | null> {
  if (!isSupabaseConfigured) return null;
  return apiRequest<PassportRequestsOverview>('/api/passport-requests');
}

export async function fetchPassportRequestById(
  id: string
): Promise<PassportRequestRecord> {
  const res = await apiRequest<{request: PassportRequestRecord}>(
    `/api/passport-requests/${encodeURIComponent(id)}`
  );
  return res.request;
}

export async function submitPassportRequest(
  passportType: PassportType
): Promise<PassportRequestRecord> {
  const res = await apiRequest<{request: PassportRequestRecord}>(
    '/api/passport-requests',
    {
      method: 'POST',
      body: JSON.stringify({passportType}),
    }
  );
  return res.request;
}

export async function acceptPassportRequest(
  requestId: string,
  payload: {raastNumber: string; raastQrUrl?: string}
): Promise<PassportRequestRecord> {
  const res = await apiRequest<{request: PassportRequestRecord}>(
    `/api/passport-requests/${encodeURIComponent(requestId)}/accept`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.request;
}

export async function submitPassportPaymentProof(
  requestId: string,
  payload: {payerAccountName: string; payerAccountNumber: string}
): Promise<PassportRequestRecord> {
  const res = await apiRequest<{request: PassportRequestRecord}>(
    `/api/passport-requests/${encodeURIComponent(requestId)}/submit-payment`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.request;
}

export async function confirmPassportRequest(
  requestId: string
): Promise<{request: PassportRequestRecord; profile?: UserProfile}> {
  return apiRequest<{request: PassportRequestRecord; profile?: UserProfile}>(
    `/api/passport-requests/${encodeURIComponent(requestId)}/confirm`,
    {
      method: 'POST',
    }
  );
}

export async function cancelPassportRequest(
  requestId: string,
  reason?: string
): Promise<PassportRequestRecord> {
  const res = await apiRequest<{request: PassportRequestRecord}>(
    `/api/passport-requests/${encodeURIComponent(requestId)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify({reason: reason ?? ''}),
    }
  );
  return res.request;
}

export function subscribeToPassportRequests(onChange: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!isSupabaseConfigured || !supabase) return () => {};
  const channel = supabase
    .channel('kevord-passport-requests-live')
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'passport_requests'},
      () => onChange()
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

