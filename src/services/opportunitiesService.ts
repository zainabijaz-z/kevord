import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {JobApplicationItem, JobItem} from '../types';

export async function fetchOpportunities(): Promise<JobItem[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{opportunities: JobItem[]}>(
    '/api/opportunities'
  );
  return res.opportunities;
}

export async function createOpportunity(
  data: Omit<JobItem, 'id' | 'postedAgo'>
): Promise<JobItem> {
  const res = await apiRequest<{opportunity: JobItem}>('/api/opportunities', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.opportunity;
}

export async function deleteOpportunity(opportunityId: string): Promise<void> {
  await apiRequest(`/api/opportunities/${encodeURIComponent(opportunityId)}`, {
    method: 'DELETE',
  });
}

export async function updateOpportunity(
  opportunityId: string,
  updates: Partial<Omit<JobItem, 'id' | 'postedAgo'>>
): Promise<JobItem> {
  const res = await apiRequest<{opportunity: JobItem}>(
    `/api/opportunities/${encodeURIComponent(opportunityId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }
  );
  return res.opportunity;
}

export async function reportOpportunity(
  opportunityId: string,
  reason: string,
  details?: string
): Promise<{ok: boolean; reportId?: string}> {
  return apiRequest<{ok: boolean; reportId?: string}>(
    `/api/opportunities/${encodeURIComponent(opportunityId)}/report`,
    {
      method: 'POST',
      body: JSON.stringify({reason, details: details || ''}),
    }
  );
}

export async function applyToOpportunity(
  opportunityId: string,
  payload: {note: string; cvUrl?: string; cvName?: string; portfolioUrl?: string}
): Promise<void> {
  await apiRequest(
    `/api/opportunities/${encodeURIComponent(opportunityId)}/apply`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function fetchOpportunityApplications(
  opportunityId: string
): Promise<JobApplicationItem[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{applications: JobApplicationItem[]}>(
    `/api/opportunities/${encodeURIComponent(opportunityId)}/applications`
  );
  return res.applications;
}

export async function updateOpportunityApplicationStatus(
  opportunityId: string,
  applicationId: string,
  status: 'hired' | 'rejected'
): Promise<void> {
  await apiRequest(
    `/api/opportunities/${encodeURIComponent(opportunityId)}/applications/${encodeURIComponent(applicationId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({status}),
    }
  );
}

export function subscribeToOpportunityUpdates(onUpdate: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured) {
    return () => {};
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      onUpdate();
    }, 120);
  };

  const channel = supabase
    .channel('axion-opportunities-realtime')
    .on('postgres_changes', {event: '*', schema: 'public', table: 'opportunities'}, trigger)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'opportunity_applications'}, trigger)
    .subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void supabase.removeChannel(channel);
  };
}
