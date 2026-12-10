import {
  bulkScheduleShows,
  cancelShowByAdmin,
  createEvent,
  createPromoCode,
  createSnackItem,
  createStaffAccount,
  createVenue,
  deleteEvent,
  generateMonthlyBookingsCsv,
  getAdminShowSeatInspector,
  getAdminSystemHealth,
  getBookingsAndAnalytics,
  getStaffDailyScanReport,
  invalidateEventsCache,
  listAdminEvents,
  listAdminShows,
  listAllSnacks,
  listAuditLogs,
  listPromoCodes,
  listStaffAccounts,
  listVenues,
  resetStaffPassword,
  scheduleShow,
  toggleShowSeatBlock,
  updateEvent,
  updatePromoCode,
  updateSnackItem,
  updateStaffAccount,
  updateStaffAccountStatus,
} from './admin.service.js';
import { recordAuditLog } from './auditLog.model.js';
import {
  listAdminSupportTickets,
  resolveSupportTicket,
} from '../support/support.service.js';
import {
  listAdminCorporateRequests,
  reviewCorporateRequest,
} from '../bookings/corporate.service.js';

export async function getAuditLogs(req, res, next) {
  try {
    const logs = await listAuditLogs({
      limit: req.query.limit,
      action: req.query.action,
    });
    res.status(200).json({ success: true, logs });
  } catch (err) {
    next(err);
  }
}

export async function getEvents(_req, res, next) {
  try {
    const events = await listAdminEvents();
    res.status(200).json({ success: true, events });
  } catch (err) {
    next(err);
  }
}

export async function postEvent(req, res, next) {
  try {
    const event = await createEvent(req.body);
    recordAuditLog({
      actor: req.user,
      action: 'EVENT_CREATE',
      targetType: 'Event',
      targetId: event._id,
      summary: `Created event "${event.title}" (${event.category})`,
    });
    res.status(201).json({ success: true, event });
  } catch (err) {
    next(err);
  }
}

export async function putEvent(req, res, next) {
  try {
    const event = await updateEvent(req.params.id, req.body);
    recordAuditLog({
      actor: req.user,
      action: 'EVENT_UPDATE',
      targetType: 'Event',
      targetId: event._id,
      summary: `Updated event "${event.title}"`,
    });
    res.status(200).json({ success: true, event });
  } catch (err) {
    next(err);
  }
}

export async function removeEvent(req, res, next) {
  try {
    const event = await deleteEvent(req.params.id);
    recordAuditLog({
      actor: req.user,
      action: 'EVENT_DELETE',
      targetType: 'Event',
      targetId: event._id,
      summary: `Archived event "${event.title}"`,
    });
    res.status(200).json({ success: true, event });
  } catch (err) {
    next(err);
  }
}

export async function getVenues(_req, res, next) {
  try {
    const venues = await listVenues();
    res.status(200).json({ success: true, venues });
  } catch (err) {
    next(err);
  }
}

export async function postVenue(req, res, next) {
  try {
    const venue = await createVenue(req.body);
    recordAuditLog({
      actor: req.user,
      action: 'VENUE_CREATE',
      targetType: 'Venue',
      targetId: venue._id,
      summary: `Created venue "${venue.name}" (${venue.city} · ${venue.screenName})`,
    });
    res.status(201).json({ success: true, venue });
  } catch (err) {
    next(err);
  }
}

export async function getShows(_req, res, next) {
  try {
    const shows = await listAdminShows();
    res.status(200).json({ success: true, shows });
  } catch (err) {
    next(err);
  }
}

