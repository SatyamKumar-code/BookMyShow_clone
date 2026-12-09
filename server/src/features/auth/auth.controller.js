import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getUserById,
  loginUser,
  registerUser,
  updatePreferredCity,
} from './auth.service.js';

export async function register(req, res, next) {
  try {
    const { name, email, password, preferredCity, adminCode } = req.body;
    const { user, token } = await registerUser({
      name,
      email,
      password,
      preferredCity,
      adminCode,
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
