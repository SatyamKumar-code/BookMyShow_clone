import Redis from 'ioredis';
import { env } from './env.js';

/**
 * Create an ioredis client configured for both local Redis (redis://)
 * and managed TLS Redis providers like Upstash or Render Key Value (rediss://).
 */
function createRedisClient(label) {
  const isTls = Boolean(
    (env.redisUrl && env.redisUrl.startsWith('rediss://')) ||
      String(process.env.REDIS_TLS || '').toLowerCase() === 'true'
  );

  const client = new Redis(env.redisUrl, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: true,
    retryStrategy(times) {
      if (times > 10) {
        return null; // Stop retrying after 10 attempts in dev/offline environments
      }
      return Math.min(times * 250, 2000);
    },
    ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
  });

  client.on('connect', () => {
    console.log(`[Redis:${label}] Connected (${env.instanceId})`);
  });

  client.on('error', (err) => {
    console.error(`[Redis:${label}] Error:`, err.message);
  });

  return client;
}

export const redisClient = createRedisClient('cache');
export const redisPubClient = createRedisClient('pub');
export const redisSubClient = createRedisClient('sub');

/**
 * Connect cache, pub, and sub Redis clients.
 * Returns true if all clients connected cleanly, false otherwise.
 */
export async function connectRedis() {
  try {
    await Promise.all([
      redisClient.connect(),
      redisPubClient.connect(),
      redisSubClient.connect(),
    ]);
    return true;
  } catch (err) {
    console.warn('[Redis] Could not connect at startup:', err.message);
    return false;
  }
}

export function getRedisStatus() {
  return redisClient.status || 'disconnected';
}

export async function disconnectRedis() {
  await Promise.allSettled([
    redisClient.quit(),
    redisPubClient.quit(),
    redisSubClient.quit(),
  ]);
}
