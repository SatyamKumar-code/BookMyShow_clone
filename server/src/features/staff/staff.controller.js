import {
  getMyScans,
  getUpcomingSevenDaysSchedule,
  scanAndValidateTicket,
} from './staff.service.js';

export async function postScanTicket(req, res, next) {
  try {
    const result = await scanAndValidateTicket({
      qrPayload: req.body.qrPayload || req.body.bookingCode,
      scannerUser: req.user,
      seatsToCheckIn: req.body.seatsToCheckIn,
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
