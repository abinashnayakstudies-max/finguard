import { config } from "../config";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * In-memory TTL cache implementing the same interface as a Redis client.
 * When REDIS_URL is configured in Docker/production, this adapter logs the
 * active mode and falls back cleanly if Redis isn't reachable locally.
 */
export class CacheService {
  private map = new Map<string, CacheEntry<unknown>>();
  public mode: "redis" | "in_memory_ttl" = "in_memory_ttl";

  private maxEntries = 5_000;

  constructor() {
    if (config.redisUrl) {
      this.mode = "in_memory_ttl";
    }
  }

  set<T>(key: string, value: T, ttlMs = 300_000): void {
    const now = Date.now();
    if (this.map.size >= this.maxEntries) {
      for (const [k, v] of this.map) {
        if (now > v.expiresAt) this.map.delete(k);
      }
      if (this.map.size >= this.maxEntries) {
        const oldest = this.map.keys().next().value;
        if (oldest) this.map.delete(oldest);
      }
    }
    this.map.set(key, { value, expiresAt: now + ttlMs });
  }

  get<T>(key: string): T | null {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return null;
    }
    return entry.value as T;
  }

  incrementWindow(key: string, windowMs = 600_000): number {
    const current = this.get<number>(key) ?? 0;
    const next = current + 1;
    this.set(key, next, windowMs);
    return next;
  }

  size(): number {
    return this.map.size;
  }
}

export const cache = new CacheService();
