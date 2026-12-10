import { Router } from 'express';
import { AppError } from '../../middlewares/errorHandler.js';
import { createIdempotencyMiddleware } from '../../middlewares/idempotency.js';
import { createRateLimiter } from '../../middlewares/rateLimiter.js';
import { verifyJWT } from '../auth/auth.middleware.js';
import {
  getBookingConcessions,
  getFriendPass,
  getMyCorporateBulkRequests,
  getMyGiftCards,
  getShowResaleListings,
  getSnacks,
  getSplitSession,
  getTicketDetail,
  getUserBmsPass,
  getUserBookings,
  getUserWallet,
  postCancelBooking,
  postCancelResale,
  postClaimResaleListing,
  postCreateConcessionOrder,
  postCreateCorporateBulkRequest,
  postCreateOrder,
  postInitiateSplit,
  postListResale,
  postLockSeats,
  postLockZones,
  postPaySplitShare,
  postPurchaseBmsPass,
  postPurchaseGiftCard,
  postRazorpayWebhook,
  postRescheduleBooking,
  postTransferBooking,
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

const createOrderIdempotency = createIdempotencyMiddleware({ scope: 'create-order' });
const verifyPaymentIdempotency = createIdempotencyMiddleware({ scope: 'verify-payment' });
const walletTopUpIdempotency = createIdempotencyMiddleware({ scope: 'wallet-topup' });
const giftCardPurchaseIdempotency = createIdempotencyMiddleware({ scope: 'gift-card-purchase' });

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
router.get('/shows/:showId/resale', getShowResaleListings);

router.use(verifyJWT);

router.post('/split/initiate', requireCustomerOnly, bookingLimiter, postInitiateSplit);
router.post('/split/:splitCode/pay', requireCustomerOnly, bookingLimiter, postPaySplitShare);

router.get('/snacks', getSnacks);
router.post('/validate-promo', requireCustomerOnly, bookingLimiter, postValidatePromo);
router.post('/lock', requireCustomerOnly, bookingLimiter, postLockSeats);
router.post('/lock-zones', requireCustomerOnly, bookingLimiter, postLockZones);
router.post('/unlock', requireCustomerOnly, postUnlockSeats);
router.post('/create-order', requireCustomerOnly, bookingLimiter, createOrderIdempotency, postCreateOrder);
router.post('/verify-payment', requireCustomerOnly, verifyPaymentIdempotency, postVerifyPayment);
router.get('/wallet', requireCustomerOnly, getUserWallet);
router.post('/wallet/topup', requireCustomerOnly, bookingLimiter, walletTopUpIdempotency, postWalletTopUp);
router.get('/gift-cards/my', requireCustomerOnly, getMyGiftCards);
router.post('/gift-cards/purchase', requireCustomerOnly, bookingLimiter, giftCardPurchaseIdempotency, postPurchaseGiftCard);
router.post('/gift-cards/validate', requireCustomerOnly, bookingLimiter, postValidateGiftCard);
router.get('/pass', requireCustomerOnly, getUserBmsPass);
router.post('/pass/purchase', requireCustomerOnly, bookingLimiter, postPurchaseBmsPass);
router.get('/corporate-request/my', requireCustomerOnly, getMyCorporateBulkRequests);
router.post('/corporate-request', requireCustomerOnly, bookingLimiter, postCreateCorporateBulkRequest);
router.get('/my', requireCustomerOnly, getUserBookings);
router.post('/shows/:showId/resale/claim', requireCustomerOnly, bookingLimiter, postClaimResaleListing);
router.post('/:bookingCode/transfer', requireCustomerOnly, bookingLimiter, postTransferBooking);
router.post('/:bookingCode/resale/list', requireCustomerOnly, bookingLimiter, postListResale);
router.post('/:bookingCode/resale/cancel', requireCustomerOnly, bookingLimiter, postCancelResale);
router.post('/:bookingCode/cancel', requireCustomerOnly, bookingLimiter, postCancelBooking);
router.post('/:bookingCode/reschedule', requireCustomerOnly, bookingLimiter, postRescheduleBooking);
router.get('/:bookingCode/concessions', getBookingConcessions);
router.post('/:bookingCode/concessions', requireCustomerOnly, bookingLimiter, postCreateConcessionOrder);
router.get('/:bookingCode', getTicketDetail);

export default router;
