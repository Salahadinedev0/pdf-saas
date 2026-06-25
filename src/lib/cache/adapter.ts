export interface CacheDriver {
  /**
   * Retrieves a typed value from the cache. Returns null if not found or expired.
   */
  get<T>(key: string): Promise<T | null>;

  /**
   * Puts a value into the cache with optionally specified TTL in seconds.
   */
  set(key: string, value: any, ttlSeconds?: number): Promise<void>;

  /**
   * Deletes a key from the cache.
   */
  delete(key: string): Promise<void>;
}
