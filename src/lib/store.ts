import "server-only";
import { Redis } from "@upstash/redis";

/**
 * Room storage.
 *
 * Each room is a Redis hash at `room:<id>`:
 *   - field `meta`      -> JSON RoomMeta
 *   - field `p:<pid>`   -> JSON Participant
 *
 * Every participant writes only their own field, so concurrent votes never
 * clobber each other. Resetting a round bumps `meta.round`; votes cast in an
 * older round are simply ignored, so reset doesn't need to touch every player.
 *
 * Uses Upstash Redis when credentials are present (Vercel Marketplace sets
 * KV_REST_API_* or UPSTASH_REDIS_REST_*), otherwise an in-memory store that
 * only works on a single server process (fine for `npm run dev`).
 */

export const ROOM_TTL_SECONDS = 60 * 60 * 24; // rooms expire a day after last activity

interface HashStore {
  hgetall(key: string): Promise<Record<string, string> | null>;
  hget(key: string, field: string): Promise<string | null>;
  hset(key: string, field: string, value: string): Promise<void>;
  hdel(key: string, field: string): Promise<void>;
  expire(key: string, seconds: number): Promise<void>;
}

class RedisStore implements HashStore {
  constructor(private redis: Redis) {}
  async hgetall(key: string) {
    // With automaticDeserialization off, Upstash returns HGETALL's raw reply:
    // a flat [field, value, field, value, ...] list rather than an object.
    const reply = (await this.redis.hgetall(key)) as unknown;
    if (!reply) return null;
    if (!Array.isArray(reply)) return reply as Record<string, string>;
    if (reply.length === 0) return null;
    const out: Record<string, string> = {};
    for (let i = 0; i < reply.length; i += 2) out[String(reply[i])] = String(reply[i + 1]);
    return out;
  }
  async hget(key: string, field: string) {
    return (await this.redis.hget<string>(key, field)) ?? null;
  }
  async hset(key: string, field: string, value: string) {
    await this.redis.hset(key, { [field]: value });
  }
  async hdel(key: string, field: string) {
    await this.redis.hdel(key, field);
  }
  async expire(key: string, seconds: number) {
    await this.redis.expire(key, seconds);
  }
}

class MemoryStore implements HashStore {
  private data = new Map<string, { fields: Map<string, string>; expiresAt: number }>();
  private live(key: string) {
    const entry = this.data.get(key);
    if (entry && entry.expiresAt < Date.now()) {
      this.data.delete(key);
      return undefined;
    }
    return entry;
  }
  async hgetall(key: string) {
    const entry = this.live(key);
    return entry ? Object.fromEntries(entry.fields) : null;
  }
  async hget(key: string, field: string) {
    return this.live(key)?.fields.get(field) ?? null;
  }
  async hset(key: string, field: string, value: string) {
    let entry = this.live(key);
    if (!entry) {
      entry = { fields: new Map(), expiresAt: Date.now() + ROOM_TTL_SECONDS * 1000 };
      this.data.set(key, entry);
    }
    entry.fields.set(field, value);
  }
  async hdel(key: string, field: string) {
    this.live(key)?.fields.delete(field);
  }
  async expire(key: string, seconds: number) {
    const entry = this.live(key);
    if (entry) entry.expiresAt = Date.now() + seconds * 1000;
  }
}

function createStore(): HashStore {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (url && token) {
    return new RedisStore(new Redis({ url, token, automaticDeserialization: false }));
  }
  if (process.env.VERCEL) {
    console.warn(
      "[planning-poker] No Redis credentials found. Falling back to in-memory storage, " +
        "which will NOT work reliably on Vercel. Add Upstash Redis from the Vercel Marketplace.",
    );
  }
  return new MemoryStore();
}

const globalForStore = globalThis as unknown as { __pokerStore?: HashStore };
export const store: HashStore = (globalForStore.__pokerStore ??= createStore());

// Every key is namespaced, so this database can be shared with other apps
export const roomKey = (id: string) => `planning-poker:room:${id}`;
