import "server-only";
import { Redis } from "@upstash/redis";

/**
 * Key/value storage for rooms: a small hash-store interface backed by Upstash
 * Redis when credentials are present (Vercel Marketplace sets KV_REST_API_* or
 * UPSTASH_REDIS_REST_*), otherwise by an in-memory store that only works in a
 * single server process (fine for `npm run dev`, not for Vercel).
 *
 * The layout of a room's hash is described in room.ts.
 */

/** Rooms close for good this long after they're created, however active they are. */
export const ROOM_LIFETIME_SECONDS = 6 * 60 * 60;

interface HashStore {
  hgetall(key: string): Promise<Record<string, string> | null>;
  hget(key: string, field: string): Promise<string | null>;
  hset(key: string, field: string, value: string): Promise<void>;
  /** Sets the field only if it doesn't exist yet; returns whether it was set. */
  hsetnx(key: string, field: string, value: string): Promise<boolean>;
  hdel(key: string, ...fields: string[]): Promise<void>;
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
  async hsetnx(key: string, field: string, value: string) {
    return (await this.redis.hsetnx(key, field, value)) === 1;
  }
  async hdel(key: string, ...fields: string[]) {
    if (fields.length > 0) await this.redis.hdel(key, ...fields);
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
      entry = { fields: new Map(), expiresAt: Date.now() + ROOM_LIFETIME_SECONDS * 1000 };
      this.data.set(key, entry);
    }
    entry.fields.set(field, value);
  }
  async hsetnx(key: string, field: string, value: string) {
    if (this.live(key)?.fields.has(field)) return false;
    await this.hset(key, field, value);
    return true;
  }
  async hdel(key: string, ...fields: string[]) {
    const entry = this.live(key);
    for (const field of fields) entry?.fields.delete(field);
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

/** Every key is namespaced, so the database can be shared with other apps. */
export const roomKey = (id: string) => `planning-poker:room:${id}`;
