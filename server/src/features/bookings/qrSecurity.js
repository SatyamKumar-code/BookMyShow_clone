import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/errorHandler.js';

function buildSignatureCanonical({ bookingCode, seats = [], showTime, qrNonce = '' }) {
  const code = String(bookingCode || '').trim().toUpperCase();
  const sortedSeats = Array.isArray(seats)
    ? [...seats].map((s) => String(s).trim().toUpperCase()).sort().join(',')
    : '';
  const showEpoch = showTime ? new Date(showTime).getTime() : 0;
  const cleanNonce = String(qrNonce || '').trim();
  return cleanNonce
    ? `${code}|${sortedSeats}|${showEpoch}|${cleanNonce}`
    : `${code}|${sortedSeats}|${showEpoch}`;
}

/**
 * Compute HMAC SHA-256 hex digest for a booking QR payload.
 */
export function computeQrHmac({ bookingCode, seats = [], showTime, qrNonce = '' }, secret = env.jwtSecret) {
  if (!secret) {
    throw new Error('JWT_SECRET is required for QR HMAC signing');
  }
  const canonical = buildSignatureCanonical({ bookingCode, seats, showTime, qrNonce });
  return crypto.createHmac('sha256', secret).update(canonical).digest('hex');
}

/**
 * Attach an HMAC SHA-256 signature (`sig`) to a booking QR payload object.
 */
export function signQrPayload(payload, secret = env.jwtSecret) {
  const sig = computeQrHmac(
    {
      bookingCode: payload.bookingCode,
      seats: payload.seats,
      showTime: payload.showTime,
      qrNonce: payload.qrNonce || '',
    },
    secret
  );
  return {
    v: 2,
    ...payload,
    sig,
  };
}

/**
 * Verify two hex signatures in constant time.
 */
export function compareHmacSignatures(expectedSig, providedSig) {
  if (!expectedSig || !providedSig || typeof providedSig !== 'string') {
    return false;
  }
  const a = Buffer.from(String(expectedSig), 'utf8');
  const b = Buffer.from(String(providedSig).trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Parse manual booking code or scanned QR JSON, verifying HMAC signature when JSON/signed.
 */
export function verifyAndParseQrInput(qrInput, secret = env.jwtSecret) {
  const raw = String(qrInput || '').trim();
  if (!raw) {
    throw new AppError('QR payload or booking code is required', 400);
  }

  if (!raw.startsWith('{')) {
    return {
      bookingCode: raw.toUpperCase(),
      isJson: false,
      hasSignature: false,
      forged: false,
      providedSig: null,
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AppError('Invalid QR code JSON payload', 400);
  }

  if (!parsed?.bookingCode || typeof parsed.bookingCode !== 'string') {
    throw new AppError('Invalid QR code payload: missing bookingCode', 400);
  }

  const bookingCode = parsed.bookingCode.trim().toUpperCase();
  const hasSignature = typeof parsed.sig === 'string' && parsed.sig.length > 0;

  if (hasSignature) {
    const expectedSig = computeQrHmac(
      {
        bookingCode,
        seats: parsed.seats,
        showTime: parsed.showTime,
        qrNonce: parsed.qrNonce || '',
      },
      secret
    );
    const validSig = compareHmacSignatures(expectedSig, parsed.sig);
    return {
      bookingCode,
      isJson: true,
      hasSignature: true,
      forged: !validSig,
      providedSig: parsed.sig,
    };
  }

  return {
    bookingCode,
    isJson: true,
    hasSignature: false,
    forged: false,
    providedSig: null,
  };
}