export async function getShowSeatsInspector(req, res, next) {
  try {
    const data = await getAdminShowSeatInspector(req.params.showId);
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function postShow(req, res, next) {
  try {
    const show = await scheduleShow(req.body);
    recordAuditLog({
      actor: req.user,
      action: 'SHOW_SCHEDULE',
      targetType: 'Show',
      targetId: show._id,
      summary: `Scheduled show (${show.city} · ${show.format} · ${show.totalSeats} seats)`,
    });
    res.status(201).json({ success: true, show });
  } catch (err) {
    next(err);
  }
}

export async function postBulkShows(req, res, next) {
  try {
    const result = await bulkScheduleShows(req.body);
    recordAuditLog({
      actor: req.user,
      action: 'SHOW_BULK_SCHEDULE',
      targetType: 'Show',
      targetId: req.body.eventId,
      summary: `Bulk scheduled ${result.createdCount} show(s), skipped ${result.skippedCount} conflict(s)`,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function postCancelShow(req, res, next) {
  try {
    const result = await cancelShowByAdmin({
      showId: req.params.showId,
      reason: req.body?.reason,
      io: req.app.get('io'),
    });
    recordAuditLog({
      actor: req.user,
      action: 'SHOW_CANCEL',
      targetType: 'Show',
      targetId: result.showId,
      summary: `Cancelled show — ${result.refundedBookingsCount} booking(s) refunded (₹${result.totalRefundedAmount})`,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function patchToggleSeatBlock(req, res, next) {
  try {
    const result = await toggleShowSeatBlock({
      showId: req.params.showId,
      seatIds: req.body?.seatIds,
      block: req.body?.block !== false,
      io: req.app.get('io'),
    });
    recordAuditLog({
      actor: req.user,
      action: result.status === 'blocked' ? 'SEAT_BLOCK' : 'SEAT_UNBLOCK',
      targetType: 'Show',
      targetId: result.showId,
      summary: `${result.status === 'blocked' ? 'Blocked' : 'Released'} seats [${result.seatIds.join(', ')}]`,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function getBookings(req, res, next) {
  try {
    const analytics = await getBookingsAndAnalytics({ month: req.query.month });
    res.status(200).json({ success: true, ...analytics });
  } catch (err) {
    next(err);
  }
}

export async function exportBookingsCsv(req, res, next) {
  try {
    const { filename, csv } = await generateMonthlyBookingsCsv({
      month: req.query.month,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(`\uFEFF${csv}`);
  } catch (err) {
    next(err);
  }
}

export async function purgeCache(req, res, next) {
  try {
    const clearedKeys = await invalidateEventsCache();
    recordAuditLog({
      actor: req.user,
      action: 'CACHE_PURGE',
      targetType: 'Redis',
      summary: `Purged ${clearedKeys} cached event key(s)`,
    });
    res.status(200).json({
      success: true,
      clearedKeys,
      message: `Cleared ${clearedKeys} cached event key(s)`,
    });
  } catch (err) {
    next(err);
  }
}

export async function getSystemHealth(req, res, next) {
  try {
    const health = await getAdminSystemHealth({ io: req.app.get('io') });
    res.status(200).json({ success: true, health });
  } catch (err) {
    next(err);
  }
}

export async function getStaffList(req, res, next) {
  try {
    const staff = await listStaffAccounts({ venueId: req.query.venueId });
    res.status(200).json({ success: true, staff });
  } catch (err) {
    next(err);
  }
}

export async function postCreateStaff(req, res, next) {
  try {
    const staff = await createStaffAccount({
      name: req.body.name,
      email: req.body.email,
      password: req.body.password,
      assignedVenueId: req.body.assignedVenueId,
      gateLabel: req.body.gateLabel,
      createdByAdminId: req.user.id,
    });
    recordAuditLog({
      actor: req.user,
      action: 'STAFF_CREATE',
      targetType: 'User',
      targetId: staff.id,
      summary: `Provisioned Gate Staff ${staff.name} (${staff.email}) at ${staff.assignedVenue?.name || 'Venue'}`,
    });
    res.status(201).json({ success: true, staff });
  } catch (err) {
    next(err);
  }
}

export async function patchStaff(req, res, next) {
  try {
    const staff = await updateStaffAccount(req.params.id, {
      name: req.body.name,
      assignedVenueId: req.body.assignedVenueId,
      gateLabel: req.body.gateLabel,
      isActive: req.body.isActive,
    });
    recordAuditLog({
      actor: req.user,
      action: 'STAFF_UPDATE',
      targetType: 'User',
      targetId: staff.id,
      summary: `Updated Staff ${staff.name} -> ${staff.assignedVenue?.name || 'Venue'} (${staff.gateLabel})`,
    });
    res.status(200).json({ success: true, staff });
  } catch (err) {
    next(err);
  }
}

export async function patchStaffPassword(req, res, next) {
  try {
    const result = await resetStaffPassword(req.params.id, req.body.password);
    recordAuditLog({
      actor: req.user,
      action: 'STAFF_PASSWORD_RESET',
      targetType: 'User',
      targetId: req.params.id,
      summary: `Reset password for Staff ${result.name}`,
    });
    res.status(200).json({
      success: true,
      message: `Password reset for ${result.name}`,
    });
  } catch (err) {
    next(err);
  }
}

export async function patchStaffStatus(req, res, next) {
  try {
    const staff = await updateStaffAccountStatus(req.params.id, req.body.isActive);
    recordAuditLog({
      actor: req.user,
      action: 'STAFF_STATUS',
      targetType: 'User',
      targetId: staff.id,
      summary: `${staff.isActive ? 'Activated' : 'Deactivated'} Staff ${staff.name}`,
    });
    res.status(200).json({ success: true, staff });
  } catch (err) {
    next(err);
  }
}

export async function getStaffScans(req, res, next) {
  try {
    const report = await getStaffDailyScanReport({
      date: req.query.date,
      venueId: req.query.venueId,
    });
    res.status(200).json({ success: true, ...report });
  } catch (err) {
    next(err);
  }
}

export async function getPromos(_req, res, next) {
  try {
    const promos = await listPromoCodes();
    res.status(200).json({ success: true, promos });
  } catch (err) {
    next(err);
  }
}

export async function postPromo(req, res, next) {
  try {
    const promo = await createPromoCode(req.body);
    recordAuditLog({
      actor: req.user,
      action: 'PROMO_CREATE',
      targetType: 'PromoCode',
      targetId: promo._id,
      summary: `Created promo code ${promo.code}`,
    });
    res.status(201).json({ success: true, promo });
  } catch (err) {
    next(err);
  }
}

export async function patchPromo(req, res, next) {
  try {
    const promo = await updatePromoCode(req.params.id, req.body);
    res.status(200).json({ success: true, promo });
  } catch (err) {
    next(err);
  }
}

export async function getAdminSnacks(_req, res, next) {
  try {
    const snacks = await listAllSnacks();
    res.status(200).json({ success: true, snacks });
  } catch (err) {
    next(err);
  }
}

export async function postAdminSnack(req, res, next) {
  try {
    const snack = await createSnackItem(req.body);
    recordAuditLog({
      actor: req.user,
      action: 'SNACK_CREATE',
      targetType: 'SnackItem',
      targetId: snack._id,
      summary: `Added F&B item "${snack.name}" (₹${snack.price})`,
    });
    res.status(201).json({ success: true, snack });
  } catch (err) {
    next(err);
  }
}

export async function patchAdminSnack(req, res, next) {
  try {
    const snack = await updateSnackItem(req.params.id, req.body);
    res.status(200).json({ success: true, snack });
  } catch (err) {
    next(err);
  }
}

export async function getSupportTickets(req, res, next) {
  try {
    const tickets = await listAdminSupportTickets({ status: req.query?.status || 'all' });
    res.status(200).json({ success: true, tickets });
  } catch (err) {
    next(err);
  }
}

export async function patchResolveSupportTicket(req, res, next) {
  try {
    const { ticket, walletBalance } = await resolveSupportTicket({
      ticketId: req.params.id,
      status: req.body?.status,
      adminNote: req.body?.adminNote,
      goodwillCreditAmount: req.body?.goodwillCreditAmount,
      adminUser: req.user,
    });
    recordAuditLog({
      actor: req.user,
      action: 'SUPPORT_RESOLVE',
      targetType: 'SupportTicket',
      targetId: ticket.ticketCode,
      summary: `Support ${ticket.ticketCode} -> ${ticket.status}${
        ticket.goodwillCreditAmount > 0 ? ` (₹${ticket.goodwillCreditAmount} goodwill credit)` : ''
      }`,
    });
    res.status(200).json({ success: true, ticket, walletBalance });
  } catch (err) {
    next(err);
  }
}

export async function getCorporateRequests(req, res, next) {
  try {
    const requests = await listAdminCorporateRequests({ status: req.query?.status || 'all' });
    res.status(200).json({ success: true, requests });
  } catch (err) {
    next(err);
  }
}

export async function patchReviewCorporateRequest(req, res, next) {
  try {
    const requestDoc = await reviewCorporateRequest({
      requestId: req.params.id,
      status: req.body?.status,
      quotedAmount: req.body?.quotedAmount,
      adminNote: req.body?.adminNote,
      adminUser: req.user,
    });
    recordAuditLog({
      actor: req.user,
      action: 'CORPORATE_REVIEW',
      targetType: 'CorporateRequest',
      targetId: requestDoc.requestCode,
      summary: `Corporate ${requestDoc.requestCode} (${requestDoc.companyName}) -> ${requestDoc.status}`,
    });
    res.status(200).json({ success: true, corporateRequest: requestDoc });
  } catch (err) {
    next(err);
  }
}
