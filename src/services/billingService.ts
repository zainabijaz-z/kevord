import {apiRequest} from '../lib/api';
import {isSupabaseConfigured} from '../lib/supabase';
import type {
  BillingState,
  JazzCashQrResponse,
  JazzCashTreasuryInfo,
  PendingWorkItem,
  TreasuryLedgerEntry,
  UserProfile,
} from '../types';

export interface BillingOverviewResponse {
  billing: BillingState;
  pendingWork: PendingWorkItem[];
  passportPrice: number;
}

export interface PassportPurchaseResponse extends BillingOverviewResponse {
  passportId: string;
  profile?: UserProfile;
}

export async function fetchBillingOverview(): Promise<BillingOverviewResponse | null> {
  if (!isSupabaseConfigured) return null;
  return apiRequest<BillingOverviewResponse>('/api/billing');
}

export async function fetchJazzCashTreasuryInfo(): Promise<JazzCashTreasuryInfo> {
  return apiRequest<JazzCashTreasuryInfo>('/api/billing/jazzcash-info');
}

export async function generateJazzCashQr(params: {
  purpose: 'deposit' | 'withdrawal' | 'passport_purchase' | 'course_purchase';
  amountPkr: number;
  jazzcashMobile?: string;
  accountTitle?: string;
}): Promise<JazzCashQrResponse> {
  return apiRequest<JazzCashQrResponse>('/api/billing/jazzcash-qr', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function recordPreviewTreasuryEntry(payload: {
  kind: 'deposit' | 'withdrawal' | 'passport_purchase' | 'course_purchase';
  amountPkr: number;
  jazzcashMobile?: string;
  accountTitle?: string;
  externalTid?: string;
  referenceId?: string;
  paymentMethod?: string;
  description?: string;
}): Promise<{
  entry: TreasuryLedgerEntry;
  summary: JazzCashTreasuryInfo['summary'];
}> {
  return apiRequest('/api/billing/preview-ledger', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function depositBillingFunds(
  amount: number,
  details?: {jazzcashMobile?: string; externalTid?: string; referenceId?: string}
): Promise<BillingOverviewResponse> {
  return apiRequest<BillingOverviewResponse>('/api/billing/deposit', {
    method: 'POST',
    body: JSON.stringify({amount, ...details}),
  });
}

export async function withdrawBillingFunds(
  amount: number,
  method?: string,
  details?: {jazzcashMobile?: string; accountTitle?: string; referenceId?: string}
): Promise<BillingOverviewResponse> {
  return apiRequest<BillingOverviewResponse>('/api/billing/withdraw', {
    method: 'POST',
    body: JSON.stringify({amount, method, ...details}),
  });
}

export async function updateSelectedPayoutMethod(
  method: string
): Promise<string> {
  const res = await apiRequest<{selectedPayoutMethod: string}>(
    '/api/billing/payout-method',
    {
      method: 'PATCH',
      body: JSON.stringify({method}),
    }
  );
  return res.selectedPayoutMethod;
}

export async function purchaseVerifiedPassport(options?: {
  paymentSource?: 'wallet' | 'jazzcash_qr';
  jazzcashMobile?: string;
  externalTid?: string;
  referenceId?: string;
}): Promise<PassportPurchaseResponse> {
  return apiRequest<PassportPurchaseResponse>('/api/billing/purchase-passport', {
    method: 'POST',
    body: JSON.stringify(options ?? {}),
  });
}
