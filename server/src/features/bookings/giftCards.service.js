import crypto from 'node:crypto';
import { AppError } from '../../middlewares/errorHandler.js';
import { sendGiftCardEmail } from '../../services/email.service.js';
import { User } from '../auth/auth.model.js';
import { createInAppNotification } from '../notifications/notification.model.js';
import { GiftCard, hashGiftCardPin, verifyGiftCardPin } from './giftCard.model.js';

export const GIFT_CARD_MIN_AMOUNT = 250;
export const GIFT_CARD_MAX_AMOUNT = 10000;
const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export function validateGiftCardPurchaseAmount(rawAmount) {
  const num = Math.round(Number(rawAmount) || 0);
  if (num < GIFT_CARD_MIN_AMOUNT || num > GIFT_CARD_MAX_AMOUNT) {
    throw new AppError(
      `Gift Card amount must be between ₹${GIFT_CARD_MIN_AMOUNT} and ₹${GIFT_CARD_MAX_AMOUNT.toLocaleString('en-IN')}`,
      400
    );
  }
  return num;
}

export function resolveGiftCardPin(rawPin) {
  if (rawPin === undefined || rawPin === null || String(rawPin).trim() === '') {
    return String(crypto.randomInt(1000, 10000));
  }
  const normalized = String(rawPin).trim();
  if (!/^\d{4}$/.test(normalized)) {
    throw new AppError('Gift Card PIN must be a 4-digit numeric code', 400);
  }
  return normalized;
}

export function generateGiftCardCode() {
  const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BMSGIFT-${part1}-${part2}`;
}

export function computeGiftCardRedeemableAmount(balanceRemaining, payableAmount) {
  const safeBalance = Math.max(0, Number(balanceRemaining) || 0);
  const safePayable = Math.max(0, Number(payableAmount) || 0);
  return Math.min(safeBalance, safePayable);
}

function sanitizeGiftCard(card, now = new Date()) {
  const expiresAt = card.expiresAt ? new Date(card.expiresAt) : null;
  const isExpired = Boolean(expiresAt && expiresAt <= now);
  return {
    _id: card._id,
    code: card.code,
    initialAmount: card.initialAmount,
    balanceRemaining: card.balanceRemaining,
    purchasedBy: card.purchasedBy,
    recipientName: card.recipientName,
    recipientEmail: card.recipientEmail,
    message: card.message,
    expiresAt: card.expiresAt,
    isActive: Boolean(card.isActive),
    isExpired,
    createdAt: card.createdAt,
  };
}

/**
 * Purchase a new BookMyShow E-Gift Card (₹250–₹10,000) valid for 1 year.
 */
export async function purchaseGiftCard({
  userId,
  amount,
  recipientName = '',
  recipientEmail = '',
  message = '',
  pin,
}) {
  const validAmount = validateGiftCardPurchaseAmount(amount);
  const plainPin = resolveGiftCardPin(pin);

  const buyer = await User.findById(userId).select('name email').lean();
  if (!buyer) {
    throw new AppError('User account not found', 404);
  }

  const normalizedEmail = String(recipientEmail || '').trim().toLowerCase();
  const normalizedRecipientName = String(recipientName || '').trim().slice(0, 80);
  const normalizedMessage = String(message || '').trim().slice(0, 200);

  const code = generateGiftCardCode();
  const expiresAt = new Date(Date.now() + ONE_YEAR_MS);

  const card = await GiftCard.create({
    code,
    pinHash: hashGiftCardPin(code, plainPin),
    initialAmount: validAmount,
    balanceRemaining: validAmount,
    purchasedBy: userId,
    recipientName: normalizedRecipientName,
    recipientEmail: normalizedEmail,
    message: normalizedMessage,
    expiresAt,
    isActive: true,
  });

  const deliveryEmail = normalizedEmail || buyer.email;
  sendGiftCardEmail({
    toEmail: deliveryEmail,
    recipientName: normalizedRecipientName || buyer.name,
    senderName: buyer.name,
    giftCard: card,
    plainPin,
  }).catch(() => {});

  createInAppNotification({
    userId,
    type: 'booking',
    title: `₹${validAmount} E-Gift Card Ready!`,
    message: `Gift Card ${code} (PIN: ${plainPin}) created. Valid for 1 year.`,
    link: '/bookings',
  });

  if (normalizedEmail && normalizedEmail !== buyer.email.toLowerCase()) {
    const recipientUser = await User.findOne({ email: normalizedEmail }).select('_id').lean();
    if (recipientUser) {
      createInAppNotification({
        userId: recipientUser._id,
        type: 'booking',
        title: `You Received a ₹${validAmount} Gift Card!`,
        message: `${buyer.name} gifted you ${code}. Check your email for the 4-digit PIN.`,
        link: '/bookings',
      });
    }
  }

  return {
    giftCard: sanitizeGiftCard(card.toObject()),
    plainPin,
  };
}

/**
 * List Gift Cards purchased by or emailed to the authenticated customer.
 */
export async function listMyGiftCards(userId) {
  const user = await User.findById(userId).select('email').lean();
  const query = user?.email
    ? { $or: [{ purchasedBy: userId }, { recipientEmail: user.email.toLowerCase() }] }
    : { purchasedBy: userId };

  const cards = await GiftCard.find(query)
    .select('-pinHash')
    .sort({ createdAt: -1 })
    .lean();

  const now = new Date();
  return cards.map((card) => sanitizeGiftCard(card, now));
}

/**
 * Validate Gift Card code + 4-digit PIN and return redeemable amount against payable order total.
 */
export async function validateGiftCardForOrder({
  code,
  pin,
  payableAmount = null,
  now = new Date(),
}) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  const normalizedPin = String(pin || '').trim();

  if (!normalizedCode || !/^\d{4}$/.test(normalizedPin)) {
    throw new AppError('Enter a valid Gift Card code and 4-digit PIN', 400);
  }

  const card = await GiftCard.findOne({ code: normalizedCode }).lean();
  if (!card || !card.isActive) {
    throw new AppError('Gift Card is invalid or deactivated', 404);
  }

  if (card.expiresAt && new Date(card.expiresAt) <= now) {
    throw new AppError('This Gift Card has expired', 400);
  }

  if ((Number(card.balanceRemaining) || 0) <= 0) {
    throw new AppError('This Gift Card has zero remaining balance', 400);
  }

  if (!verifyGiftCardPin(card.code, normalizedPin, card.pinHash)) {
    throw new AppError('Incorrect 4-digit Gift Card PIN', 401);
  }

  const redeemableAmount =
    payableAmount === null || payableAmount === undefined
      ? Number(card.balanceRemaining) || 0
      : computeGiftCardRedeemableAmount(card.balanceRemaining, payableAmount);

  return {
    giftCard: sanitizeGiftCard(card, now),
    redeemableAmount,
  };
}
