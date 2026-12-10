import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { invalidateUserAuthCache } from '../../config/cache.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/errorHandler.js';
import {
  sendLogin2faOtpEmail,
  sendLoginAlertEmail,
  sendPasswordResetOtpEmail,
} from '../../services/email.service.js';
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
      ver: Number(user.tokenVersion) || 0,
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

export async function registerUser({
  name,
  email,
  password,
  preferredCity,
  adminCode,
  referralCode,
  role: requestedRole,
}) {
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

  let referredByUserId = null;
  if (role === 'user' && referralCode && String(referralCode).trim()) {
    const referrer = await User.findOne({
      referralCode: String(referralCode).trim().toUpperCase(),
      role: 'user',
      isActive: { $ne: false },
    }).select('_id');
    if (!referrer) {
      throw new AppError('Invalid referral code. Leave blank or enter a valid friend code.', 400);
    }
    referredByUserId = referrer._id;
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: password,
    role,
    preferredCity: preferredCity?.trim() || 'Mumbai',
    referredBy: referredByUserId,
  });

  const token = signAuthToken(user);
  return { user: user.toSafeObject(), token };
}

export async function loginUser({ email, password, ipAddress = '', userAgent = '' }) {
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

  if (user.twoFactorEnabled) {
    const otpCode = String(crypto.randomInt(100000, 1000000));
    user.loginOtpHash = hashResetOtp(otpCode);
    user.loginOtpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    sendLogin2faOtpEmail({
      toEmail: user.email,
      userName: user.name,
      otpCode,
    }).catch(() => {});

    const isDevDryRun = !env.isProd && !env.smtpHost;
    return {
      requiresTwoFactor: true,
      email: user.email,
      message: '2FA enabled: enter the 6-digit verification code sent to your email.',
      ...(isDevDryRun ? { devOtpPreview: otpCode } : {}),
    };
  }

  sendLoginAlertEmail({
    toEmail: user.email,
    userName: user.name,
    ipAddress,
    userAgent,
  }).catch(() => {});

  const token = signAuthToken(user);
  return { requiresTwoFactor: false, user: user.toSafeObject(), token };
}

export async function getUserById(userId) {
  const user = await User.findById(userId).populate(
    'assignedVenueId',
    'name city screenName address'
  );
  if (!user) {
    throw new AppError('User account not found', 404);
  }
  await invalidateUserAuthCache(userId);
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
  await invalidateUserAuthCache(userId);
  return user.toSafeObject();
}

export function hashResetOtp(otp) {
  return crypto.createHash('sha256').update(String(otp || '').trim()).digest('hex');
}

export function verifyResetOtpMatch({
  expectedHash,
  expiresAt,
  candidateOtp,
  now = new Date(),
}) {
  if (!expectedHash || !expiresAt || !candidateOtp) return false;
  if (new Date(expiresAt).getTime() <= new Date(now).getTime()) return false;
  const candidateHash = hashResetOtp(candidateOtp);
  const a = Buffer.from(expectedHash, 'utf8');
  const b = Buffer.from(candidateHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function requestPasswordReset({ email }) {
  if (!email || !email.trim()) {
    throw new AppError('Email address is required', 400);
  }
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  const genericMessage =
    'If an account exists for this email, a 6-digit OTP has been sent (valid for 10 minutes).';

  if (!user || user.isActive === false) {
    return { message: genericMessage };
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  user.resetOtpHash = hashResetOtp(otpCode);
  user.resetOtpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await user.save();

  await sendPasswordResetOtpEmail({
    toEmail: user.email,
    userName: user.name,
    otpCode,
  });

  const isDevDryRun = !env.isProd && !env.smtpHost;
  return {
    message: genericMessage,
    ...(isDevDryRun ? { devOtpPreview: otpCode } : {}),
  };
}

export async function resetPasswordWithOtp({ email, otp, newPassword }) {
  if (!email || !otp || !newPassword) {
    throw new AppError('Email, OTP, and new password are required', 400);
  }
  if (String(newPassword).length < 6) {
    throw new AppError('New password must be at least 6 characters long', 400);
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
    '+resetOtpHash +resetOtpExpiresAt'
  );
  if (!user) {
    throw new AppError('Invalid or expired OTP', 400);
  }

  const valid = verifyResetOtpMatch({
    expectedHash: user.resetOtpHash,
    expiresAt: user.resetOtpExpiresAt,
    candidateOtp: otp,
  });
  if (!valid) {
    throw new AppError('Invalid or expired OTP. Please request a new code.', 400);
  }

  user.passwordHash = newPassword;
  user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
  user.resetOtpHash = '';
  user.resetOtpExpiresAt = null;
  await user.save();
  await invalidateUserAuthCache(user._id.toString());

  return { message: 'Password updated cleanly! Please sign in with your new password.' };
}

export async function changeUserPassword({ userId, currentPassword, newPassword }) {
  if (!currentPassword || !newPassword) {
    throw new AppError('Current and new passwords are required', 400);
  }
  if (String(newPassword).length < 6) {
    throw new AppError('New password must be at least 6 characters long', 400);
  }

  const user = await User.findById(userId)
    .select('+passwordHash')
    .populate('assignedVenueId', 'name city screenName address');
  if (!user) {
    throw new AppError('User account not found', 404);
  }

  const matches = await user.comparePassword(currentPassword);
  if (!matches) {
    throw new AppError('Current password is incorrect', 401);
  }

  user.passwordHash = newPassword;
  user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
  await user.save();
  await invalidateUserAuthCache(userId);

  const token = signAuthToken(user);
  return {
    user: user.toSafeObject(),
    token,
    message: 'Password updated cleanly! Older sessions on other devices have been signed out.',
  };
}

export async function logoutAllUserSessions(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
  await invalidateUserAuthCache(userId);
  return { message: 'Signed out from all active devices and browsers cleanly.' };
}

export async function verifyLoginTwoFactor({ email, otp, ipAddress = '', userAgent = '' }) {
  if (!email || !otp) {
    throw new AppError('Email and 6-digit verification code are required', 400);
  }

  const user = await User.findOne({ email: String(email).trim().toLowerCase() })
    .select('+loginOtpHash +loginOtpExpiresAt')
    .populate('assignedVenueId', 'name city screenName address');

  if (!user || user.isActive === false) {
    throw new AppError('Invalid or expired 2FA verification code', 401);
  }

  const valid = verifyResetOtpMatch({
    expectedHash: user.loginOtpHash,
    expiresAt: user.loginOtpExpiresAt,
    candidateOtp: otp,
  });
  if (!valid) {
    throw new AppError('Invalid or expired 2FA verification code', 401);
  }

  user.loginOtpHash = '';
  user.loginOtpExpiresAt = null;
  await user.save();

  sendLoginAlertEmail({
    toEmail: user.email,
    userName: user.name,
    ipAddress,
    userAgent,
  }).catch(() => {});

  const token = signAuthToken(user);
  return { user: user.toSafeObject(), token };
}

export async function toggleUserTwoFactor({ userId, enabled }) {
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { twoFactorEnabled: Boolean(enabled) } },
    { new: true }
  ).populate('assignedVenueId', 'name city screenName address');

  if (!user) {
    throw new AppError('User account not found', 404);
  }

  await invalidateUserAuthCache(userId);
  return {
    user: user.toSafeObject(),
    message: Boolean(enabled)
      ? 'Email 2-Factor Authentication enabled for future logins.'
      : 'Email 2-Factor Authentication disabled.',
  };
}
