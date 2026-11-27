interface AttemptBucket {
  count: number;
  lockedUntil: number | null;
  windowStart: number;
}

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;

const buckets = new Map<string, AttemptBucket>();

export function checkLoginRateLimit(identifier: string): {
  allowed: boolean;
  retryAfterSeconds: number;
  remainingAttempts: number;
} {
  const key = identifier.toLowerCase().trim();
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket) {
    return { allowed: true, retryAfterSeconds: 0, remainingAttempts: MAX_ATTEMPTS };
  }

  if (bucket.lockedUntil && bucket.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((bucket.lockedUntil - now) / 1000),
      remainingAttempts: 0,
    };
  }

  if (now - bucket.windowStart > WINDOW_MS || (bucket.lockedUntil && bucket.lockedUntil <= now)) {
    buckets.delete(key);
    return { allowed: true, retryAfterSeconds: 0, remainingAttempts: MAX_ATTEMPTS };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remainingAttempts: Math.max(0, MAX_ATTEMPTS - bucket.count),
  };
}

export function recordFailedLoginAttempt(identifier: string): {
  locked: boolean;
  retryAfterSeconds: number;
} {
  const key = identifier.toLowerCase().trim();
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || now - existing.windowStart > WINDOW_MS) {
    buckets.set(key, { count: 1, lockedUntil: null, windowStart: now });
    return { locked: false, retryAfterSeconds: 0 };
  }

  const nextCount = existing.count + 1;
  if (nextCount >= MAX_ATTEMPTS) {
    const lockedUntil = now + LOCK_MS;
    buckets.set(key, { ...existing, count: nextCount, lockedUntil });
    return { locked: true, retryAfterSeconds: Math.ceil(LOCK_MS / 1000) };
  }

  buckets.set(key, { ...existing, count: nextCount });
  return { locked: false, retryAfterSeconds: 0 };
}

export function clearLoginRateLimit(identifier: string): void {
  buckets.delete(identifier.toLowerCase().trim());
}
