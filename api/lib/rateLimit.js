// Lightweight per-UID sliding-window rate limiter (zero dependencies).
// Note: Works per serverless warm instance to block burst abuse immediately.
// For strict global limits across regions/cold starts, swap the backing Map
// for Upstash Redis / Vercel KV behind the same checkRateLimit() interface.

function createRateLimiter({ limit = 12, windowMs = 60 * 60 * 1000, maxKeys = 5000 } = {}) {
  const buckets = new Map();

  function prune(now) {
    if (buckets.size <= maxKeys) return;
    for (const [k, stamps] of buckets.entries()) {
      const fresh = stamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) buckets.delete(k);
      else buckets.set(k, fresh);
    }
  }

  return function checkRateLimit(key, now = Date.now()) {
    const safeKey = String(key || 'anon');
    const prev = buckets.get(safeKey) || [];
    const active = prev.filter((t) => now - t < windowMs);

    if (active.length >= limit) {
      const oldest = active[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      buckets.set(safeKey, active);
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    active.push(now);
    buckets.set(safeKey, active);
    prune(now);
    return { allowed: true, remaining: Math.max(0, limit - active.length), retryAfterSec: 0 };
  };
}

module.exports = { createRateLimiter };
