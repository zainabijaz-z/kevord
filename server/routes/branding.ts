import {Router} from 'express';
import {isOfficialOwnerEmail} from '../lib/ownerAccess.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

export const DEFAULT_BRAND_LOGO_URL = '/assets/branding/kevord-logo.png';
export const DEFAULT_BRAND_FAVICON_URL = '/assets/branding/kevord-favicon.png';

const ALLOWED_IMAGE_DATA_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/gif;base64,',
  'data:image/x-icon;base64,',
  'data:image/vnd.microsoft.icon;base64,',
];
const MAX_BRAND_IMAGE_LENGTH = 500_000;

function isSafeBrandImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_BRAND_IMAGE_LENGTH) return false;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  ) {
    return !trimmed.startsWith('//');
  }
  const lower = trimmed.toLowerCase();
  return ALLOWED_IMAGE_DATA_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function inferMimeType(url: string): string {
  const lower = url.toLowerCase();
  if (lower.startsWith('data:image/jpeg;') || lower.startsWith('data:image/jpg;')) {
    return 'image/jpeg';
  }
  if (lower.startsWith('data:image/webp;')) return 'image/webp';
  if (lower.startsWith('data:image/gif;')) return 'image/gif';
  if (lower.startsWith('data:image/x-icon;') || lower.startsWith('data:image/vnd.microsoft.icon;')) {
    return 'image/x-icon';
  }
  return 'image/png';
}

export function createBrandingRouter(): Router {
  const router = Router();

  // Public read: load website logo and tab favicon from public.site_branding
  router.get('/', async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=120');
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.json({
        logoUrl: DEFAULT_BRAND_LOGO_URL,
        faviconUrl: DEFAULT_BRAND_FAVICON_URL,
        source: 'default',
      });
      return;
    }

    try {
      const {data, error} = await admin
        .from('site_branding')
        .select('key, value')
        .in('key', ['logo', 'favicon']);

      if (error || !data || data.length === 0) {
        res.json({
          logoUrl: DEFAULT_BRAND_LOGO_URL,
          faviconUrl: DEFAULT_BRAND_FAVICON_URL,
          source: 'default',
        });
        return;
      }

      let logoUrl = DEFAULT_BRAND_LOGO_URL;
      let faviconUrl = DEFAULT_BRAND_FAVICON_URL;
      for (const row of data) {
        if (row.key === 'logo' && isSafeBrandImageUrl(row.value)) {
          logoUrl = row.value;
        } else if (row.key === 'favicon' && isSafeBrandImageUrl(row.value)) {
          faviconUrl = row.value;
        }
      }

      res.json({
        logoUrl,
        faviconUrl,
        source: 'database',
      });
    } catch {
      res.json({
        logoUrl: DEFAULT_BRAND_LOGO_URL,
        faviconUrl: DEFAULT_BRAND_FAVICON_URL,
        source: 'default',
      });
    }
  });

  // Owner/Admin only: update website logo and/or tab favicon in Supabase DB
  router.put('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return;
    }

    const {data: profile} = await admin
      .from('profiles')
      .select('is_owner, is_manager, is_admin')
      .eq('id', user.id)
      .maybeSingle();

    if (
      !profile?.is_owner &&
      !profile?.is_manager &&
      !profile?.is_admin &&
      !isOfficialOwnerEmail(user.email)
    ) {
      res.status(403).json({error: 'Only owners or admins can update branding.'});
      return;
    }

    const rows: Array<{
      key: 'logo' | 'favicon';
      value: string;
      mime_type: string;
      updated_at: string;
    }> = [];
    const now = new Date().toISOString();

    if (req.body?.logoUrl !== undefined) {
      if (!isSafeBrandImageUrl(req.body.logoUrl)) {
        res.status(400).json({error: 'Invalid logo image format or size.'});
        return;
      }
      const value = req.body.logoUrl.trim();
      rows.push({
        key: 'logo',
        value,
        mime_type: inferMimeType(value),
        updated_at: now,
      });
    }

    if (req.body?.faviconUrl !== undefined) {
      if (!isSafeBrandImageUrl(req.body.faviconUrl)) {
        res.status(400).json({error: 'Invalid favicon image format or size.'});
        return;
      }
      const value = req.body.faviconUrl.trim();
      rows.push({
        key: 'favicon',
        value,
        mime_type: inferMimeType(value),
        updated_at: now,
      });
    }

    if (rows.length === 0) {
      res.status(400).json({error: 'No branding fields provided.'});
      return;
    }

    const {error} = await admin
      .from('site_branding')
      .upsert(rows, {onConflict: 'key'});

    if (error) {
      res.status(500).json({error: 'Failed to save branding logos.'});
      return;
    }

    const {data: refreshed} = await admin
      .from('site_branding')
      .select('key, value')
      .in('key', ['logo', 'favicon']);

    let logoUrl = DEFAULT_BRAND_LOGO_URL;
    let faviconUrl = DEFAULT_BRAND_FAVICON_URL;
    for (const row of refreshed ?? []) {
      if (row.key === 'logo' && isSafeBrandImageUrl(row.value)) logoUrl = row.value;
      if (row.key === 'favicon' && isSafeBrandImageUrl(row.value)) faviconUrl = row.value;
    }

    res.json({logoUrl, faviconUrl, source: 'database'});
  });

  return router;
}
