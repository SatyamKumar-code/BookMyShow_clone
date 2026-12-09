import {
  createEvent,
  createVenue,
  deleteEvent,
  getAdminShowSeatInspector,
  getBookingsAndAnalytics,
  invalidateEventsCache,
  listAdminEvents,
  listAdminShows,
  listVenues,
  scheduleShow,
  updateEvent,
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
