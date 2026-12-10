import {
  getMyScans,
  getOfflineGateManifest,
  getUpcomingSevenDaysSchedule,
  scanAndValidateTicket,
  syncOfflineGateScans,
} from './staff.service.js';
import {
  listVenueConcessionOrders,
  updateConcessionOrderStatus,
} from '../bookings/concessions.service.js';

export async function postScanTicket(req, res, next) {
  try {
    const result = await scanAndValidateTicket({
      qrPayload: req.body.qrPayload || req.body.bookingCode,
      scannerUser: req.user,
      seatsToCheckIn: req.body.seatsToCheckIn,
      checkInCount: req.body.checkInCount,
      previewOnly: Boolean(req.body.previewOnly),
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function getStaffMyScans(req, res, next) {
  try {
    const data = await getMyScans({
      user: req.user,
      date: req.query.date,
    });
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function getUpcomingSevenDays(req, res, next) {
  try {
    const data = await getUpcomingSevenDaysSchedule({
      user: req.user,
      venueId: req.query.venueId,
    });
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function getStaffShowManifest(req, res, next) {
  try {
    const manifest = await getOfflineGateManifest({
      showId: req.params.showId,
      scannerUser: req.user,
    });
    res.status(200).json({ success: true, manifest });
  } catch (err) {
    next(err);
  }
}

export async function postSyncOfflineScans(req, res, next) {
  try {
    const summary = await syncOfflineGateScans({
      scans: req.body?.scans,
      scannerUser: req.user,
    });
    res.status(200).json({ success: true, ...summary });
  } catch (err) {
    next(err);
  }
}

export async function getStaffConcessions(req, res, next) {
  try {
    const orders = await listVenueConcessionOrders({
      user: req.user,
      status: req.query.status || 'all',
    });
    res.status(200).json({ success: true, orders });
  } catch (err) {
    next(err);
  }
}

export async function patchStaffConcessionStatus(req, res, next) {
  try {
    const order = await updateConcessionOrderStatus({
      orderId: req.params.id,
      nextStatus: req.body?.status,
      staffUser: req.user,
    });
    res.status(200).json({ success: true, order });
  } catch (err) {
    next(err);
  }
}
