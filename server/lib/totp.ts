import crypto from 'crypto';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

function getEncryptionKey(): Buffer {
  const raw = (process.env.TOTP_ENCRYPTION_KEY ?? '').trim();
  if (raw) {
    return crypto.createHash('sha256').update(raw).digest();
  }
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (serviceKey) {
    return crypto.createHash('sha256').update(`axion-totp:${serviceKey}`).digest();
  }
  return EPHEMERAL_FALLBACK_KEY;
}

export function encryptSecret(plainSecret: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plainSecret, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split('.');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('Malformed encrypted TOTP payload');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export async function generateTotpEnrollment(email: string): Promise<{
  base32Secret: string;
  otpauthUri: string;
  qrDataUrl: string;
}> {
  const secret = new OTPAuth.Secret({size: 20});
  const totp = new OTPAuth.TOTP({
    issuer: 'Kevord',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  });

  const otpauthUri = totp.toString();
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 220,
    margin: 2,
    color: {
      dark: '#1F2937',
      light: '#FFFFFF',
    },
  });

  return {
    base32Secret: secret.base32,
    otpauthUri,
    qrDataUrl,
  };
}

export function verifyTotpCode(
  base32Secret: string,
  code: string,
  lastVerifiedStep?: number | null
): {valid: boolean; matchedStep: number | null} {
  const sanitized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(sanitized)) {
    return {valid: false, matchedStep: null};
  }

  const totp = new OTPAuth.TOTP({
    issuer: 'Kevord',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(base32Secret),
  });

  const delta = totp.validate({token: sanitized, window: 1});
  if (delta === null) {
    return {valid: false, matchedStep: null};
  }

  const currentStep = Math.floor(Date.now() / 1000 / 30);
  const matchedStep = currentStep + delta;

  if (lastVerifiedStep != null && matchedStep <= lastVerifiedStep) {
    return {valid: false, matchedStep: null};
  }

  return {valid: true, matchedStep};
}
