import {
  createEvent,
  createStaffAccount,
  createVenue,
  deleteEvent,
  getAdminShowSeatInspector,
  getBookingsAndAnalytics,
  getStaffDailyScanReport,
  invalidateEventsCache,
  listAdminEvents,
  listAdminShows,
  listStaffAccounts,
  listVenues,
  resetStaffPassword,
  scheduleShow,
  updateEvent,
  updateStaffAccount,
  updateStaffAccountStatus,
} from './admin.service.js';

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
    res.status(201).json({ success: true, event });
  } catch (err) {
    next(err);
  }
}

export async function putEvent(req, res, next) {
  try {
    const event = await updateEvent(req.params.id, req.body);
    res.status(200).json({ success: true, event });
  } catch (err) {
    next(err);
  }
}

export async function removeEvent(req, res, next) {
  try {
    const event = await deleteEvent(req.params.id);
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
    res.status(201).json({ success: true, show });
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

export async function purgeCache(_req, res, next) {
  try {
    const clearedKeys = await invalidateEventsCache();
    res.status(200).json({
      success: true,
      clearedKeys,
      message: `Cleared ${clearedKeys} cached event key(s)`,
    });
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
    res.status(200).json({ success: true, staff });
  } catch (err) {
    next(err);
  }
}

export async function patchStaffPassword(req, res, next) {
  try {
    const result = await resetStaffPassword(req.params.id, req.body.password);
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
