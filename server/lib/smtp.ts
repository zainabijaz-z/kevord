import nodemailer, {type Transporter} from 'nodemailer';

export interface SmtpConfigStatus {
  configured: boolean;
  missingEnv: string[];
  host: string;
  port: number;
  secure: boolean;
  user: string;
  from: string;
}

let cachedTransportKey = '';
let cachedTransporter: Transporter | null = null;

function escapeHtml(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parsePort(raw: string | undefined): number {
  const parsed = Number.parseInt(String(raw ?? '').trim(), 10);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 65535) {
    return parsed;
  }
  return 587;
}

function parseSecure(raw: string | undefined, port: number): boolean {
  const normalized = String(raw ?? '').trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }
  return port === 465;
}

export const DEFAULT_SMTP_HOST = 'smtp-relay.brevo.com';
export const DEFAULT_SMTP_PORT = 587;
export const DEFAULT_SENDER_NAME = 'Kevord';
export const SIGNUP_CODE_EXPIRY_MINUTES = 5;

function extractEmailAddress(raw: string): string {
  const cleaned = raw.replace(/[\r\n]+/g, ' ').trim();
  const angleMatch = cleaned.match(/<([^<>@\s]+@[^<>@\s]+)>/);
  if (angleMatch?.[1]) {
    return angleMatch[1].trim();
  }
  const bare = cleaned.replace(/[<>"]/g, '').trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bare)) {
    return bare;
  }
  return '';
}

function formatFromAddress(rawFrom: string | undefined, fallbackUser: string): string {
  const fromEmail = extractEmailAddress(String(rawFrom ?? ''));
  if (fromEmail) {
    return `${DEFAULT_SENDER_NAME} <${fromEmail}>`;
  }
  // Mailjet uses an API key (no "@") for SMTP_USER, so only fall back when it's an email
  const fallbackEmail = extractEmailAddress(fallbackUser);
  if (!fallbackEmail) return '';
  return `${DEFAULT_SENDER_NAME} <${fallbackEmail}>`;
}

export function getSmtpConfigStatus(): SmtpConfigStatus {
  const host = (process.env.SMTP_HOST ?? '').trim() || DEFAULT_SMTP_HOST;
  const port = parsePort(process.env.SMTP_PORT);
  const secure = parseSecure(process.env.SMTP_SECURE, port);
  const user = (process.env.SMTP_USER ?? '').trim();
  const pass = process.env.SMTP_PASS ?? '';
  const from = formatFromAddress(process.env.SMTP_FROM, user);

  const missingEnv: string[] = [];
  if (!user) missingEnv.push('SMTP_USER');
  if (!pass.trim()) missingEnv.push('SMTP_PASS');
  if (!from) missingEnv.push('SMTP_FROM');

  return {
    configured: missingEnv.length === 0,
    missingEnv,
    host,
    port,
    secure,
    user,
    from,
  };
}

export function isSmtpConfigured(): boolean {
  return getSmtpConfigStatus().configured;
}

export function getMissingSmtpEnv(): string[] {
  return getSmtpConfigStatus().missingEnv;
}

function getTransporter(): {transporter: Transporter; from: string} {
  const status = getSmtpConfigStatus();
  const pass = process.env.SMTP_PASS ?? '';
  if (!status.configured) {
    throw new Error(
      `SMTP is not configured. Missing: ${status.missingEnv.join(', ')}`
    );
  }

  const key = `${status.host}|${status.port}|${status.secure}|${status.user}|${pass.length}`;
  if (cachedTransporter && cachedTransportKey === key) {
    return {transporter: cachedTransporter, from: status.from};
  }

  cachedTransporter = nodemailer.createTransport({
    host: status.host,
    port: status.port,
    secure: status.secure,
    auth: {
      user: status.user,
      pass,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  cachedTransportKey = key;

  return {transporter: cachedTransporter, from: status.from};
}

function assertSafeHttpUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Verification link must use http or https.');
  }
  return parsed.toString();
}

function formatExpiryUtc(iso: string | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hours}:${minutes} UTC`;
}

function getSafeOptionalHttpUrl(rawUrl: string | undefined): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export async function sendVerificationEmail(params: {
  to: string;
  fullName?: string;
  verificationCode: string;
  expiresInMinutes?: number;
  expiresAtIso?: string;
  verificationUrl?: string;
  logoUrl?: string;
  countdownGifUrl?: string;
  isResend?: boolean;
}): Promise<void> {
  const {transporter, from} = getTransporter();
  const safeRecipient = params.to.replace(/[\r\n]+/g, '').trim().toLowerCase();
  const safeName = String(params.fullName ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, 80);
  const safeCode = String(params.verificationCode ?? '').replace(/\D/g, '').slice(0, 6);
  if (safeCode.length !== 6) {
    throw new Error('Verification code must be exactly 6 digits.');
  }
  const expiresInMinutes =
    Number.isFinite(params.expiresInMinutes) && (params.expiresInMinutes ?? 0) > 0
      ? Math.round(params.expiresInMinutes!)
      : SIGNUP_CODE_EXPIRY_MINUTES;
  const expiryUtcLabel = formatExpiryUtc(params.expiresAtIso);
  const expirySummary = expiryUtcLabel
    ? `Expires in ${expiresInMinutes} minutes (valid until ${expiryUtcLabel})`
    : `Expires in ${expiresInMinutes} minutes`;

  const safeUrl = params.verificationUrl
    ? assertSafeHttpUrl(params.verificationUrl)
    : '';
  const safeLogoUrl = getSafeOptionalHttpUrl(params.logoUrl);
  const safeCountdownUrl = getSafeOptionalHttpUrl(params.countdownGifUrl);

  const escapedName = escapeHtml(safeName);
  const escapedRecipient = escapeHtml(safeRecipient);
  const escapedCode = escapeHtml(safeCode);
  const escapedExpiry = escapeHtml(expirySummary);
  const escapedUrl = safeUrl ? escapeHtml(safeUrl) : '';
  const escapedLogoUrl = safeLogoUrl ? escapeHtml(safeLogoUrl) : '';
  const escapedCountdownUrl = safeCountdownUrl ? escapeHtml(safeCountdownUrl) : '';

  const subject = params.isResend
    ? `${safeCode} is your new Kevord verification code`
    : `${safeCode} is your Kevord verification code`;

  const greetingText = safeName ? `Hi ${safeName},` : 'Hi there,';
  const greetingHtml = escapedName ? `Hi ${escapedName},` : 'Hi there,';

  const textLines = [
    greetingText,
    '',
    'Welcome to Kevord! Use this 6-digit verification code to confirm your email and activate your account:',
    '',
    `Verification code: ${safeCode}`,
    `${expirySummary}.`,
    '',
  ];
  if (safeUrl) {
    textLines.push('Or click this fallback link to verify:', safeUrl, '');
  }
  textLines.push(
    'Never share this code with anyone. Kevord will never ask you for your code.',
    `If you did not create a Kevord account with ${safeRecipient}, you can safely ignore this email.`,
    '',
    '— Kevord'
  );
  const text = textLines.join('\n');

  const logoCellHtml = escapedLogoUrl
    ? `<img src="${escapedLogoUrl}" alt="Kevord" width="40" height="40" style="display:block;width:40px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,0.25);" />`
    : `<div style="width:40px;height:40px;background-color:#FFFFFF;border-radius:12px;text-align:center;line-height:40px;font-weight:800;font-size:20px;color:#5B21B6;">K</div>`;

  const countdownHtml = escapedCountdownUrl
    ? `
                      <img src="${escapedCountdownUrl}" alt="${escapedExpiry}" width="228" height="42" style="display:block;margin:0 auto 6px;width:228px;height:42px;border:0;" />
                      <div style="font-size:11px;font-weight:600;color:#6B7280;">
                        ${escapedExpiry}
                      </div>`
    : `
                      <span style="display:inline-block;background-color:#FEF3C7;border:1px solid #FDE68A;color:#92400E;font-size:12px;font-weight:700;padding:6px 14px;border-radius:999px;">
                        &#9201; ${escapedExpiry}
                      </span>`;

  const fallbackLinkHtml = escapedUrl
    ? `
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;">
                  <tr>
                    <td align="center" style="padding-bottom:10px;">
                      <a href="${escapedUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 22px;font-size:13px;font-weight:600;color:#4C1D95;background-color:#F5F3FF;border:1px solid #DDD6FE;text-decoration:none;border-radius:10px;">
                        Or verify with link &rarr;
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td style="font-size:11px;line-height:1.45;color:#6B7280;text-align:center;word-break:break-all;">
                      ${escapedUrl}
                    </td>
                  </tr>
                </table>`
    : '';

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F4F2FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F2937;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F4F2FA;padding:36px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background-color:#FFFFFF;border:1px solid #E5E2EE;border-radius:20px;overflow:hidden;box-shadow:0 12px 32px rgba(76,29,149,0.10);">
            <tr>
              <td style="background:linear-gradient(135deg,#3B0764 0%,#5B21B6 55%,#7C3AED 100%);padding:28px 32px;text-align:left;">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="vertical-align:middle;">
                      ${logoCellHtml}
                    </td>
                    <td style="padding-left:12px;vertical-align:middle;">
                      <div style="font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;line-height:1.1;">
                        Kevord
                      </div>
                      <div style="font-size:12px;color:#DDD6FE;margin-top:2px;">
                        Verify your new account
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 10px;font-size:22px;font-weight:700;line-height:1.3;color:#111827;">
                  Confirm your email address
                </h1>
                <p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#4B5563;">
                  ${greetingHtml}
                </p>
                <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#4B5563;">
                  Welcome to <strong>Kevord</strong>. Enter the 6-digit verification code below on the website to activate your account and unlock your Skill e-Passport.
                </p>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 16px;">
                  <tr>
                    <td align="center" style="background-color:#F5F3FF;border:1.5px dashed #C4B5FD;border-radius:16px;padding:22px 16px;">
                      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#6D28D9;margin-bottom:8px;">
                        Your verification code
                      </div>
                      <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,'Liberation Mono',monospace;font-size:34px;font-weight:800;letter-spacing:0.28em;color:#4C1D95;line-height:1.2;padding-left:0.28em;">
                        ${escapedCode}
                      </div>
                    </td>
                  </tr>
                </table>

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;">
                  <tr>
                    <td align="center">
                      ${countdownHtml}
                    </td>
                  </tr>
                </table>

                ${fallbackLinkHtml}

                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;">
                  <tr>
                    <td style="background-color:#F9FAFB;border:1px solid #E5E7EB;border-radius:12px;padding:12px 14px;">
                      <p style="margin:0;font-size:12px;line-height:1.5;color:#4B5563;">
                        <strong style="color:#1F2937;">Security notice:</strong> Never share this code with anyone. Kevord will never ask you for your verification code.
                      </p>
                    </td>
                  </tr>
                </table>

                <p style="margin:0;font-size:12px;line-height:1.5;color:#6B7280;">
                  If you did not create a Kevord account with <strong>${escapedRecipient}</strong>, you can safely ignore this email.
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#F8F7FC;border-top:1px solid #ECE9F5;padding:16px 32px;text-align:center;">
                <p style="margin:0;font-size:11px;color:#6B7280;">
                  Sent by <strong>Kevord</strong> &middot; This code expires ${expiresInMinutes} minutes after it was requested.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  await transporter.sendMail({
    from,
    to: safeRecipient,
    subject,
    text,
    html,
  });
}
