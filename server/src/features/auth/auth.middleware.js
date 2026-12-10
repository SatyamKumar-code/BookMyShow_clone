import jwt from 'jsonwebtoken';
import { getOrSetCache, userAuthCacheKey } from '../../config/cache.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { AUTH_COOKIE_NAME } from './auth.service.js';
import '../events/venue.model.js';
import { User } from './auth.model.js';

/**
 * Verify JWT from the HttpOnly cookie and attach req.user.
 */
export async function verifyJWT(req, _res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) {
      return next(new AppError('Authentication required. Please sign in.', 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtSecret);
    } catch {
      return next(new AppError('Session expired or invalid. Please sign in again.', 401));
    }

    const { data: cachedAuth } = await getOrSetCache({
      key: userAuthCacheKey(decoded.sub),
      ttlSeconds: 120,
      jitterSeconds: 30,
      loader: async () => {
        const userDoc = await User.findById(decoded.sub).populate(
          'assignedVenueId',
          'name city screenName address'
        );
        if (!userDoc) return null;
        return {
          safeUser:
            typeof userDoc.toSafeObject === 'function'
              ? userDoc.toSafeObject()
              : {
                  id: userDoc._id?.toString(),
                  role: userDoc.role,
                  isActive: userDoc.isActive,
                },
          isActive: userDoc.isActive,
          tokenVersion: userDoc.tokenVersion,
        };
      },
    });

    if (!cachedAuth) {
      return next(new AppError('User no longer exists.', 401));
    }
    if (cachedAuth.isActive === false) {
      return next(new AppError('Your account has been deactivated by an administrator.', 403));
    }
    if (
      decoded.ver !== undefined &&
      Number(decoded.ver) !== (Number(cachedAuth.tokenVersion) || 0)
    ) {
      return next(
        new AppError(
          'Session invalidated (signed out across devices or password changed). Please sign in again.',
          401
        )
      );
    }

    req.user = cachedAuth.safeUser;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Role-based access control guard. Must run after verifyJWT.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Forbidden: insufficient permissions.', 403));
    }
    return next();
  };
}

/**
 * Optional-auth check for public customer routes: allows guests and customers,
 * but blocks logged-in operational roles (e.g., admin, staff) from accessing them.
 */
export function blockRolesIfAuthenticated(...blockedRoles) {
  return async (req, _res, next) => {
    try {
      const token = req.cookies?.[AUTH_COOKIE_NAME];
      if (!token) {
        return next();
      }

      let decoded;
      try {
        decoded = jwt.verify(token, env.jwtSecret);
      } catch {
        return next();
      }

      const { data: cachedAuth } = await getOrSetCache({
        key: userAuthCacheKey(decoded.sub),
        ttlSeconds: 120,
        jitterSeconds: 30,
        loader: async () => {
          const userDoc = await User.findById(decoded.sub).populate(
            'assignedVenueId',
            'name city screenName address'
          );
          if (!userDoc) return null;
          return {
            safeUser:
              typeof userDoc.toSafeObject === 'function'
                ? userDoc.toSafeObject()
                : {
                    id: userDoc._id?.toString(),
                    role: userDoc.role,
                    isActive: userDoc.isActive,
                  },
            isActive: userDoc.isActive,
            tokenVersion: userDoc.tokenVersion,
          };
        },
      });
      const role = cachedAuth?.safeUser?.role;
      if (cachedAuth && cachedAuth.isActive !== false && blockedRoles.includes(role)) {
        return next(
          new AppError(
            `Access denied: ${role} accounts cannot access customer discovery endpoints.`,
            403
          )
        );
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}
