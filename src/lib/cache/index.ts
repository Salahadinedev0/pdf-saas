import { CacheDriver } from "./adapter.js";
import { LocalCacheDriver } from "./local.js";
import { RedisCacheDriver } from "./redis.js";
import { envConfig } from "../config.js";

function createCacheDriver(): CacheDriver {
  if (envConfig.CACHE_DRIVER === "redis") {
    console.log("🚀 Initializing Upstash Redis Cache Driver...");
    return new RedisCacheDriver({
      url: envConfig.UPSTASH_REDIS_REST_URL || "",
      token: envConfig.UPSTASH_REDIS_REST_TOKEN || "",
    });
  }

  console.log("📦 Initializing LOCAL Memory Cache Driver...");
  return new LocalCacheDriver();
}

export const cache = createCacheDriver();
export type { CacheDriver };
export { LocalCacheDriver, RedisCacheDriver };
