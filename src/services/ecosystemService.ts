import {apiRequest} from '../lib/api';
import type {EcosystemKind, EcosystemRecord} from '../types';

export async function fetchEcosystemRecords(
  kind: EcosystemKind
): Promise<EcosystemRecord[]> {
  const res = await apiRequest<{records: EcosystemRecord[]}>(
    `/api/ecosystem/${encodeURIComponent(kind)}`
  );
  return Array.isArray(res.records) ? res.records : [];
}

export async function createEcosystemRecord(
  kind: EcosystemKind,
  input: {
    title: string;
    status?: string;
    payload?: Record<string, unknown>;
  }
): Promise<EcosystemRecord> {
  const res = await apiRequest<{record: EcosystemRecord}>(
    `/api/ecosystem/${encodeURIComponent(kind)}`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  return res.record;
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
  const res = await apiRequest<{record: EcosystemRecord}>(
    `/api/ecosystem/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  );
  return res.record;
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
