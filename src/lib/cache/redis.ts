import { CacheDriver } from "./adapter.js";
import Redis from "ioredis";

// Single shared connection across the application (pooling)
let sharedRedisInstance: Redis | null = null;

export class RedisCacheDriver implements CacheDriver {
  public client: Redis;

  constructor(config: { url: string; token: string }) {
    if (!sharedRedisInstance) {
      const connectionUrl = process.env.REDIS_URL || config.url;
      // Gracefully handle HTTP REST URL (Upstash REST) fallback to default or TCP address
      let urlToUse = connectionUrl;
      if (connectionUrl && connectionUrl.startsWith("http")) {
        urlToUse = process.env.REDIS_URL || "redis://127.0.0.1:6379";
      }
      
      sharedRedisInstance = new Redis(urlToUse || "redis://127.0.0.1:6379", {
        maxRetriesPerRequest: 3,
        enableReadyCheck: false,
        reconnectOnError: (err) => {
          const targetError = "READONLY";
          if (err.message.slice(0, targetError.length) === targetError) {
            return true;
          }
          return false;
        }
      });

      sharedRedisInstance.on("error", (err) => {
        console.error("⚠️ Redis Connection Error:", err);
      });
    }
    this.client = sharedRedisInstance;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await this.client.get(key);
      if (!data) return null;
      try {
        return JSON.parse(data) as T;
      } catch {
        return data as any;
      }
    } catch (e) {
      console.error(`⚠️ Redis error fetching key [${key}]:`, e);
      return null;
    }
  }

  async set(key: string, value: any, ttlSeconds?: number): Promise<void> {
    try {
      const serialized = typeof value === "object" ? JSON.stringify(value) : String(value);
      if (ttlSeconds) {
        await this.client.set(key, serialized, "EX", ttlSeconds);
      } else {
        await this.client.set(key, serialized);
      }
    } catch (e) {
      console.error(`⚠️ Redis error setting key [${key}]:`, e);
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (e) {
      console.error(`⚠️ Redis error deleting key [${key}]:`, e);
    }
  }
}
