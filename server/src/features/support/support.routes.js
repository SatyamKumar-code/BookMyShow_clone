import { Router } from 'express';
import { AppError } from '../../middlewares/errorHandler.js';
import { createRateLimiter } from '../../middlewares/rateLimiter.js';
import { verifyJWT } from '../auth/auth.middleware.js';
import { getMySupportTickets, postCreateSupportTicket } from './support.controller.js';

const router = Router();

const supportLimiter = createRateLimiter({
  keyPrefix: 'rl:support',
  windowSeconds: 60,
  maxRequests: 15,
  message: 'Too many support submissions. Please wait a minute.',
});

function requireCustomerOnly(req, _res, next) {
  if (req.user?.role === 'admin' || req.user?.role === 'staff') {
    return next(
      new AppError('Admin and Staff accounts should use the Admin Support Desk.', 403)
    );
  }
  return next();
}

router.use(verifyJWT, requireCustomerOnly);

router.get('/my', getMySupportTickets);
router.post('/', supportLimiter, postCreateSupportTicket);

export default router;
