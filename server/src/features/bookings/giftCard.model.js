import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../../config/env.js';

/**
 * Derive deterministic HMAC-SHA256 hash of a gift card 4-digit PIN bound to its code.
 */
export function hashGiftCardPin(code, pin) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  const normalizedPin = String(pin || '').trim();
  return crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${normalizedCode}:${normalizedPin}`)
    .digest('hex');
}

/**
 * Verify a candidate 4-digit PIN against a stored pinHash using constant-time comparison.
 */
export function verifyGiftCardPin(code, pin, storedHash) {
  if (!code || !pin || !storedHash) return false;
  const candidate = Buffer.from(hashGiftCardPin(code, pin), 'utf8');
  const expected = Buffer.from(String(storedHash), 'utf8');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

const giftCardSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    pinHash: {
      type: String,
      required: true,
    },
    initialAmount: {
      type: Number,
      required: true,
      min: [250, 'Gift Card minimum amount is ₹250'],
      max: [10000, 'Gift Card maximum amount is ₹10,000'],
    },
    balanceRemaining: {
      type: Number,
      required: true,
      min: 0,
    },
    purchasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    recipientEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      index: true,
    },
    recipientName: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },
    message: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const GiftCard = mongoose.model('GiftCard', giftCardSchema);
