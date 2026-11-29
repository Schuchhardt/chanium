import "server-only";
import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "./env";
import { supabaseAdmin } from "./supabase";

type Limiter = (key: string) => Promise<{ success: boolean }>;

const memory = new Map<string, number[]>();

/** Last resort: sliding window per serverless instance, so it resets whenever Netlify spins up a new one. */
function memoryLimiter(limit: number, windowMs: number): Limiter {
  return async (key) => {
    const now = Date.now();
    const hits = (memory.get(key) ?? []).filter((t) => now - t < windowMs);
    hits.push(now);
    memory.set(key, hits);
    return { success: hits.length <= limit };
  };
}

let warned = false;

/**
 * Shared across instances through the chanium_rate_hit() function in Supabase
 * (supabase/migrations/20261129000000_chanium_rate_limits.sql). Until that migration is applied,
 * or if Supabase errors, it falls back to the per-instance limiter instead of blocking visitors.
 */
function supabaseLimiter(limit: number, windowSeconds: number): Limiter | null {
  const db = supabaseAdmin();
  if (!db) return null;
  const fallback = memoryLimiter(limit, windowSeconds * 1000);
  return async (key) => {
    const { data, error } = await db.rpc("chanium_rate_hit", {
      p_key: key,
      p_window_seconds: windowSeconds,
      p_limit: limit,
    });
    if (error) {
      if (!warned) console.error(`[rate-limit] Supabase limiter failed, using in-memory: ${error.message}`);
      warned = true;
      return fallback(key);
    }
    return { success: data === true };
  };
}

const limiters = new Map<string, Limiter>();

export function rateLimiter(name: string, limit: number, windowSeconds: number): Limiter {
  const existing = limiters.get(name);
  if (existing) return existing;
  let base: Limiter;
  if (env.upstashUrl && env.upstashToken) {
    const rl = new Ratelimit({
      redis: new Redis({ url: env.upstashUrl, token: env.upstashToken }),
      limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
      prefix: "chanium:rl",
    });
    base = (key) => rl.limit(key);
  } else {
    base = supabaseLimiter(limit, windowSeconds) ?? memoryLimiter(limit, windowSeconds * 1000);
  }
  // Keys are hashed so no raw IP is ever stored.
  const limiter: Limiter = (key) => base(`${name}:${createHash("sha256").update(key).digest("hex").slice(0, 32)}`);
  limiters.set(name, limiter);
  return limiter;
}

export function clientIp(req: Request) {
  return (
    req.headers.get("x-nf-client-connection-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}
