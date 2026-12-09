import { Router } from 'express';
import { createRateLimiter } from '../../middlewares/rateLimiter.js';
import { verifyJWT } from '../auth/auth.middleware.js';
import {
  getTicketDetail,
  getUserBookings,
  postCreateOrder,
  postLockSeats,
  postUnlockSeats,
  postVerifyPayment,
} from './bookings.controller.js';

const router = Router();

const bookingLimiter = createRateLimiter({
  keyPrefix: 'rl:booking',
  windowSeconds: 60,
  maxRequests: 25,
  message: 'Too many booking actions. Please wait a moment before trying again.',
});

router.use(verifyJWT);

router.post('/lock', bookingLimiter, postLockSeats);
router.post('/unlock', postUnlockSeats);
router.post('/create-order', bookingLimiter, postCreateOrder);
router.post('/verify-payment', postVerifyPayment);
router.get('/my', getUserBookings);
router.get('/:bookingCode', getTicketDetail);

export default router;
