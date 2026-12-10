import { Router } from 'express';
import { createRateLimiter } from '../../middlewares/rateLimiter.js';
import {
  forgotPassword,
  login,
  logout,
  me,
  postChangePassword,
  postLogoutAll,
  postToggleTwoFactor,
  postVerifyLogin2fa,
  register,
  resetPassword,
  updateCity,
} from './auth.controller.js';
import { verifyJWT } from './auth.middleware.js';

const router = Router();

const authLimiter = createRateLimiter({
  keyPrefix: 'rl:auth',
  windowSeconds: 60,
  maxRequests: 20,
  message: 'Too many authentication attempts. Please wait a minute.',
});

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/login/verify-2fa', authLimiter, postVerifyLogin2fa);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);
router.post('/logout', logout);
router.post('/logout-all', verifyJWT, postLogoutAll);
router.post('/change-password', verifyJWT, postChangePassword);
router.post('/2fa/toggle', verifyJWT, postToggleTwoFactor);
router.get('/me', verifyJWT, me);
router.patch('/city', verifyJWT, updateCity);

export default router;
