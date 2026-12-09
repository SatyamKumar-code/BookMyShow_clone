import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/errorHandler.js';
import '../events/venue.model.js';
import { User } from './auth.model.js';

export const AUTH_COOKIE_NAME = 'bms_token';

/**
 * Sign a JWT token carrying user id and role.
 */
export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

/**
 * Build HttpOnly cookie options safe for local dev and cross-site Render HTTPS.
 */
export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

export async function registerUser({ name, email, password, preferredCity, adminCode, role: requestedRole }) {
  if (requestedRole === 'staff') {
    throw new AppError('Staff accounts can only be created by an Administrator.', 403);
  }
  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required', 400);
  }
  if (password.length < 6) {
    throw new AppError('Password must be at least 6 characters long', 400);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  let role = 'user';
  if (adminCode) {
    if (!env.adminInviteCode || adminCode !== env.adminInviteCode) {
      throw new AppError('Invalid admin invite code', 403);
    }
    role = 'admin';
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: password,
    role,
    preferredCity: preferredCity?.trim() || 'Mumbai',
  });

  const token = signAuthToken(user);
  return { user: user.toSafeObject(), token };
}

export async function loginUser({ email, password }) {
  if (!email || !password) {
    throw new AppError('Email and password are required', 400);
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() })
    .select('+passwordHash')
    .populate('assignedVenueId', 'name city screenName address');
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const isValid = await user.comparePassword(password);
  if (!isValid) {
    throw new AppError('Invalid email or password', 401);
  }
  if (user.isActive === false) {
    throw new AppError('Your account has been deactivated by an administrator.', 403);
  }

  const token = signAuthToken(user);
  return { user: user.toSafeObject(), token };
}

export async function getUserById(userId) {
  const user = await User.findById(userId).populate(
    'assignedVenueId',
    'name city screenName address'
  );
  if (!user) {
    throw new AppError('User account not found', 404);
  }
  return user.toSafeObject();
}

export async function updatePreferredCity(userId, city) {
  if (!city || !city.trim()) {
    throw new AppError('City is required', 400);
  }
  const user = await User.findByIdAndUpdate(
    userId,
    { preferredCity: city.trim() },
    { new: true, runValidators: true }
  );
  if (!user) {
    throw new AppError('User account not found', 404);
  }
  return user.toSafeObject();
}
