import {
  getEventById,
  getShowSeats,
  getShowsForEvent,
  listEvents,
} from './events.service.js';

export async function getEvents(req, res, next) {
  try {
    const { city, category, genre, language, search } = req.query;
    const { events, cacheHit } = await listEvents({
      city,
      category,
      genre,
      language,
      search,
    });
    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    res.status(200).json({ success: true, cacheHit, events });
  } catch (err) {
    next(err);
  }
}

export async function getEvent(req, res, next) {
  try {
    const { event, cacheHit } = await getEventById(req.params.id);
    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    res.status(200).json({ success: true, cacheHit, event });
  } catch (err) {
    next(err);
  }
}

export async function getEventShows(req, res, next) {
  try {
    const { city, date, language, format } = req.query;
    const data = await getShowsForEvent(req.params.id, {
      city,
      date,
      language,
      format,
    });
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function getSeatsForShow(req, res, next) {
  try {
    const data = await getShowSeats(req.params.showId);
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}
