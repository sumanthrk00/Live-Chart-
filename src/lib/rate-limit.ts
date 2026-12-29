const buckets = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests = 40,
  windowMs = 60_000
): { allowed: boolean; remaining: number; resetMs: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const history = (buckets.get(key) ?? []).filter((t) => t > cutoff);

  if (history.length >= maxRequests) {
    const oldest = history[0] ?? now;
    buckets.set(key, history);
    return {
      allowed: false,
      remaining: 0,
      resetMs: Math.max(0, oldest + windowMs - now),
    };
  }

  history.push(now);
  buckets.set(key, history);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - history.length),
    resetMs: windowMs,
  };
}
