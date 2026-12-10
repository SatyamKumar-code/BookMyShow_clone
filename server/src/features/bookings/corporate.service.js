import crypto from 'node:crypto';
import { AppError } from '../../middlewares/errorHandler.js';
import { Show } from '../events/show.model.js';
import { createInAppNotification } from '../notifications/notification.model.js';
import { CorporateRequest } from './corporateRequest.model.js';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const CORPORATE_MIN_SEATS = 7;
export const CORPORATE_MAX_SEATS = 40;

export function validateIndianGstin(rawGstin) {
  const cleaned = String(rawGstin || '').trim().toUpperCase();
  if (!cleaned) return '';
  if (!GSTIN_REGEX.test(cleaned)) {
    throw new AppError(
      'Invalid 15-character Indian GSTIN format (e.g. 27AABCU9603R1ZM)',
      400
    );
  }
  return cleaned;
}

export function validateCorporateSeatCount(rawCount) {
  const num = Math.floor(Number(rawCount) || 0);
  if (num < CORPORATE_MIN_SEATS || num > CORPORATE_MAX_SEATS) {
    throw new AppError(
      `Corporate bulk seat count must be between ${CORPORATE_MIN_SEATS} and ${CORPORATE_MAX_SEATS} seats`,
      400
    );
  }
  return num;
}

export async function createCorporateBulkRequest({
  userId,
  showId,
  seatsRequested,
  companyName,
  customerGstin = '',
  contactEmail,
  notes = '',
}) {
  const count = validateCorporateSeatCount(seatsRequested);
  const validGstin = validateIndianGstin(customerGstin);
  const cleanCompany = String(companyName || '').trim().slice(0, 100);
  const cleanEmail = String(contactEmail || '').trim().toLowerCase();

  if (cleanCompany.length < 2) {
    throw new AppError('Company / team name is required (min 2 characters)', 400);
  }
  if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
    throw new AppError('Valid corporate contact email is required', 400);
  }

  const show = await Show.findById(showId)
    .populate('eventId', 'title')
    .populate('venueId', 'name city')
    .lean();

  if (!show || show.isCancelled) {
    throw new AppError('Showtime not found or has been cancelled', 404);
  }

  const openCount = (show.seats || []).filter((s) => s.status === 'available').length;
  if (openCount < count) {
    throw new AppError(
      `Only ${openCount} open seats remain in this auditorium for a ${count}-seat request.`,
      409
    );
  }

  const requestCode = `CORP-${new Date().getFullYear()}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  const reqDoc = await CorporateRequest.create({
    requestCode,
    userId,
    showId: show._id,
    eventId: show.eventId._id,
    venueId: show.venueId._id,
    seatsRequested: count,
    companyName: cleanCompany,
    customerGstin: validGstin,
    contactEmail: cleanEmail,
    notes: String(notes || '').trim().slice(0, 400),
    status: 'pending',
  });

  return reqDoc.toObject();
}

export async function listMyCorporateRequests(userId) {
  return CorporateRequest.find({ userId })
    .populate('eventId', 'title')
    .populate('venueId', 'name city screenName')
    .populate('showId', 'startTime format language')
    .sort({ createdAt: -1 })
    .lean();
}

export async function listAdminCorporateRequests({ status = 'all' } = {}) {
  const filter = {};
  if (status && status !== 'all') {
    filter.status = status;
  }

  return CorporateRequest.find(filter)
    .populate('userId', 'name email')
    .populate('eventId', 'title')
    .populate('venueId', 'name city screenName')
    .populate('showId', 'startTime format language')
    .populate('reviewedBy', 'name')
    .sort({ status: 1, createdAt: -1 })
    .limit(80)
    .lean();
}

export async function reviewCorporateRequest({
  requestId,
  status,
  quotedAmount = 0,
  adminNote = '',
  adminUser,
}) {
  const allowed = ['quoted', 'approved', 'rejected'];
  if (!allowed.includes(status)) {
    throw new AppError('Status must be quoted, approved, or rejected', 400);
  }

  const reqDoc = await CorporateRequest.findById(requestId);
  if (!reqDoc) {
    throw new AppError('Corporate bulk request not found', 404);
  }

  reqDoc.status = status;
  reqDoc.quotedAmount = Math.max(0, Math.round(Number(quotedAmount) || 0));
  reqDoc.adminNote = String(adminNote || '').trim().slice(0, 400);
  reqDoc.reviewedBy = adminUser.id;
  reqDoc.reviewedAt = new Date();
  await reqDoc.save();

  const populated = await CorporateRequest.findById(requestId)
    .populate('userId', 'name email')
    .populate('eventId', 'title')
    .populate('venueId', 'name city screenName')
    .populate('showId', 'startTime format language')
    .populate('reviewedBy', 'name')
    .lean();

  createInAppNotification({
    userId: reqDoc.userId,
    type: 'booking',
    title: `Corporate Quote (${reqDoc.requestCode}): ${status.toUpperCase()}`,
    message:
      reqDoc.quotedAmount > 0
        ? `Bulk quote ₹${reqDoc.quotedAmount} for ${reqDoc.seatsRequested} seats. ${reqDoc.adminNote || ''}`
        : reqDoc.adminNote || `Status updated to ${status}.`,
    link: '/bookings',
  });

  return populated;
}
