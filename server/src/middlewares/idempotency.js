import { redisClient, getRedisStatus } from '../config/redis.js';
import { AppError } from './errorHandler.js';

const KEY_PATTERN = /^[a-zA-Z0-9:_-]{4,128}$/;
const DEFAULT_TTL_SECONDS = 300;
const PROCESSING_TTL_SECONDS = 60;

const sharedMemoryStore = new Map();

function pruneExpiredMemoryEntries(store, now = Date.now()) {
  if (store.size < 200) return;
  for (const [k, v] of store.entries()) {
    if (v.expiresAt && v.expiresAt <= now) {
      store.delete(k);
    }
  }
}

export function resetMemoryIdempotencyStore(store = sharedMemoryStore) {
  store.clear();
}

export function normalizeIdempotencyKey(rawKey) {
  const value = String(rawKey || '').trim();
  if (!value) return '';
  if (!KEY_PATTERN.test(value)) {
    throw new AppError(
      'Invalid X-Idempotency-Key header. Use 4-128 alphanumeric, hyphen, underscore, or colon characters.',
      400
    );
  }
  return value;
}

/**
 * Redis-backed (with automatic in-memory fallback) Idempotency-Key guard.
 * Replays prior <500 JSON responses for duplicate retries and rejects concurrent in-flight calls with 409.
 */
export function createIdempotencyMiddleware({
  scope = 'default',
  ttlSeconds = DEFAULT_TTL_SECONDS,
  memoryStore = sharedMemoryStore,
  useRedis = true,
} = {}) {
  return async (req, res, next) => {
    let normalizedKey = '';
    try {
      normalizedKey = normalizeIdempotencyKey(req.headers['x-idempotency-key']);
    } catch (err) {
      return next(err);
    }

    if (!normalizedKey) {
      return next();
    }

    const actor = req.user?.id || req.ip || 'anonymous';
    const namespacedKey = `idem:${scope}:${actor}:${normalizedKey}`;
    const redisActive = useRedis && getRedisStatus() === 'ready';

    async function readEntry() {
      if (redisActive) {
        const raw = await redisClient.get(namespacedKey);
        return raw ? JSON.parse(raw) : null;
      }
      const now = Date.now();
      pruneExpiredMemoryEntries(memoryStore, now);
      const entry = memoryStore.get(namespacedKey);
      if (!entry) return null;
      if (entry.expiresAt && entry.expiresAt <= now) {
        memoryStore.delete(namespacedKey);
        return null;
      }
      return entry;
    }

    async function acquireProcessing() {
      const processingPayload = {
        state: 'processing',
        createdAt: Date.now(),
        expiresAt: Date.now() + PROCESSING_TTL_SECONDS * 1000,
      };
      if (redisActive) {
        const result = await redisClient.set(
          namespacedKey,
          JSON.stringify(processingPayload),
          'EX',
          PROCESSING_TTL_SECONDS,
          'NX'
        );
        return result === 'OK';
      }
      const existing = await readEntry();
      if (existing) return false;
      memoryStore.set(namespacedKey, processingPayload);
      return true;
    }

    async function writeCompleted(statusCode, body) {
      const completedPayload = {
        state: 'completed',
        statusCode,
        body,
        expiresAt: Date.now() + ttlSeconds * 1000,
      };
      if (redisActive) {
        await redisClient.set(
          namespacedKey,
          JSON.stringify(completedPayload),
          'EX',
          ttlSeconds
        );
      } else {
        memoryStore.set(namespacedKey, completedPayload);
      }
    }

    async function releaseKey() {
      if (redisActive) {
        await redisClient.del(namespacedKey).catch(() => {});
      } else {
        memoryStore.delete(namespacedKey);
      }
    }

    try {
      const acquired = await acquireProcessing();
      if (!acquired) {
        const existing = await readEntry();
        if (existing?.state === 'completed') {
          res.setHeader('X-Idempotency-Replay', 'true');
          return res.status(existing.statusCode).json(existing.body);
        }
        return next(
          new AppError(
            'A matching checkout request is already in progress. Please wait a moment.',
            409
          )
        );
      }

      const originalJson = res.json.bind(res);
      let finalized = false;

      res.json = (body) => {
        finalized = true;
        const statusCode = res.statusCode || 200;
        if (statusCode >= 400) {
          releaseKey();
        } else {
          Promise.resolve(writeCompleted(statusCode, body)).catch((err) => {
            console.warn('[Idempotency] Failed caching response:', err.message);
          });
        }
        return originalJson(body);
      };

      res.on('close', () => {
        if (!finalized && !res.writableEnded) {
          releaseKey();
        }
      });

      return next();
    } catch (err) {
      await releaseKey();
      console.warn('[Idempotency] Skipped due to store error:', err.message);
      return next();
    }
  };
}
