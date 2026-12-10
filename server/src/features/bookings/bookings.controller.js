import {
  cancelBooking,
  createCheckoutOrder,
  getBookingByCode,
  getMyBookings,
  getMyWallet,
  handleRazorpayWebhook,
  listAvailableSnacks,
  lockSeats,
  rescheduleBooking,
  topUpUserWallet,
  unlockSeats,
  validatePromoCodeForOrder,
  verifyPaymentAndConfirmBooking,
} from './bookings.service.js';
import {
  listMyGiftCards,
  purchaseGiftCard,
  validateGiftCardForOrder,
} from './giftCards.service.js';
import { getMyBmsPass, purchaseBmsPass } from './pass.service.js';
import {
  getFriendSeatPass,
  getSplitSessionByCode,
  initiateSplitSession,
  paySplitParticipantShare,
} from './splitPay.service.js';

export async function postLockSeats(req, res, next) {
  try {
    const io = req.app.get('io');
    const result = await lockSeats({
      showId: req.body.showId,
      seatIds: req.body.seatIds,
      userId: req.user.id,
      io,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postUnlockSeats(req, res, next) {
  try {
    const io = req.app.get('io');
    const result = await unlockSeats({
      showId: req.body.showId,
      seatIds: req.body.seatIds,
      userId: req.user.id,
      io,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function getSnacks(_req, res, next) {
  try {
    const snacks = await listAvailableSnacks();
    res.status(200).json({ success: true, snacks });
  } catch (err) {
    next(err);
  }
}

export async function postValidatePromo(req, res, next) {
  try {
    const result = await validatePromoCodeForOrder({
      code: req.body.code,
      subtotal: req.body.subtotal,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postCreateOrder(req, res, next) {
  try {
    const result = await createCheckoutOrder({
      showId: req.body.showId,
      seatIds: req.body.seatIds,
      promoCode: req.body.promoCode,
      snacks: req.body.snacks,
      useWallet: Boolean(req.body.useWallet),
      giftCardCode: req.body.giftCardCode,
      giftCardPin: req.body.giftCardPin,
      userId: req.user.id,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postVerifyPayment(req, res, next) {
  try {
    const io = req.app.get('io');
    const result = await verifyPaymentAndConfirmBooking({
      bookingId: req.body.bookingId,
      razorpayOrderId: req.body.razorpayOrderId,
      razorpayPaymentId: req.body.razorpayPaymentId,
      razorpaySignature: req.body.razorpaySignature,
      paymentMethod: req.body.paymentMethod,
      paymentMethodLabel: req.body.paymentMethodLabel,
      userId: req.user.id,
      io,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postCancelBooking(req, res, next) {
  try {
    const io = req.app.get('io');
    const result = await cancelBooking({
      bookingCode: req.params.bookingCode,
      reason: req.body?.reason,
      refundDestination: req.body?.refundDestination || 'original',
      userId: req.user.id,
      io,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function getUserWallet(req, res, next) {
  try {
    const wallet = await getMyWallet(req.user.id);
    res.status(200).json({ success: true, ...wallet });
  } catch (err) {
    next(err);
  }
}

export async function postWalletTopUp(req, res, next) {
  try {
    const result = await topUpUserWallet({
      userId: req.user.id,
      amount: req.body?.amount,
      paymentMethodLabel: req.body?.paymentMethodLabel || 'UPI / Instant Top-Up',
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function getUserBookings(req, res, next) {
  try {
    const bookings = await getMyBookings(req.user.id);
    res.status(200).json({ success: true, bookings });
  } catch (err) {
    next(err);
  }
}

export async function getTicketDetail(req, res, next) {
  try {
    const booking = await getBookingByCode(req.params.bookingCode, req.user);
    res.status(200).json({ success: true, booking });
  } catch (err) {
    next(err);
  }
}

export async function postRazorpayWebhook(req, res, next) {
  try {
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const signatureHeader = req.headers['x-razorpay-signature'];
    const result = await handleRazorpayWebhook({
      rawBody,
      signatureHeader,
      payload: req.body,
      io: req.app.get('io'),
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function getMyGiftCards(req, res, next) {
  try {
    const giftCards = await listMyGiftCards(req.user.id);
    res.status(200).json({ success: true, giftCards });
  } catch (err) {
    next(err);
  }
}

export async function postPurchaseGiftCard(req, res, next) {
  try {
    const result = await purchaseGiftCard({
      userId: req.user.id,
      amount: req.body?.amount,
      recipientName: req.body?.recipientName,
      recipientEmail: req.body?.recipientEmail,
      message: req.body?.message,
      pin: req.body?.pin,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postValidateGiftCard(req, res, next) {
  try {
    const result = await validateGiftCardForOrder({
      code: req.body?.code,
      pin: req.body?.pin,
      payableAmount: req.body?.payableAmount,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postRescheduleBooking(req, res, next) {
  try {
    const io = req.app.get('io');
    const result = await rescheduleBooking({
      bookingCode: req.params.bookingCode,
      targetShowId: req.body?.targetShowId,
      seatIds: req.body?.seatIds,
      useWallet: req.body?.useWallet !== false,
      userId: req.user.id,
      io,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function getUserBmsPass(req, res, next) {
  try {
    const result = await getMyBmsPass(req.user.id);
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postPurchaseBmsPass(req, res, next) {
  try {
    const result = await purchaseBmsPass({
      userId: req.user.id,
      planCode: req.body?.planCode,
      payWithWallet: Boolean(req.body?.payWithWallet),
    });
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postInitiateSplit(req, res, next) {
  try {
    const splitSession = await initiateSplitSession({
      showId: req.body?.showId,
      seatIds: req.body?.seatIds,
      labels: req.body?.labels,
      userId: req.user.id,
      io: req.app.get('io'),
    });
    res.status(201).json({ success: true, splitSession });
  } catch (err) {
    next(err);
  }
}

export async function getSplitSession(req, res, next) {
  try {
    const splitSession = await getSplitSessionByCode(req.params.splitCode);
    res.status(200).json({ success: true, splitSession });
  } catch (err) {
    next(err);
  }
}

export async function postPaySplitShare(req, res, next) {
  try {
    const result = await paySplitParticipantShare({
      splitCode: req.params.splitCode,
      seatId: req.body?.seatId,
      payerName: req.body?.payerName,
      useWallet: Boolean(req.body?.useWallet),
      userId: req.user.id,
      io: req.app.get('io'),
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function getFriendPass(req, res, next) {
  try {
    const pass = await getFriendSeatPass({
      bookingCode: req.params.bookingCode,
      seatId: req.params.seatId,
      token: req.query?.token,
      requestingUser: req.user || null,
    });
    res.status(200).json({ success: true, friendPass: pass });
  } catch (err) {
    next(err);
  }
}
