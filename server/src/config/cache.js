import crypto from 'node:crypto';
import { recordCacheEvent } from './metrics.js';
import { getRedisStatus, redisClient } from './redis.js';

/**
 * Compute a randomized TTL (`baseSeconds + random jitter`) to prevent synchronized
 * cache stampedes when many keys are populated at once.
 */
export function computeJitteredTtl(baseSeconds, maxJitterSeconds = null) {
  const safeBase = Math.max(5, Math.floor(Number(baseSeconds) || 60));
  const resolvedJitter =
    maxJitterSeconds === null || maxJitterSeconds === undefined
      ? Math.max(5, Math.round(safeBase * 0.2))
      : Math.max(0, Math.floor(Number(maxJitterSeconds) || 0));

  if (resolvedJitter === 0) return safeBase;
  return safeBase + crypto.randomInt(0, resolvedJitter + 1);
}

/**
 * Read from Redis cache when connected, or run loader() and populate Redis with jittered TTL.
 */
export async function getOrSetCache({
  key,
  ttlSeconds = 120,
  jitterSeconds = null,
  loader,
}) {
  const redisReady = getRedisStatus() === 'ready';

  if (redisReady) {
    try {
      const cached = await redisClient.get(key);
      if (cached) {
        recordCacheEvent(true);
        return { data: JSON.parse(cached), cacheHit: true };
      }
      recordCacheEvent(false);
    } catch (err) {
      console.warn(`[Redis:cache] Read skipped for ${key}:`, err.message);
    }
  }

  const data = await loader();

  if (redisReady && data !== undefined) {
    try {
      const ttl = computeJitteredTtl(ttlSeconds, jitterSeconds);
      await redisClient.set(key, JSON.stringify(data), 'EX', ttl);
    } catch (err) {
      console.warn(`[Redis:cache] Write skipped for ${key}:`, err.message);
    }
  }

  return { data, cacheHit: false };
}

/**
 * Write-through update to keep Redis automatically synchronized after DB updates.
 */
export async function setCacheValue({ key, value, ttlSeconds = 120, jitterSeconds = null }) {
  if (getRedisStatus() !== 'ready') return false;
  try {
    const ttl = computeJitteredTtl(ttlSeconds, jitterSeconds);
    await redisClient.set(key, JSON.stringify(value), 'EX', ttl);
    return true;
  } catch (err) {
    console.warn(`[Redis:cache] Sync write skipped for ${key}:`, err.message);
    return false;
  }
}

/**
 * Delete one or more exact cache keys from Redis.
 */
export async function deleteCacheKeys(...keys) {
  const flat = keys.filter(Boolean);
  if (flat.length === 0 || getRedisStatus() !== 'ready') return 0;
  try {
    return await redisClient.del(...flat);
  } catch (err) {
    console.warn('[Redis:cache] Key delete skipped:', err.message);
    return 0;
  }
}

/**
 * Non-blocking SCAN + DEL invalidation by wildcard pattern (e.g., 'events:*').
 */
export async function deleteCacheByPattern(pattern) {
  if (!pattern || getRedisStatus() !== 'ready') return 0;
  let deleted = 0;
  try {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redisClient.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        deleted += await redisClient.del(...keys);
      }
    } while (cursor !== '0');
  } catch (err) {
    console.warn(`[Redis:cache] Pattern delete skipped (${pattern}):`, err.message);
  }
  return deleted;
}

export function userAuthCacheKey(userId) {
  return `auth:user:${String(userId)}`;
}

export function userBookingsCacheKey(userId) {
  return `bookings:my:${String(userId)}`;
}

export function userNotificationsCacheKey(userId) {
  return `notif:user:${String(userId)}`;
}

export function showSeatsCacheKey(showId) {
  return `show:seats:${String(showId)}`;
}

export function showResaleCacheKey(showId) {
  return `bookings:resale:${String(showId)}`;
}

export const SNACKS_CATALOG_CACHE_KEY = 'bookings:snacks:active';

export async function invalidateUserAuthCache(userId) {
  if (!userId) return;
  await Promise.all([
    deleteCacheKeys(userAuthCacheKey(userId)),
    deleteCacheByPattern(`events:rec:${String(userId)}:*`),
  ]);
}

export async function invalidateUserBookingsCache(userId) {
  if (!userId) return;
  await deleteCacheKeys(userBookingsCacheKey(userId));
}

export async function invalidateUserNotificationsCache(userId) {
  if (!userId) return;
  await deleteCacheKeys(userNotificationsCacheKey(userId));
}

export async function invalidateShowRelatedCaches({ showId, eventId = null } = {}) {
  const tasks = [];
  if (showId) {
    tasks.push(deleteCacheKeys(showSeatsCacheKey(showId), showResaleCacheKey(showId)));
  }
  if (eventId) {
    tasks.push(deleteCacheByPattern(`shows:event:${String(eventId)}:*`));
  } else {
    tasks.push(deleteCacheByPattern('shows:event:*'));
  }
  await Promise.all(tasks);
}
