import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { AUTH_COOKIE_NAME } from './auth.service.js';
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

    const user = await User.findById(decoded.sub);
    if (!user) {
      return next(new AppError('User no longer exists.', 401));
    }

    req.user = user.toSafeObject();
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
