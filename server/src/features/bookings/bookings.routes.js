import { Router } from 'express';
import { AppError } from '../../middlewares/errorHandler.js';
import { createRateLimiter } from '../../middlewares/rateLimiter.js';
import { verifyJWT } from '../auth/auth.middleware.js';
import {
  getSnacks,
  getTicketDetail,
  getUserBookings,
  getUserWallet,
  postCancelBooking,
  postCreateOrder,
  postLockSeats,
  postUnlockSeats,
  postValidatePromo,
  postVerifyPayment,
  postWalletTopUp,
} from './bookings.controller.js';

const router = Router();

const bookingLimiter = createRateLimiter({
  keyPrefix: 'rl:booking',
  windowSeconds: 60,
  maxRequests: 25,
  message: 'Too many booking actions. Please wait a moment before trying again.',
});

function requireCustomerOnly(req, _res, next) {
  if (req.user?.role === 'admin' || req.user?.role === 'staff') {
    return next(
      new AppError(
        `${req.user.role === 'admin' ? 'Admin' : 'Staff'} accounts cannot book or cancel customer tickets.`,
        403
      )
    );
  }
  return next();
}

router.use(verifyJWT);

router.get('/snacks', getSnacks);
router.post('/validate-promo', requireCustomerOnly, bookingLimiter, postValidatePromo);
router.post('/lock', requireCustomerOnly, bookingLimiter, postLockSeats);
router.post('/unlock', requireCustomerOnly, postUnlockSeats);
router.post('/create-order', requireCustomerOnly, bookingLimiter, postCreateOrder);
router.post('/verify-payment', requireCustomerOnly, postVerifyPayment);
router.get('/wallet', requireCustomerOnly, getUserWallet);
router.post('/wallet/topup', requireCustomerOnly, bookingLimiter, postWalletTopUp);
router.get('/my', requireCustomerOnly, getUserBookings);
router.post('/:bookingCode/cancel', requireCustomerOnly, bookingLimiter, postCancelBooking);
router.get('/:bookingCode', getTicketDetail);

export default router;
