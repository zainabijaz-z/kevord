import {Router, type Request, type Response} from 'express';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {isOfficialOwnerEmail} from '../lib/ownerAccess.ts';
import {formatPkDate} from '../lib/pakistanLocale.ts';
import {
  buildJazzCashQrCode,
  generateTreasuryReference,
  getJazzCashConfig,
  getTreasurySummary,
  isValidJazzCashMobile,
  normalizeJazzCashMobile,
  recordTreasuryEntry,
  sanitizeExternalTid,
} from '../lib/jazzcash.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';
import {mapProfileRow} from './profiles.ts';

export const E_PASSPORT_PRICE = 13500;
const MAX_PKR_TX_AMOUNT = 10000000;

const DEFAULT_PAYOUT_METHODS = [
  'Raast',
  'JazzCash',
  'Easypaisa',
  'Bank Transfer (PK)',
];
const ALLOWED_PAYOUT_METHODS = [
  ...DEFAULT_PAYOUT_METHODS,
  'Bank Transfer (ACH)',
  'PayPal',
  'Wise',
];
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

interface TransactionRow {
  id: string;
  kind: string;
  description: string;
  amount: number | string;
  created_at: string;
}

interface ApplicationJoinRow {
  id: string;
  status: 'submitted' | 'in_progress' | 'completed';
  created_at: string;
  opportunities:
    | {
        id: string;
        title: string;
        company: string;
        rate_label: string;
      }
    | {
        id: string;
        title: string;
        company: string;
        rate_label: string;
      }[]
    | null;
}

function buildMonthlyEarnings(txRows: TransactionRow[]) {
  const now = new Date();
  const buckets: {year: number; monthIdx: number; month: string; amount: number}[] = [];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    buckets.push({
      year: d.getFullYear(),
      monthIdx: d.getMonth(),
      month: MONTH_NAMES[d.getMonth()] ?? 'Jan',
      amount: 0,
    });
  }

  for (const tx of txRows) {
    if (tx.kind !== 'earning' && tx.kind !== 'deposit') continue;
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;
    // Chart tracks earnings; include earning transactions by month
    if (tx.kind !== 'earning') continue;
    const created = new Date(tx.created_at);
    if (Number.isNaN(created.getTime())) continue;
    const target = buckets.find(
      (b) =>
        b.year === created.getFullYear() && b.monthIdx === created.getMonth()
    );
    if (target) {
      target.amount = Math.round((target.amount + amt) * 100) / 100;
    }
  }

  return buckets.map(({month, amount}) => ({month, amount}));
}

