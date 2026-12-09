import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getUserById,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPasswordWithOtp,
  updatePreferredCity,
} from './auth.service.js';

export async function register(req, res, next) {
  try {
    const { name, email, password, preferredCity, adminCode, referralCode } = req.body;
    const { user, token } = await registerUser({
      name,
      email,
      password,
      preferredCity,
      adminCode,
      referralCode,
    });

    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    res.status(201).json({ success: true, user });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const { user, token } = await loginUser({ email, password });

    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    res.status(200).json({ success: true, user });
  } catch (err) {
    next(err);
  }
}

export function logout(_req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    ...getAuthCookieOptions(),
    maxAge: undefined,
  });
  res.status(200).json({ success: true, message: 'Signed out successfully' });
}

export async function me(req, res, next) {
  try {
    const user = await getUserById(req.user.id);
    res.status(200).json({ success: true, user });
  } catch (err) {
    next(err);
  }
}

export async function updateCity(req, res, next) {
  try {
    const user = await updatePreferredCity(req.user.id, req.body.city);
    res.status(200).json({ success: true, user });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const result = await requestPasswordReset({ email: req.body?.email });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const result = await resetPasswordWithOtp({
      email: req.body?.email,
      otp: req.body?.otp,
      newPassword: req.body?.newPassword,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}
