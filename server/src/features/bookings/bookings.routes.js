import { Router } from 'express';
import { AppError } from '../../middlewares/errorHandler.js';
import { createRateLimiter } from '../../middlewares/rateLimiter.js';
import { verifyJWT } from '../auth/auth.middleware.js';
import {
  getFriendPass,
  getMyGiftCards,
  getSnacks,
  getSplitSession,
  getTicketDetail,
  getUserBmsPass,
  getUserBookings,
  getUserWallet,
  postCancelBooking,
  postCreateOrder,
  postInitiateSplit,
  postLockSeats,
  postPaySplitShare,
  postPurchaseBmsPass,
  postPurchaseGiftCard,
  postRazorpayWebhook,
  postRescheduleBooking,
  postUnlockSeats,
  postValidateGiftCard,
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

// Server-to-server Razorpay webhook uses HMAC signature verification instead of user JWT
router.post('/webhook/razorpay', postRazorpayWebhook);

// Invite-code & HMAC-token scoped read endpoints for Split-Pay friends and individual seat passes
router.get('/split/:splitCode', getSplitSession);
router.get('/:bookingCode/friend-pass/:seatId', getFriendPass);

router.use(verifyJWT);

router.post('/split/initiate', requireCustomerOnly, bookingLimiter, postInitiateSplit);
router.post('/split/:splitCode/pay', requireCustomerOnly, bookingLimiter, postPaySplitShare);

router.get('/snacks', getSnacks);
router.post('/validate-promo', requireCustomerOnly, bookingLimiter, postValidatePromo);
router.post('/lock', requireCustomerOnly, bookingLimiter, postLockSeats);
router.post('/unlock', requireCustomerOnly, postUnlockSeats);
router.post('/create-order', requireCustomerOnly, bookingLimiter, postCreateOrder);
router.post('/verify-payment', requireCustomerOnly, postVerifyPayment);
router.get('/wallet', requireCustomerOnly, getUserWallet);
router.post('/wallet/topup', requireCustomerOnly, bookingLimiter, postWalletTopUp);
router.get('/gift-cards/my', requireCustomerOnly, getMyGiftCards);
router.post('/gift-cards/purchase', requireCustomerOnly, bookingLimiter, postPurchaseGiftCard);
router.post('/gift-cards/validate', requireCustomerOnly, bookingLimiter, postValidateGiftCard);
router.get('/pass', requireCustomerOnly, getUserBmsPass);
router.post('/pass/purchase', requireCustomerOnly, bookingLimiter, postPurchaseBmsPass);
router.get('/my', requireCustomerOnly, getUserBookings);
router.post('/:bookingCode/cancel', requireCustomerOnly, bookingLimiter, postCancelBooking);
router.post('/:bookingCode/reschedule', requireCustomerOnly, bookingLimiter, postRescheduleBooking);
router.get('/:bookingCode', getTicketDetail);

export default router;
