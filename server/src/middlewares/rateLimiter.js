import { redisClient, getRedisStatus } from '../config/redis.js';
import { AppError } from './errorHandler.js';

/**
 * Redis-backed fixed-window rate limiter middleware.
 * Fails open gracefully if Redis is unavailable so local degraded mode remains usable.
 */
export function createRateLimiter({
  keyPrefix = 'rl',
  windowSeconds = 60,
  maxRequests = 30,
  message = 'Too many requests. Please slow down and try again shortly.',
} = {}) {
  return async (req, res, next) => {
    try {
      if (getRedisStatus() !== 'ready') {
        return next();
      }

      const identifier = req.user?.id || req.ip || 'anonymous';
      const redisKey = `${keyPrefix}:${identifier}`;

      const count = await redisClient.incr(redisKey);
      if (count === 1) {
        await redisClient.expire(redisKey, windowSeconds);
      }

      const remaining = Math.max(0, maxRequests - count);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));

      if (count > maxRequests) {
        return next(new AppError(message, 429));
      }

      return next();
    } catch (err) {
      // Fail open on transient Redis issues rather than breaking core endpoints
      console.warn('[RateLimiter] Skipped due to Redis error:', err.message);
      return next();
    }
  };
}
