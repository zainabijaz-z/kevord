import {apiRequest} from '../lib/api';
import type {EcosystemKind, EcosystemRecord} from '../types';

export async function fetchEcosystemRecords(
  kind: EcosystemKind
): Promise<EcosystemRecord[]> {
  const res = await apiRequest<{
    items?: EcosystemRecord[];
    records?: EcosystemRecord[];
  }>(`/api/ecosystem/${encodeURIComponent(kind)}`);
  const list = Array.isArray(res.items)
    ? res.items
    : Array.isArray(res.records)
      ? res.records
      : [];
  return list.filter((item): item is EcosystemRecord => Boolean(item && item.id));
}

export async function createEcosystemRecord(
  kind: EcosystemKind,
  input: {
    title: string;
    status?: string;
    payload?: Record<string, unknown>;
  }
): Promise<EcosystemRecord> {
  const res = await apiRequest<{
    item?: EcosystemRecord;
    record?: EcosystemRecord;
  }>(`/api/ecosystem/${encodeURIComponent(kind)}`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  const record = res.item ?? res.record;
  if (!record || !record.id) {
    throw new Error('Server returned an invalid record.');
  }
  return record;
}

export async function updateEcosystemRecord(
  kind: EcosystemKind,
  id: string,
  input: {
    title?: string;
    status?: string;
    payload?: Record<string, unknown>;
  }
): Promise<EcosystemRecord> {
  const res = await apiRequest<{
    item?: EcosystemRecord;
    record?: EcosystemRecord;
  }>(`/api/ecosystem/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  const record = res.item ?? res.record;
  if (!record || !record.id) {
    throw new Error('Server returned an invalid record.');
  }
  return record;
}

export async function deleteEcosystemRecord(
  kind: EcosystemKind,
  id: string
): Promise<string> {
  const res = await apiRequest<{deletedId: string}>(
    `/api/ecosystem/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );
  return res.deletedId;
}