async function buildBillingPayload(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  userId: string
) {
  await admin
    .from('wallet_accounts')
    .upsert({user_id: userId}, {onConflict: 'user_id', ignoreDuplicates: true});

  const [{data: wallet, error: walletErr}, {data: txRows}, {data: appRows}] =
    await Promise.all([
      admin
        .from('wallet_accounts')
        .select('*')
        .eq('user_id', userId)
        .single(),
      admin
        .from('transactions')
        .select('id, kind, description, amount, created_at')
        .eq('user_id', userId)
        .order('created_at', {ascending: false})
        .limit(50),
      admin
        .from('opportunity_applications')
        .select(
          'id, status, created_at, opportunities(id, title, company, rate_label)'
        )
        .eq('applicant_id', userId)
        .order('created_at', {ascending: false}),
    ]);

  if (walletErr || !wallet) {
    throw new Error('Failed to load billing account.');
  }

  const transactions = ((txRows ?? []) as TransactionRow[]).map((tx) => ({
    id: tx.id,
    description: tx.description,
    date: formatPkDate(tx.created_at, {
      day: '2-digit',
      month: 'short',
    }),
    amount: Number(tx.amount) || 0,
  }));

  const pendingWork = ((appRows ?? []) as ApplicationJoinRow[])
    .map((app) => {
      const opp = Array.isArray(app.opportunities)
        ? app.opportunities[0]
        : app.opportunities;
      if (!opp) return null;
      const statusLabel =
        app.status === 'completed'
          ? 'Completed'
          : app.status === 'in_progress'
            ? 'In progress'
            : 'Submitted';
      const progressPercent =
        app.status === 'completed'
          ? 100
          : app.status === 'in_progress'
            ? 65
            : 35;
      return {
        id: app.id,
        title: opp.title,
        client: opp.company,
        status: statusLabel,
        rateLabel: opp.rate_label,
        progressPercent,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const payoutMethods = Array.isArray(wallet.payout_methods) && wallet.payout_methods.length > 0
    ? wallet.payout_methods.map(String)
    : DEFAULT_PAYOUT_METHODS;

  return {
    billing: {
      totalEarnings: Number(wallet.total_earnings) || 0,
      availableBalance: Number(wallet.available_balance) || 0,
      pendingBalance: Number(wallet.pending_balance) || 0,
      monthlyEarnings: buildMonthlyEarnings((txRows ?? []) as TransactionRow[]),
      payoutMethods,
      selectedPayoutMethod: String(
        wallet.selected_payout_method || DEFAULT_PAYOUT_METHODS[0]
      ),
      transactions,
    },
    pendingWork,
    passportPrice: E_PASSPORT_PRICE,
  };
}

export function createBillingRouter(): Router {
  const router = Router();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // Get backend JazzCash treasury account info & summary
  router.get('/jazzcash-info', async (req, res) => {
    const admin = getSupabaseAdmin();
    const cfg = getJazzCashConfig();

    let includeEntries = false;
    if (admin) {
      const user = await verifyBearerUser(req.headers.authorization);
      if (user) {
        const {data: profile} = await admin
          .from('profiles')
          .select('is_owner, is_manager, is_admin')
          .eq('id', user.id)
          .maybeSingle();
        includeEntries = Boolean(
          profile?.is_owner ||
            profile?.is_manager ||
            profile?.is_admin ||
            isOfficialOwnerEmail(user.email)
        );
      }
    } else {
      includeEntries = true;
    }

    const summary = await getTreasurySummary(admin, includeEntries);
    res.json({
      ...cfg,
      summary: includeEntries
        ? summary
        : {
            totalInflowUsd: 0,
            totalOutflowUsd: 0,
            netBalanceUsd: 0,
            totalSalesUsd: 0,
            totalInflowPkr: 0,
            totalOutflowPkr: 0,
            netBalancePkr: 0,
            entries: [],
          },
    });
  });

  // Generate a scannable JazzCash QR code for deposits, withdrawals, or website purchases (in PKR)
  router.post('/jazzcash-qr', async (req, res) => {
    const rawPurpose = String(req.body?.purpose ?? 'deposit').trim();
    const purpose =
      rawPurpose === 'passport_purchase' ||
      rawPurpose === 'course_purchase' ||
      rawPurpose === 'withdrawal' ||
      rawPurpose === 'withdraw' ||
      rawPurpose === 'deposit'
        ? rawPurpose === 'withdraw'
          ? 'withdrawal'
          : rawPurpose
        : 'deposit';

    let amountPkr = Number(
      req.body?.amountPkr !== undefined ? req.body.amountPkr : req.body?.amountUsd
    );
    if (purpose === 'passport_purchase') {
      amountPkr = E_PASSPORT_PRICE;
    }

    if (
      !Number.isFinite(amountPkr) ||
      amountPkr < 1 ||
      amountPkr > MAX_PKR_TX_AMOUNT
    ) {
      res.status(400).json({
        error: `Enter a valid amount between PKR 1 and PKR ${MAX_PKR_TX_AMOUNT.toLocaleString()}.`,
      });
      return;
    }

    const recipientMobileRaw = String(req.body?.jazzcashMobile ?? '').trim();
    const recipientMobile =
      recipientMobileRaw && isValidJazzCashMobile(recipientMobileRaw)
        ? normalizeJazzCashMobile(recipientMobileRaw)
        : undefined;
    const recipientName = String(req.body?.accountTitle ?? '').trim().slice(0, 80) || undefined;

    try {
      const qr = await buildJazzCashQrCode({
        purpose,
        amountPkr: Math.round(amountPkr),
        recipientMobile,
        recipientName,
      });
      res.json({
        qrDataUrl: qr.qrDataUrl,
        referenceId: qr.referenceId,
        amountUsd: qr.amountUsd,
        amountPkr: qr.amountPkr,
        usdToPkrRate: qr.usdToPkrRate,
        merchantName: qr.merchantName,
        accountNumber: qr.accountNumber,
        tillId: qr.tillId,
        iban: qr.iban,
        configured: qr.configured,
        purpose: qr.purpose,
      });
    } catch {
      res.status(500).json({error: 'Failed to generate JazzCash QR code.'});
    }
  });

  // Preview-mode server-side ledger recording (automatically disabled once Supabase is configured)
  router.post('/preview-ledger', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (admin) {
      res.status(403).json({
        error: 'Preview ledger endpoint is disabled while Supabase is configured.',
      });
      return;
    }

    const rawKind = String(req.body?.kind ?? '').trim();
    if (
      rawKind !== 'deposit' &&
      rawKind !== 'withdrawal' &&
      rawKind !== 'passport_purchase' &&
      rawKind !== 'course_purchase'
    ) {
      res.status(400).json({error: 'Unsupported treasury transaction kind.'});
      return;
    }

    const amountPkr =
      rawKind === 'passport_purchase'
        ? E_PASSPORT_PRICE
        : Number(
            req.body?.amountPkr !== undefined
              ? req.body.amountPkr
              : req.body?.amountUsd
          );
    if (
      !Number.isFinite(amountPkr) ||
      amountPkr < 1 ||
      amountPkr > MAX_PKR_TX_AMOUNT
    ) {
      res.status(400).json({error: 'Invalid transaction amount.'});
      return;
    }

    const rawMobile = String(req.body?.jazzcashMobile ?? '').trim();
    if (rawMobile && !isValidJazzCashMobile(rawMobile)) {
      res.status(400).json({
        error: 'Enter a valid JazzCash mobile number (e.g. 0300-1234567).',
      });
      return;
    }

    const direction = rawKind === 'withdrawal' ? 'outflow' : 'inflow';
    const referenceId =
      sanitizeExternalTid(String(req.body?.referenceId ?? '')) ||
      generateTreasuryReference(rawKind === 'withdrawal' ? 'AXOUT' : 'AXJC');
    const externalTid = sanitizeExternalTid(String(req.body?.externalTid ?? ''));
    const counterpartyName = String(req.body?.accountTitle ?? '').trim();
    const description =
      String(req.body?.description ?? '').trim() ||
      (rawKind === 'passport_purchase'
        ? 'Verified E-Passport purchase via JazzCash'
        : rawKind === 'deposit'
          ? 'Wallet deposit via JazzCash'
          : rawKind === 'withdrawal'
            ? 'Wallet withdrawal to JazzCash'
            : 'Course purchase via JazzCash');

    const entry = await recordTreasuryEntry(null, {
      userId: null,
      kind: rawKind,
      direction,
      amountPkr: Math.round(amountPkr),
      referenceId,
      counterpartyAccount: rawMobile ? normalizeJazzCashMobile(rawMobile) : '',
      counterpartyName,
      externalTid,
      paymentMethod: String(req.body?.paymentMethod ?? 'JazzCash'),
      description,
    });

    const summary = await getTreasurySummary(null, true);
    res.json({entry, summary});
  });

  // Get wallet balances, earnings history, ledger transactions, pending work, and E-Passport price
  router.get('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    try {
      const payload = await buildBillingPayload(admin, user.id);
      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load billing.',
      });
    }
  });

  // Server-validated deposit into wallet via atomic SQL RPC
  router.post('/deposit', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const rawAmount = Number(req.body?.amount);
    if (
      !Number.isFinite(rawAmount) ||
      rawAmount < 1 ||
      rawAmount > MAX_PKR_TX_AMOUNT
    ) {
      res.status(400).json({
        error: `Enter a valid deposit amount between PKR 1 and PKR ${MAX_PKR_TX_AMOUNT.toLocaleString()}.`,
      });
      return;
    }
    const cleanAmount = Math.round(rawAmount * 100) / 100;
    const rawMobile = String(req.body?.jazzcashMobile ?? '').trim();
    if (rawMobile && !isValidJazzCashMobile(rawMobile)) {
      res.status(400).json({
        error: 'Enter a valid JazzCash mobile number (e.g. 0300-1234567).',
      });
      return;
    }
    const normalizedMobile = rawMobile ? normalizeJazzCashMobile(rawMobile) : '';
    const externalTid = sanitizeExternalTid(String(req.body?.externalTid ?? ''));
    const referenceId =
      sanitizeExternalTid(String(req.body?.referenceId ?? '')) ||
      generateTreasuryReference('AXJC');

    const {error} = await admin.rpc('billing_deposit', {
      p_user_id: user.id,
      p_amount: cleanAmount,
    });

    if (error) {
      res.status(400).json({error: error.message || 'Deposit failed.'});
      return;
    }

    await recordTreasuryEntry(admin, {
      userId: user.id,
      kind: 'deposit',
      direction: 'inflow',
      amountPkr: cleanAmount,
      referenceId,
      counterpartyAccount: normalizedMobile,
      externalTid,
      paymentMethod: 'Raast',
      description: `Deposit${normalizedMobile ? ` from ${normalizedMobile}` : ''} (${referenceId})`,
    });

    try {
      const payload = await buildBillingPayload(admin, user.id);
      broadcastLiveEvent('billing', {userId: user.id});
      res.json(payload);
    } catch {
      res.status(500).json({error: 'Deposit succeeded but failed to refresh wallet.'});
    }
  });

  // Server-validated withdrawal from wallet via atomic SQL RPC (strictly limited to available_balance)
  router.post('/withdraw', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const rawAmount = Number(req.body?.amount);
    if (
      !Number.isFinite(rawAmount) ||
      rawAmount < 1 ||
      rawAmount > MAX_PKR_TX_AMOUNT
    ) {
      res.status(400).json({
        error: `Enter a valid withdrawal amount between PKR 1 and PKR ${MAX_PKR_TX_AMOUNT.toLocaleString()}.`,
      });
      return;
    }
    const cleanAmount = Math.round(rawAmount * 100) / 100;

    // Pre-check available_balance (pending_balance and total_earnings are NOT withdrawable)
    const {data: walletRecord} = await admin
      .from('wallet_accounts')
      .select('available_balance, pending_balance, total_earnings')
      .eq('user_id', user.id)
      .maybeSingle();

    const availableBalance = Number(walletRecord?.available_balance) || 0;
    if (cleanAmount > availableBalance) {
      res.status(400).json({
        error: `Withdrawal exceeds your available balance (PKR ${availableBalance.toLocaleString()}). Pending balance cannot be withdrawn.`,
      });
      return;
    }

    const rawMethod = String(req.body?.method ?? '').trim();
    const safeMethod = ALLOWED_PAYOUT_METHODS.includes(rawMethod)
      ? rawMethod
      : 'Raast';
    const rawMobile = String(req.body?.jazzcashMobile ?? '').trim();
    const accountTitle = String(req.body?.accountTitle ?? '').trim().slice(0, 80);

    const normalizedMobile = rawMobile ? normalizeJazzCashMobile(rawMobile) : '';
    const referenceId =
      sanitizeExternalTid(String(req.body?.referenceId ?? '')) ||
      generateTreasuryReference('AXOUT');
    const methodLabel =
      safeMethod === 'Raast' && normalizedMobile
        ? `Raast (${normalizedMobile})`
        : safeMethod;

    const {error} = await admin.rpc('billing_withdraw', {
      p_user_id: user.id,
      p_amount: cleanAmount,
      p_method: methodLabel,
    });

    if (error) {
      res.status(400).json({error: error.message || 'Withdrawal failed.'});
      return;
    }

    await recordTreasuryEntry(admin, {
      userId: user.id,
      kind: 'withdrawal',
      direction: 'outflow',
      amountPkr: cleanAmount,
      referenceId,
      counterpartyAccount: normalizedMobile,
      counterpartyName: accountTitle,
      paymentMethod: safeMethod,
      description: `Payout to ${methodLabel}${accountTitle ? ` · ${accountTitle}` : ''} (${referenceId})`,
    });

    try {
      const payload = await buildBillingPayload(admin, user.id);
      broadcastLiveEvent('billing', {userId: user.id});
      res.json(payload);
    } catch {
      res
        .status(500)
        .json({error: 'Withdrawal succeeded but failed to refresh wallet.'});
    }
  });

  // Update preferred payout method
  router.patch('/payout-method', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const method = String(req.body?.method ?? '').trim();
    if (!ALLOWED_PAYOUT_METHODS.includes(method)) {
      res.status(400).json({error: 'Unsupported payout method.'});
      return;
    }

    await admin
      .from('wallet_accounts')
      .upsert(
        {
          user_id: user.id,
          selected_payout_method: method,
          updated_at: new Date().toISOString(),
        },
        {onConflict: 'user_id'}
      );

    broadcastLiveEvent('billing', {userId: user.id});
    res.json({ok: true, selectedPayoutMethod: method});
  });

  // Purchase verified E-Passport using server-controlled price & atomic conditional deduction
  router.post('/purchase-passport', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    try {
      await admin
        .from('wallet_accounts')
        .upsert({user_id: user.id}, {onConflict: 'user_id', ignoreDuplicates: true});

      const [{data: existingProfile, error: profileLoadErr}, {data: wallet, error: walletLoadErr}] =
        await Promise.all([
          admin
            .from('profiles')
            .select('id, has_passport, is_verified, passport_id')
            .eq('id', user.id)
            .maybeSingle(),
          admin
            .from('wallet_accounts')
            .select('user_id, available_balance')
            .eq('user_id', user.id)
            .maybeSingle(),
        ]);

      if (profileLoadErr || !existingProfile) {
        res.status(404).json({error: 'Profile not found for this account.'});
        return;
      }

      if (existingProfile.has_passport) {
        res.status(400).json({error: 'E-Passport is already active on this account.'});
        return;
      }

      if (walletLoadErr || !wallet) {
        res.status(500).json({error: 'Unable to load wallet account.'});
        return;
      }

      const paymentSource =
        req.body?.paymentSource === 'jazzcash_qr' ? 'jazzcash_qr' : 'wallet';
      const rawMobile = String(req.body?.jazzcashMobile ?? '').trim();
      const externalTid = sanitizeExternalTid(String(req.body?.externalTid ?? ''));
      if (paymentSource === 'jazzcash_qr') {
        if (!rawMobile || !isValidJazzCashMobile(rawMobile)) {
          res.status(400).json({
            error: 'Enter your JazzCash mobile number (e.g. 0300-1234567) to confirm payment.',
          });
          return;
        }
        if (externalTid.length < 6) {
          res.status(400).json({
            error: 'Enter the JazzCash Transaction ID (TID, at least 6 characters).',
          });
          return;
        }
      } else if (rawMobile && !isValidJazzCashMobile(rawMobile)) {
        res.status(400).json({
          error: 'Enter a valid JazzCash mobile number (e.g. 0300-1234567).',
        });
        return;
      }
      const normalizedMobile = rawMobile ? normalizeJazzCashMobile(rawMobile) : '';
      const referenceId =
        sanitizeExternalTid(String(req.body?.referenceId ?? '')) ||
        generateTreasuryReference('AXPASS');

      const currentBalance = Number(wallet.available_balance) || 0;
      if (paymentSource === 'wallet' && currentBalance < E_PASSPORT_PRICE) {
        const needed = Math.max(0, Math.ceil((E_PASSPORT_PRICE - currentBalance) * 100) / 100);
        res.status(400).json({
          error: `Insufficient available balance. Deposit PKR ${needed.toLocaleString()} more or request an E-Passport via Raast.`,
        });
        return;
      }

      // Generate a unique ABCD-123456 format passport identifier (4 letters + '-' + 6 digits)
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      let newPassportId = '';
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const prefix =
          alphabet[Math.floor(Math.random() * alphabet.length)] +
          alphabet[Math.floor(Math.random() * alphabet.length)] +
          alphabet[Math.floor(Math.random() * alphabet.length)] +
          alphabet[Math.floor(Math.random() * alphabet.length)];
        const digits = String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
        const candidate = `${prefix}-${digits}`;
        const {data: collision} = await admin
          .from('profiles')
          .select('id')
          .eq('passport_id', candidate)
          .maybeSingle();
        if (!collision) {
          newPassportId = candidate;
          break;
        }
      }

      if (!newPassportId) {
        res.status(500).json({error: 'Could not allocate a unique passport number. Please retry.'});
        return;
      }

      const nowIso = new Date().toISOString();

      if (paymentSource === 'wallet') {
        const nextBalance = Math.round((currentBalance - E_PASSPORT_PRICE) * 100) / 100;
        const {data: deductedWallet, error: deductErr} = await admin
          .from('wallet_accounts')
          .update({
            available_balance: nextBalance,
            updated_at: nowIso,
          })
          .eq('user_id', user.id)
          .eq('available_balance', wallet.available_balance)
          .gte('available_balance', E_PASSPORT_PRICE)
          .select('user_id, available_balance')
          .maybeSingle();

        if (deductErr || !deductedWallet) {
          res.status(409).json({
            error: 'Wallet balance changed or is insufficient. Please refresh and try again.',
          });
          return;
        }
      }

      const {data: activatedProfile, error: activateErr} = await admin
        .from('profiles')
        .update({
          has_passport: true,
          is_verified: true,
          passport_id: newPassportId,
          updated_at: nowIso,
        })
        .eq('id', user.id)
        .eq('has_passport', false)
        .select('*')
        .maybeSingle();

      if (activateErr || !activatedProfile) {
        if (paymentSource === 'wallet') {
          await admin
            .from('wallet_accounts')
            .update({
              available_balance: wallet.available_balance,
              updated_at: new Date().toISOString(),
            })
            .eq('user_id', user.id);
        }

        res.status(500).json({
          error: activateErr?.message || 'Unable to activate E-Passport on your profile.',
        });
        return;
      }

      await Promise.all([
        admin.from('transactions').insert({
          user_id: user.id,
          kind: 'passport_purchase',
          description:
            paymentSource === 'jazzcash_qr'
              ? `Verified E-Passport activation (${newPassportId})`
              : `Verified E-Passport activation (${newPassportId})`,
          amount: -E_PASSPORT_PRICE,
        }),
        admin.from('notifications').insert({
          user_id: user.id,
          actor_id: user.id,
          title: `Your E-Passport ${newPassportId} is now verified`,
          target_tab: 'profile',
        }),
        recordTreasuryEntry(admin, {
          userId: user.id,
          kind: 'passport_purchase',
          direction: 'inflow',
          amountPkr: E_PASSPORT_PRICE,
          referenceId,
          counterpartyAccount: normalizedMobile,
          externalTid,
          paymentMethod:
            paymentSource === 'jazzcash_qr' ? 'Raast' : 'Wallet',
          description: `E-Passport sale (${newPassportId})`,
        }),
      ]);

      const [{count: supporterCount}, billingPayload] = await Promise.all([
        admin
          .from('supporter_requests')
          .select('id', {count: 'exact', head: true})
          .eq('status', 'accepted')
          .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`),
        buildBillingPayload(admin, user.id),
      ]);

      broadcastLiveEvent('billing', {userId: user.id});
      broadcastLiveEvent('profile', {userId: user.id});
      res.json({
        passportId: newPassportId,
        profile: mapProfileRow(activatedProfile, supporterCount ?? 0),
        ...billingPayload,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to complete E-Passport purchase.',
      });
    }
  });

  return router;
}
