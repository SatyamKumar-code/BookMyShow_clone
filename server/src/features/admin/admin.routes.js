import { Router } from 'express';
import { requireRole, verifyJWT } from '../auth/auth.middleware.js';
import {
  getBookings,
  getEvents,
  getShows,
  getShowSeatsInspector,
  getStaffList,
  getStaffScans,
  getVenues,
  patchStaff,
  patchStaffPassword,
  patchStaffStatus,
  postCreateStaff,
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

router.get('/staff', getStaffList);
router.post('/staff', postCreateStaff);
router.patch('/staff/:id', patchStaff);
router.patch('/staff/:id/password', patchStaffPassword);
router.patch('/staff/:id/status', patchStaffStatus);
router.get('/staff-scans', getStaffScans);

export default router;
