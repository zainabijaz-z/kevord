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
  | 'vent_message_deleted';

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
  message?: Record<string, unknown>;
}

export function subscribeToLiveEvents(handlers: {
  onEvent: (event: LiveEventPayload) => void;
  onReconnect?: () => void;
}): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let source: EventSource | null = null;
  let closed = false;
  let hasConnectedOnce = false;
  let reconnectTimer: number | null = null;
  let retryDelayMs = 1500;

  const connect = () => {
    if (closed) return;
    try {
      source = new EventSource('/api/events');
    } catch {
      scheduleReconnect();
      return;
    }

    source.addEventListener('connected', () => {
      retryDelayMs = 1500;
      if (hasConnectedOnce) {
        handlers.onReconnect?.();
      } else {
        hasConnectedOnce = true;
      }
    });

    source.addEventListener('update', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent<string>).data) as LiveEventPayload;
        if (parsed && typeof parsed.topic === 'string') {
          handlers.onEvent(parsed);
        }
      } catch {
        // Ignore malformed SSE frames
      }
    });

    source.onerror = () => {
      if (source) {
        source.close();
        source = null;
      }
      scheduleReconnect();
    };
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer !== null) return;
    const wait = retryDelayMs;
    retryDelayMs = Math.min(retryDelayMs * 1.5, 10_000);
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, wait);
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (source) {
      source.close();
      source = null;
    }
  };
}
