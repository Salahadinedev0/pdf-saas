import { cache } from "./cache/index";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSecs?: number;
}

/**
 * Sliding Window Rate Limiter for File Uploads (5 per hour)
 */
export async function checkUploadRateLimit(ip: string): Promise<RateLimitResult> {
  const key = `rate_limit:upload:${ip}`;
  const LIMIT = Number(process.env.LIMIT_UPLOAD_HOUR || 5);
  const WINDOW_MS = 60 * 60 * 1000; // 1 hour

  try {
    const now = Date.now();
    // Retrieve collection of historical timestamps of successful uploads within the sliding window
    const timestamps = (await cache.get<number[]>(key)) || [];

    // Filter out timestamps older than our current window boundary
    const validTimestamps = timestamps.filter((t) => now - t < WINDOW_MS);

    if (validTimestamps.length >= LIMIT) {
      // Calculate how long until the oldest timestamp is purged from the window
      const oldestTimestamp = validTimestamps[0];
      const msToWait = oldestTimestamp + WINDOW_MS - now;
      const retryAfterSecs = Math.max(1, Math.ceil(msToWait / 1000));

      return {
        allowed: false,
        limit: LIMIT,
        remaining: 0,
        retryAfterSecs
      };
    }

    // Append the newly accepted attempt
    validTimestamps.push(now);
    // Write back with 1-hour expiration
    await cache.set(key, validTimestamps, 3600);

    return {
      allowed: true,
      limit: LIMIT,
      remaining: LIMIT - validTimestamps.length
    };
  } catch (err) {
    console.error(`⚠️ Error checking upload rate limit for IP [${ip}]:`, err);
    // Fail-open in case of critical error to preserve service availability for legitimate users
    return {
      allowed: true,
      limit: LIMIT,
      remaining: 1
    };
  }
}

/**
 * Fixed Window Rate Limiter for Conversions (30 per 24 hours)
 */
export async function checkConversionRateLimit(ip: string): Promise<RateLimitResult> {
  const key = `rate_limit:conversion:${ip}`;
  const LIMIT = Number(process.env.LIMIT_CONVERSION_DAY || 30);
  const WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

  try {
    const now = Date.now();
    let state = await cache.get<{ count: number; expiresAt: number }>(key);

    if (!state || now > state.expiresAt) {
      // Instantiate or reset the fixed window state
      state = {
        count: 1,
        expiresAt: now + WINDOW_MS
      };
      await cache.set(key, state, 24 * 3600);

      return {
        allowed: true,
        limit: LIMIT,
        remaining: LIMIT - 1
      };
    }

    if (state.count >= LIMIT) {
      const msToWait = state.expiresAt - now;
      const retryAfterSecs = Math.max(1, Math.ceil(msToWait / 1000));

      return {
        allowed: false,
        limit: LIMIT,
        remaining: 0,
        retryAfterSecs
      };
    }

    state.count += 1;
    const remainingTTL = Math.max(1, Math.ceil((state.expiresAt - now) / 1000));
    await cache.set(key, state, remainingTTL);

    return {
      allowed: true,
      limit: LIMIT,
      remaining: LIMIT - state.count
    };
  } catch (err) {
    console.error(`⚠️ Error checking conversion rate limit for IP [${ip}]:`, err);
    return {
      allowed: true,
      limit: LIMIT,
      remaining: 1
    };
  }
}

/**
 * Checks an IP against public geo DBs to identify suspect VPN/Hosting network providers.
 */
export async function checkAsnSuspicious(ip: string): Promise<{ isSuspicious: boolean; asn?: string; org?: string }> {
  if (!ip || ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1" || ip.startsWith("192.168.") || ip.startsWith("10.")) {
    return { isSuspicious: false };
  }

  const cacheKey = `security:asn:${ip}`;
  try {
    const cached = await cache.get<{ isSuspicious: boolean; asn?: string; org?: string }>(cacheKey);
    if (cached) return cached;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1800);

    const response = await fetch(`http://ip-api.com/json/${ip}?fields=status,as,org,hosting`, {
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json() as any;
      if (data && data.status === "success") {
        const orgInfo = (data.org || data.as || "").toLowerCase();
        const badKeywords = [
          "nordvpn", "expressvpn", "surfshark", "proton", "mullvad", "tor",
          "hosting", "datacenter", "digitalocean", "amazon", "aws", "google", "cloud",
          "ovh", "hetzner", "linode", "vultr", "leaseweb", "contabo"
        ];
        
        let isSuspicious = !!data.hosting;
        if (!isSuspicious) {
          isSuspicious = badKeywords.some((kw) => orgInfo.includes(kw));
        }

        const result = {
          isSuspicious,
          asn: data.as || undefined,
          org: data.org || undefined
        };

        await cache.set(cacheKey, result, 3600);
        return result;
      }
    }
  } catch (err) {
    console.error(`⚠️ Could not check IP ASN details for IP ${ip}:`, err);
  }

  return { isSuspicious: false };
}

/**
 * Validates Cloudflare Turnstile anti-bot tokens.
 */
export async function verifyTurnstileToken(token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd && (token === "1x00000000000000000000AA" || token === "test-token" || process.env.NODE_ENV === "test")) {
    return true;
  }
  const secret = process.env.TURNSTILE_SECRET_KEY || (!isProd ? "1x0000000000000000000000000000000AA" : "");
  if (!secret) {
    return false;
  }
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token, remoteip: ip })
    });
    const data = await response.json() as any;
    return !!data.success;
  } catch {
    return false;
  }
}

