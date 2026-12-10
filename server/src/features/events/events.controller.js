import {
  getEventById,
  getEventInterestedStatus,
  getEventReleaseNotifyStatus,
  getEventReviews,
  getPersonalizedRecommendations,
  getShowSeats,
  getShowsForEvent,
  joinShowWaitlist,
  listEvents,
  submitEventReview,
  toggleEventInterested,
  toggleEventReleaseNotify,
  toggleFollowVenue,
} from './events.service.js';

export async function getEvents(req, res, next) {
  try {
    const { city, category, genre, language, format, releaseStatus, search } = req.query;
    const { events, cacheHit } = await listEvents({
      city,
      category,
      genre,
      language,
      format,
      releaseStatus,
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

export async function getReviews(req, res, next) {
  try {
    const data = await getEventReviews(req.params.id);
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function postReview(req, res, next) {
  try {
    const review = await submitEventReview({
      eventId: req.params.id,
      user: req.user,
      rating: req.body.rating,
      comment: req.body.comment,
    });
    res.status(201).json({ success: true, review });
  } catch (err) {
    next(err);
  }
}

export async function postJoinWaitlist(req, res, next) {
  try {
    const entry = await joinShowWaitlist({
      showId: req.params.showId,
      user: req.user,
      seatsWanted: req.body.seatsWanted,
    });
    res.status(201).json({
      success: true,
      entry,
      message: 'Added to waitlist! We will email you if seats open up.',
    });
  } catch (err) {
    next(err);
  }
}

export async function getInterestedStatus(req, res, next) {
  try {
    const data = await getEventInterestedStatus({
      eventId: req.params.id,
      userId: req.user.id,
    });
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function postToggleInterested(req, res, next) {
  try {
    const data = await toggleEventInterested({
      eventId: req.params.id,
      userId: req.user.id,
    });
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function getReleaseNotifyStatus(req, res, next) {
  try {
    const data = await getEventReleaseNotifyStatus({
      eventId: req.params.id,
      userId: req.user.id,
    });
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function postToggleReleaseNotify(req, res, next) {
  try {
    const data = await toggleEventReleaseNotify({
      eventId: req.params.id,
      userId: req.user.id,
    });
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function postToggleFollowVenue(req, res, next) {
  try {
    const data = await toggleFollowVenue({
      venueId: req.params.venueId,
      userId: req.user.id,
    });
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}

export async function getRecommendedEvents(req, res, next) {
  try {
    const data = await getPersonalizedRecommendations({
      userId: req.user.id,
      city: req.query?.city,
    });
    res.status(200).json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
}
