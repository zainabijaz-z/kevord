import {Router, type Request, type Response} from 'express';
import {broadcastLiveEvent} from '../lib/liveEvents.ts';
import {formatRelativeTimePk} from '../lib/pakistanLocale.ts';
import {getSupabaseAdmin, verifyBearerUser} from '../lib/supabaseAdmin.ts';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatRelativeTime(isoDate: string): string {
  return formatRelativeTimePk(isoDate);
}

export function createNotificationsRouter(): Router {
  const router = Router();

  const requireAuth = async (req: Request, res: Response) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      res.status(401).json({error: 'Valid authentication session required.'});
      return null;
    }
    return user;
  };

  // GET /api/notifications
  router.get('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const {data, error} = await admin
      .from('notifications')
      .select('id, title, target_tab, is_read, created_at')
      .eq('user_id', user.id)
      .order('created_at', {ascending: false})
      .limit(30);

    if (error) {
      res.status(500).json({error: 'Failed to load notifications.'});
      return;
    }

    res.json({
      notifications: (data ?? []).map((n) => ({
        id: n.id,
        title: n.title,
        timeAgo: formatRelativeTime(n.created_at),
        unread: !n.is_read,
        targetTab: n.target_tab,
      })),
    });
  });

  // POST /api/notifications/read-all
  router.post('/read-all', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const {error} = await admin
      .from('notifications')
      .update({is_read: true})
      .eq('user_id', user.id)
      .eq('is_read', false);

    if (error) {
      res.status(500).json({error: 'Failed to mark notifications as read.'});
      return;
    }

    broadcastLiveEvent('notifications', {userId: user.id});
    res.json({ok: true});
  });

  // POST /api/notifications/:id/read
  router.post('/:id/read', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const notifId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(notifId)) {
      res.status(400).json({error: 'Invalid notification ID.'});
      return;
    }

    const {error} = await admin
      .from('notifications')
      .update({is_read: true})
      .eq('id', notifId)
      .eq('user_id', user.id);

    if (error) {
      res.status(500).json({error: 'Failed to mark notification as read.'});
      return;
    }

    broadcastLiveEvent('notifications', {userId: user.id});
    res.json({ok: true});
  });

  // POST /api/notifications/:id/unread
  router.post('/:id/unread', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const notifId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(notifId)) {
      res.status(400).json({error: 'Invalid notification ID.'});
      return;
    }

    const {error} = await admin
      .from('notifications')
      .update({is_read: false})
      .eq('id', notifId)
      .eq('user_id', user.id);

    if (error) {
      res.status(500).json({error: 'Failed to mark notification as unread.'});
      return;
    }

    broadcastLiveEvent('notifications', {userId: user.id});
    res.json({ok: true});
  });

  // DELETE /api/notifications — delete all notifications for the signed-in user
  router.delete('/', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const {error} = await admin
      .from('notifications')
      .delete()
      .eq('user_id', user.id);

    if (error) {
      res.status(500).json({error: 'Failed to delete notifications.'});
      return;
    }

    broadcastLiveEvent('notifications', {userId: user.id});
    res.json({ok: true});
  });

  // DELETE /api/notifications/:id — delete a single notification owned by the signed-in user
  router.delete('/:id', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      res.status(503).json({error: 'Supabase is not configured.'});
      return;
    }
    const user = await requireAuth(req, res);
    if (!user) return;

    const notifId = String(req.params.id ?? '').trim();
    if (!UUID_REGEX.test(notifId)) {
      res.status(400).json({error: 'Invalid notification ID.'});
      return;
    }

    const {error} = await admin
      .from('notifications')
      .delete()
      .eq('id', notifId)
      .eq('user_id', user.id);

    if (error) {
      res.status(500).json({error: 'Failed to delete notification.'});
      return;
    }

    broadcastLiveEvent('notifications', {userId: user.id});
    res.json({ok: true});
  });

  return router;
}
