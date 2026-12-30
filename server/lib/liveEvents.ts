import {Router, type Request, type Response} from 'express';

export type LiveEventTopic =
  | 'profile'
  | 'presence'
  | 'posts'
  | 'communities'
  | 'community_message'
  | 'community_message_edited'
  | 'community_message_deleted'
  | 'courses'
  | 'opportunities'
  | 'supporters'
  | 'notifications'
  | 'passport_requests'
  | 'billing'
  | 'site_live'
  | 'session_replaced'
  | 'vent_message'
  | 'vent_message_edited'
  | 'vent_message_deleted'
  | 'official_update'
  | 'support_updated';

export interface LiveEventPayload {
  topic: LiveEventTopic;
  timestamp: number;
  communityId?: string;
  messageId?: string;
  deletedBy?: string;
  userId?: string;
  senderId?: string;
  recipientId?: string;
  sessionId?: string;
  section?: string;
  postId?: string;
  ticketId?: string;
  message?: Record<string, unknown>;
}

const clients = new Set<Response>();
const MAX_SSE_CLIENTS = 2000;

function writeSseFrame(res: Response, eventName: string, data: unknown): void {
  if (res.writableEnded || res.destroyed) {
    clients.delete(res);
    return;
  }
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    clients.delete(res);
  }
}

export function broadcastLiveEvent(
  topic: LiveEventTopic,
  meta?: Omit<LiveEventPayload, 'topic' | 'timestamp'>
): void {
  if (clients.size === 0) return;
  const payload: LiveEventPayload = {
    topic,
    timestamp: Date.now(),
    ...(meta ?? {}),
  };
  for (const res of clients) {
    writeSseFrame(res, 'update', payload);
  }
}

export function getLiveClientCount(): number {
  return clients.size;
}

export function createLiveEventsRouter(): Router {
  const router = Router();

  router.get('/', (req: Request, res: Response) => {
    if (clients.size >= MAX_SSE_CLIENTS) {
      res.status(503).json({error: 'Live stream capacity reached. Retry shortly.'});
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    clients.add(res);
    writeSseFrame(res, 'connected', {timestamp: Date.now()});

    const keepalive = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        clearInterval(keepalive);
        clients.delete(res);
        return;
      }
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepalive);
        clients.delete(res);
      }
    }, 25_000);

    const cleanup = () => {
      clearInterval(keepalive);
      clients.delete(res);
    };

    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  });

  return router;
}
