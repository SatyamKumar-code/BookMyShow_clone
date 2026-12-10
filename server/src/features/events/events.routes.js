import { Router } from 'express';
import {
  blockRolesIfAuthenticated,
  requireRole,
  verifyJWT,
} from '../auth/auth.middleware.js';
import {
  getEvent,
  getEvents,
  getEventShows,
  getInterestedStatus,
  getRecommendedEvents,
  getReleaseNotifyStatus,
  getReviews,
  getSeatsForShow,
  postJoinWaitlist,
  postReview,
  postToggleFollowVenue,
  postToggleInterested,
  postToggleReleaseNotify,
} from './events.controller.js';

const router = Router();

router.use(blockRolesIfAuthenticated('admin', 'staff'));

router.get('/', getEvents);
router.get('/recommended', verifyJWT, requireRole('user'), getRecommendedEvents);
router.post('/venues/:venueId/follow', verifyJWT, requireRole('user'), postToggleFollowVenue);
router.get('/shows/:showId/seats', getSeatsForShow);
router.post('/shows/:showId/waitlist', verifyJWT, requireRole('user'), postJoinWaitlist);
router.get('/:id/shows', getEventShows);
router.get('/:id/reviews', getReviews);
router.post('/:id/reviews', verifyJWT, requireRole('user'), postReview);
router.get('/:id/interested', verifyJWT, requireRole('user'), getInterestedStatus);
router.post('/:id/interested', verifyJWT, requireRole('user'), postToggleInterested);
router.get('/:id/notify-release', verifyJWT, requireRole('user'), getReleaseNotifyStatus);
router.post('/:id/notify-release', verifyJWT, requireRole('user'), postToggleReleaseNotify);
router.get('/:id', getEvent);

export default router;
