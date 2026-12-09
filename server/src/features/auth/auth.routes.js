import { Router } from 'express';
import { createRateLimiter } from '../../middlewares/rateLimiter.js';
import { login, logout, me, register, updateCity } from './auth.controller.js';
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
router.post('/logout', logout);
router.get('/me', verifyJWT, me);
router.patch('/city', verifyJWT, updateCity);

export default router;
