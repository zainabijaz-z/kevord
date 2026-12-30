import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {broadcastLiveEvent} from './liveEvents.ts';
import {getSupabaseAdmin} from './supabaseAdmin.ts';

export interface StoredScheduledPost {
  id: string;
  authorId: string;
  tag: 'News' | 'Tip' | 'Question' | 'Achievement' | 'Guide';
  body: string;
  media?: {
    type: 'image' | 'video';
    url: string;
    name?: string;
  };
  scheduledFor: string; // ISO UTC string
  createdAt: string;
}

const STORE_PATH = path.join(os.tmpdir(), 'kevord-scheduled-posts.json');

let cache: StoredScheduledPost[] | null = null;
let publisherStarted = false;
let publishInFlight = false;

function readStore(): StoredScheduledPost[] {
  if (cache) return cache;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        cache = parsed.filter(
          (item): item is StoredScheduledPost =>
            Boolean(item && typeof item.id === 'string' && typeof item.scheduledFor === 'string')
        );
        return cache;
      }
    }
  } catch {
    // ignore read errors and start fresh
  }
  cache = [];
  return cache;
}

function writeStore(items: StoredScheduledPost[]): void {
  cache = items;
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(items), 'utf8');
  } catch {
    // ignore disk errors; in-memory cache remains authoritative for this process
  }
}

export function addScheduledPost(
  input: Omit<StoredScheduledPost, 'id' | 'createdAt'>
): StoredScheduledPost {
  const items = readStore();
  const entry: StoredScheduledPost = {
    id: crypto.randomUUID(),
    authorId: input.authorId,
    tag: input.tag,
    body: input.body,
    media: input.media,
    scheduledFor: input.scheduledFor,
    createdAt: new Date().toISOString(),
  };
  writeStore([...items, entry]);
  return entry;
}

export function listScheduledPostsForUser(
  userId: string
): StoredScheduledPost[] {
  const items = readStore();
  return items
    .filter((item) => item.authorId === userId)
    .sort((a, b) => Date.parse(a.scheduledFor) - Date.parse(b.scheduledFor));
}

export function getScheduledPostById(id: string): StoredScheduledPost | null {
  return readStore().find((item) => item.id === id) ?? null;
}

export function removeScheduledPost(id: string): boolean {
  const items = readStore();
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) return false;
  writeStore(next);
  return true;
}

export async function publishDueScheduledPosts(): Promise<number> {
  if (publishInFlight) return 0;
  const admin = getSupabaseAdmin();
  if (!admin) return 0;

  const items = readStore();
  if (items.length === 0) return 0;

  const nowMs = Date.now();
  const due = items.filter((item) => {
    const ts = Date.parse(item.scheduledFor);
    return Number.isFinite(ts) && ts <= nowMs;
  });
  if (due.length === 0) return 0;

  publishInFlight = true;
  let publishedCount = 0;
  const publishedIds = new Set<string>();

  try {
    for (const item of due) {
      const {error} = await admin.from('posts').insert({
        author_id: item.authorId,
        tag: item.tag,
        body: item.body,
        media_type: item.media?.type ?? null,
        media_url: item.media?.url ?? null,
        media_name: item.media?.name ? String(item.media.name).slice(0, 180) : null,
      });
      if (!error) {
        publishedIds.add(item.id);
        publishedCount += 1;
      }
    }

    if (publishedIds.size > 0) {
      const remaining = readStore().filter((item) => !publishedIds.has(item.id));
      writeStore(remaining);
      broadcastLiveEvent('posts');
    }
  } finally {
    publishInFlight = false;
  }

  return publishedCount;
}

export function ensureScheduledPostPublisher(): void {
  if (publisherStarted) return;
  publisherStarted = true;
  const timer = setInterval(() => {
    void publishDueScheduledPosts().catch(() => {});
  }, 15_000);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}
