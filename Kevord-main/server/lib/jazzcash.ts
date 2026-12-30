import crypto from 'crypto';
import QRCode from 'qrcode';
import type {SupabaseClient} from '@supabase/supabase-js';

export interface JazzCashConfig {
  configured: boolean;
  merchantName: string;
  accountNumber: string;
  tillId: string;
  iban: string;
  usdToPkrRate: number;
}

export type TreasuryEntryKind =
  | 'deposit'
  | 'withdrawal'
  | 'passport_purchase'
  | 'course_purchase';

export interface TreasuryLedgerEntry {
  id: string;
  userId: string | null;
  kind: TreasuryEntryKind;
  direction: 'inflow' | 'outflow';
  amountUsd: number;
  amountPkr: number;
  referenceId: string;
  counterpartyAccount: string;
  counterpartyName: string;
  externalTid: string;
  paymentMethod: string;
  description: string;
  createdAt: string;
}

const previewTreasuryLedger: TreasuryLedgerEntry[] = [];

export function getJazzCashConfig(): JazzCashConfig {
  const merchantName = (process.env.JAZZCASH_MERCHANT_NAME ?? '').trim();
  const accountNumber = (process.env.JAZZCASH_ACCOUNT_NUMBER ?? '').trim();
  const tillId = (process.env.JAZZCASH_TILL_ID ?? '').trim();
  const iban = (process.env.JAZZCASH_IBAN ?? '').trim();
  const rawRate = Number(process.env.JAZZCASH_USD_TO_PKR_RATE ?? '278');
  const usdToPkrRate =
    Number.isFinite(rawRate) && rawRate > 0 ? Math.round(rawRate * 100) / 100 : 278;

  const configured = Boolean(accountNumber || tillId || iban);

  return {
    configured,
    merchantName: merchantName || 'Kevord Treasury',
    accountNumber,
    tillId,
    iban,
    usdToPkrRate,
  };
}

export function normalizeJazzCashMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (/^923\d{9}$/.test(digits)) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isValidJazzCashMobile(raw: string): boolean {
  const normalized = normalizeJazzCashMobile(raw);
  return /^03\d{9}$/.test(normalized);
}

export function sanitizeExternalTid(raw: string): string {
  return raw
    .trim()
    .replace(/[^A-Za-z0-9\-_]/g, '')
    .slice(0, 40);
}

