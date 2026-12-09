import { Router } from 'express';
import { createRateLimiter } from '../../middlewares/rateLimiter.js';
import { requireRole, verifyJWT } from '../auth/auth.middleware.js';
import {
  getStaffMyScans,
  getUpcomingSevenDays,
  postScanTicket,
} from './staff.controller.js';

const router = Router();

const scanLimiter = createRateLimiter({
  keyPrefix: 'rl:scan',
  windowSeconds: 60,
  maxRequests: 60,
  message: 'Too many scan requests. Please pause briefly.',
});

router.use(verifyJWT, requireRole('staff', 'admin'));

router.post('/scan', scanLimiter, postScanTicket);
router.get('/my-scans', getStaffMyScans);
router.get('/upcoming-7days', getUpcomingSevenDays);

export default router;
