import { Router } from 'express';
import { requireRole, verifyJWT } from '../auth/auth.middleware.js';
import {
  getBookings,
  getEvents,
  getShows,
  getShowSeatsInspector,
  getVenues,
  postEvent,
  postShow,
  postVenue,
  purgeCache,
  putEvent,
  removeEvent,
} from './admin.controller.js';

const router = Router();

router.use(verifyJWT, requireRole('admin'));

router.get('/events', getEvents);
router.post('/events', postEvent);
router.put('/events/:id', putEvent);
router.delete('/events/:id', removeEvent);

router.get('/venues', getVenues);
router.post('/venues', postVenue);

router.get('/shows', getShows);
router.get('/shows/:showId/seats', getShowSeatsInspector);
router.post('/shows', postShow);

router.get('/bookings', getBookings);
router.post('/cache/purge', purgeCache);

export default router;