export function generateTreasuryReference(prefix = 'AXJC'): string {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${rand}`;
}

export function usdToPkr(amountUsd: number, rate: number): number {
  return Math.round(amountUsd * rate);
}

export async function buildJazzCashQrCode(params: {
  purpose: TreasuryEntryKind;
  amountPkr?: number;
  amountUsd?: number;
  referenceId?: string;
  recipientMobile?: string;
  recipientName?: string;
}): Promise<{
  qrDataUrl: string;
  referenceId: string;
  amountUsd: number;
  amountPkr: number;
  usdToPkrRate: number;
  merchantName: string;
  accountNumber: string;
  tillId: string;
  iban: string;
  configured: boolean;
  payload: string;
  purpose: TreasuryEntryKind;
}> {
  const cfg = getJazzCashConfig();
  const resolvedPkr =
    typeof params.amountPkr === 'number' && Number.isFinite(params.amountPkr)
      ? Math.round(params.amountPkr)
      : usdToPkr(Number(params.amountUsd) || 0, cfg.usdToPkrRate);
  const amountPkr = Math.max(0, resolvedPkr);
  const amountUsd = Math.round((amountPkr / cfg.usdToPkrRate) * 100) / 100;
  const referenceId =
    params.referenceId ||
    generateTreasuryReference(params.purpose === 'withdrawal' ? 'AXOUT' : 'AXJC');
  const recipientMobile = params.recipientMobile
    ? normalizeJazzCashMobile(params.recipientMobile)
    : '';
  const recipientName = (params.recipientName ?? '').trim().slice(0, 80);

  const payloadParts = [
    params.purpose === 'withdrawal' ? 'JAZZCASH_WITHDRAW' : 'JAZZCASH_PAY',
    `MERCHANT=${cfg.merchantName}`,
    cfg.accountNumber ? `ACCOUNT=${cfg.accountNumber}` : '',
    cfg.tillId ? `TILL=${cfg.tillId}` : '',
    cfg.iban ? `IBAN=${cfg.iban}` : '',
    recipientMobile ? `RECIPIENT=${recipientMobile}` : '',
    recipientName ? `RECIPIENT_NAME=${recipientName}` : '',
    `AMOUNT_PKR=${amountPkr}`,
    `CURRENCY=PKR`,
    `REF=${referenceId}`,
    `PURPOSE=${params.purpose}`,
  ].filter(Boolean);

  const payload = payloadParts.join('|');
  const qrDataUrl = await QRCode.toDataURL(payload, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1F2937',
      light: '#FFFFFF',
    },
  });

  return {
    qrDataUrl,
    referenceId,
    amountUsd,
    amountPkr,
    usdToPkrRate: cfg.usdToPkrRate,
    merchantName: cfg.merchantName,
    accountNumber: cfg.accountNumber,
    tillId: cfg.tillId,
    iban: cfg.iban,
    configured: cfg.configured,
    payload,
    purpose: params.purpose,
  };
}

export async function recordTreasuryEntry(
  admin: SupabaseClient | null,
  input: {
    userId: string | null;
    kind: TreasuryEntryKind;
    direction: 'inflow' | 'outflow';
    amountPkr?: number;
    amountUsd?: number;
    referenceId: string;
    counterpartyAccount?: string;
    counterpartyName?: string;
    externalTid?: string;
    paymentMethod?: string;
    description: string;
  }
): Promise<TreasuryLedgerEntry> {
  const cfg = getJazzCashConfig();
  const resolvedPkr =
    typeof input.amountPkr === 'number' && Number.isFinite(input.amountPkr)
      ? Math.round(Math.abs(input.amountPkr))
      : usdToPkr(Math.abs(Number(input.amountUsd) || 0), cfg.usdToPkrRate);
  const cleanPkr = Math.max(0, resolvedPkr);
  const cleanUsd = Math.round((cleanPkr / cfg.usdToPkrRate) * 100) / 100;
  const createdAt = new Date().toISOString();

  const entry: TreasuryLedgerEntry = {
    id: crypto.randomUUID(),
    userId: input.userId,
    kind: input.kind,
    direction: input.direction,
    amountUsd: cleanUsd,
    amountPkr: cleanPkr,
    referenceId: input.referenceId,
    counterpartyAccount: (input.counterpartyAccount ?? '').trim().slice(0, 40),
    counterpartyName: (input.counterpartyName ?? '').trim().slice(0, 80),
    externalTid: sanitizeExternalTid(input.externalTid ?? ''),
    paymentMethod: (input.paymentMethod ?? 'JazzCash').trim().slice(0, 40),
    description: input.description.trim().slice(0, 240),
    createdAt,
  };

  if (admin) {
    try {
      const {data} = await admin
        .from('treasury_ledger')
        .insert({
          id: entry.id,
          user_id: entry.userId,
          kind: entry.kind,
          direction: entry.direction,
          amount_usd: entry.amountUsd,
          amount_pkr: entry.amountPkr,
          reference_id: entry.referenceId,
          counterparty_account: entry.counterpartyAccount || null,
          counterparty_name: entry.counterpartyName || null,
          external_tid: entry.externalTid || null,
          payment_method: entry.paymentMethod,
          description: entry.description,
        })
        .select('id, created_at')
        .maybeSingle();
      if (data?.created_at) {
        entry.createdAt = String(data.created_at);
      }
      return entry;
    } catch {
      // Fallback to in-memory log if migration hasn't added treasury_ledger yet
    }
  }

  previewTreasuryLedger.unshift(entry);
  if (previewTreasuryLedger.length > 200) {
    previewTreasuryLedger.length = 200;
  }
  return entry;
}

export async function getTreasurySummary(
  admin: SupabaseClient | null,
  includeEntries: boolean
): Promise<{
  totalInflowUsd: number;
  totalOutflowUsd: number;
  netBalanceUsd: number;
  totalSalesUsd: number;
  totalInflowPkr: number;
  totalOutflowPkr: number;
  netBalancePkr: number;
  entries: TreasuryLedgerEntry[];
}> {
  const cfg = getJazzCashConfig();
  let rows: TreasuryLedgerEntry[] = [];

  if (admin) {
    try {
      const {data, error} = await admin
        .from('treasury_ledger')
        .select('*')
        .order('created_at', {ascending: false})
        .limit(200);
      if (!error && Array.isArray(data)) {
        rows = data.map((r) => ({
          id: String(r.id),
          userId: r.user_id ? String(r.user_id) : null,
          kind: r.kind as TreasuryEntryKind,
          direction: r.direction as 'inflow' | 'outflow',
          amountUsd: Number(r.amount_usd) || 0,
          amountPkr: Number(r.amount_pkr) || 0,
          referenceId: String(r.reference_id ?? ''),
          counterpartyAccount: String(r.counterparty_account ?? ''),
          counterpartyName: String(r.counterparty_name ?? ''),
          externalTid: String(r.external_tid ?? ''),
          paymentMethod: String(r.payment_method ?? 'JazzCash'),
          description: String(r.description ?? ''),
          createdAt: String(r.created_at ?? ''),
        }));
      }
    } catch {
      rows = [];
    }
  } else {
    rows = [...previewTreasuryLedger];
  }

  let totalInflowUsd = 0;
  let totalOutflowUsd = 0;
  let totalSalesUsd = 0;
  for (const row of rows) {
    if (row.direction === 'inflow') {
      totalInflowUsd += row.amountUsd;
      if (row.kind === 'passport_purchase' || row.kind === 'course_purchase') {
        totalSalesUsd += row.amountUsd;
      }
    } else {
      totalOutflowUsd += row.amountUsd;
    }
  }

  totalInflowUsd = Math.round(totalInflowUsd * 100) / 100;
  totalOutflowUsd = Math.round(totalOutflowUsd * 100) / 100;
  totalSalesUsd = Math.round(totalSalesUsd * 100) / 100;
  const netBalanceUsd = Math.round((totalInflowUsd - totalOutflowUsd) * 100) / 100;

  return {
    totalInflowUsd,
    totalOutflowUsd,
    netBalanceUsd,
    totalSalesUsd,
    totalInflowPkr: usdToPkr(totalInflowUsd, cfg.usdToPkrRate),
    totalOutflowPkr: usdToPkr(totalOutflowUsd, cfg.usdToPkrRate),
    netBalancePkr: usdToPkr(netBalanceUsd, cfg.usdToPkrRate),
    entries: includeEntries ? rows.slice(0, 25) : [],
  };
}
