import crypto from 'node:crypto';
import { invalidateUserAuthCache } from '../../config/cache.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { sendSupportResolutionEmail } from '../../services/email.service.js';
import { User } from '../auth/auth.model.js';
import { Booking } from '../bookings/booking.model.js';
import { WalletTransaction } from '../bookings/walletTransaction.model.js';
import { createInAppNotification } from '../notifications/notification.model.js';
import { SUPPORT_CATEGORIES, SupportTicket } from './supportTicket.model.js';

export const GOODWILL_MAX_AMOUNT = 5000;

export function validateGoodwillCreditAmount(rawAmount) {
  if (rawAmount === undefined || rawAmount === null || rawAmount === '') return 0;
  const numeric = Math.round(Number(rawAmount));
  if (Number.isNaN(numeric) || numeric < 0 || numeric > GOODWILL_MAX_AMOUNT) {
    throw new AppError(
      `Goodwill wallet credit must be between ₹0 and ₹${GOODWILL_MAX_AMOUNT.toLocaleString('en-IN')}`,
      400
    );
  }
  return numeric;
}

export async function createSupportTicket({
  userId,
  bookingCode = '',
  category = 'general',
  subject,
  description,
}) {
  const cleanSubject = String(subject || '').trim();
  const cleanDesc = String(description || '').trim();
  if (cleanSubject.length < 3 || cleanDesc.length < 10) {
    throw new AppError('Provide a clear subject (3+ chars) and issue description (10+ chars)', 400);
  }

  const normalizedCategory = SUPPORT_CATEGORIES.includes(category) ? category : 'general';
  const normalizedBookingCode = String(bookingCode || '').trim().toUpperCase();

  if (normalizedBookingCode) {
    const booking = await Booking.findOne({ bookingCode: normalizedBookingCode })
      .select('userId')
      .lean();
    if (!booking) {
      throw new AppError(`Booking ${normalizedBookingCode} not found`, 404);
    }
    if (booking.userId.toString() !== userId) {
      throw new AppError('You can only raise disputes against your own bookings', 403);
    }
  }

  const ticketCode = `SUP-${new Date().getFullYear()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  const ticket = await SupportTicket.create({
    ticketCode,
    userId,
    bookingCode: normalizedBookingCode,
    category: normalizedCategory,
    subject: cleanSubject,
    description: cleanDesc,
    status: 'open',
  });

  return ticket.toObject();
}

export async function listMySupportTickets(userId) {
  return SupportTicket.find({ userId })
    .populate('resolvedBy', 'name')
    .sort({ createdAt: -1 })
    .lean();
}

export async function listAdminSupportTickets({ status = 'all' } = {}) {
  const filter = {};
  if (status && status !== 'all') {
    filter.status = status;
  }

  return SupportTicket.find(filter)
    .populate('userId', 'name email walletBalance')
    .populate('resolvedBy', 'name')
    .sort({ status: 1, createdAt: -1 })
    .limit(100)
    .lean();
}

export async function resolveSupportTicket({
  ticketId,
  status,
  adminNote = '',
  goodwillCreditAmount = 0,
  adminUser,
}) {
  const allowedStatuses = ['in_review', 'resolved', 'rejected'];
  if (!allowedStatuses.includes(status)) {
    throw new AppError('Status must be in_review, resolved, or rejected', 400);
  }

  const creditAmount = validateGoodwillCreditAmount(goodwillCreditAmount);
  if (creditAmount > 0 && status !== 'resolved') {
    throw new AppError('Goodwill wallet credits can only be issued when resolving a ticket', 400);
  }

  const existing = await SupportTicket.findById(ticketId)
    .populate('userId', 'name email walletBalance');

  if (!existing) {
    throw new AppError('Support ticket not found', 404);
  }
  if (creditAmount > 0 && Number(existing.goodwillCreditAmount) > 0) {
    throw new AppError('A goodwill credit has already been issued for this support ticket', 409);
  }

  const now = new Date();
  const cleanNote = String(adminNote || '').trim().slice(0, 500);

  let updatedTicket;
  if (creditAmount > 0) {
    updatedTicket = await SupportTicket.findOneAndUpdate(
      { _id: ticketId, goodwillCreditAmount: 0 },
      {
        $set: {
          status,
          adminNote: cleanNote,
          goodwillCreditAmount: creditAmount,
          resolvedBy: adminUser.id,
          resolvedAt: now,
        },
      },
      { new: true }
    )
      .populate('userId', 'name email walletBalance')
      .populate('resolvedBy', 'name');

    if (!updatedTicket) {
      throw new AppError('Goodwill credit was already processed for this ticket', 409);
    }
  } else {
    existing.status = status;
    existing.adminNote = cleanNote;
    if (status === 'resolved' || status === 'rejected') {
      existing.resolvedBy = adminUser.id;
      existing.resolvedAt = now;
    }
    await existing.save();
    updatedTicket = await SupportTicket.findById(ticketId)
      .populate('userId', 'name email walletBalance')
      .populate('resolvedBy', 'name');
  }

  const targetUserId = updatedTicket.userId?._id || updatedTicket.userId;
  let newWalletBalance = null;

  if (creditAmount > 0 && targetUserId) {
    const creditedUser = await User.findByIdAndUpdate(
      targetUserId,
      { $inc: { walletBalance: creditAmount } },
      { new: true }
    );
    newWalletBalance = creditedUser?.walletBalance ?? 0;

    await WalletTransaction.create({
      userId: targetUserId,
      type: 'credit',
      source: 'admin_adjustment',
      amount: creditAmount,
      balanceAfter: newWalletBalance,
      bookingCode: updatedTicket.bookingCode || '',
      description: `Goodwill support credit (${updatedTicket.ticketCode})`,
    });
    await invalidateUserAuthCache(targetUserId.toString());
  }

  if (targetUserId) {
    createInAppNotification({
      userId: targetUserId,
      type: creditAmount > 0 ? 'refund' : 'system',
      title:
        creditAmount > 0
          ? `Support Resolved + ₹${creditAmount} Wallet Credit!`
          : `Support Ticket ${status.replace('_', ' ').toUpperCase()}`,
      message: cleanNote
        ? `${updatedTicket.ticketCode}: ${cleanNote}`
        : `Your ticket ${updatedTicket.ticketCode} is now ${status}.`,
      link: '/bookings?tab=support',
    });

    sendSupportResolutionEmail({
      toEmail: updatedTicket.userId?.email,
      userName: updatedTicket.userId?.name,
      ticket: updatedTicket.toObject(),
    }).catch(() => {});
  }

  return {
    ticket: updatedTicket.toObject(),
    walletBalance: newWalletBalance,
  };
}
