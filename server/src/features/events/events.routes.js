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
  getReviews,
  getSeatsForShow,
  postJoinWaitlist,
  postReview,
  postToggleInterested,
} from './events.controller.js';

const router = Router();

router.use(blockRolesIfAuthenticated('admin', 'staff'));

router.get('/', getEvents);
router.get('/shows/:showId/seats', getSeatsForShow);
router.post('/shows/:showId/waitlist', verifyJWT, requireRole('user'), postJoinWaitlist);
router.get('/:id/shows', getEventShows);
router.get('/:id/reviews', getReviews);
router.post('/:id/reviews', verifyJWT, requireRole('user'), postReview);
router.get('/:id/interested', verifyJWT, requireRole('user'), getInterestedStatus);
router.post('/:id/interested', verifyJWT, requireRole('user'), postToggleInterested);
router.get('/:id', getEvent);

export default router;
