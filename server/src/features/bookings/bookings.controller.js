import {
  cancelBooking,
  createCheckoutOrder,
  getBookingByCode,
  getMyBookings,
  lockSeats,
  unlockSeats,
  verifyPaymentAndConfirmBooking,
} from './bookings.service.js';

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

export async function postCreateOrder(req, res, next) {
  try {
    const result = await createCheckoutOrder({
      showId: req.body.showId,
      seatIds: req.body.seatIds,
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
      userId: req.user.id,
      io,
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
