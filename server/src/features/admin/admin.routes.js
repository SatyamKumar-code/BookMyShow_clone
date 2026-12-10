import { Router } from 'express';
import { requireRole, verifyJWT } from '../auth/auth.middleware.js';
import {
  exportBookingsCsv,
  getAdminSnacks,
  getAuditLogs,
  getBookings,
  getCorporateRequests,
  getEvents,
  getPromos,
  getShows,
  getShowSeatsInspector,
  getStaffList,
  getStaffScans,
  getSupportTickets,
  getSystemHealth,
  getVenues,
  patchAdminSnack,
  patchPromo,
  patchResolveSupportTicket,
  patchReviewCorporateRequest,
  patchStaff,
  patchStaffPassword,
  patchStaffStatus,
  patchToggleSeatBlock,
  postAdminSnack,
  postBulkShows,
  postCancelShow,
  postCreateStaff,
  postEvent,
  postPromo,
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
router.post('/shows/bulk', postBulkShows);
router.post('/shows', postShow);
router.post('/shows/:showId/cancel', postCancelShow);
router.patch('/shows/:showId/seats/block', patchToggleSeatBlock);

router.get('/bookings', getBookings);
router.get('/bookings/export', exportBookingsCsv);
router.get('/audit-logs', getAuditLogs);
router.post('/cache/purge', purgeCache);
router.get('/system-health', getSystemHealth);

router.get('/staff', getStaffList);
router.post('/staff', postCreateStaff);
router.patch('/staff/:id', patchStaff);
router.patch('/staff/:id/password', patchStaffPassword);
router.patch('/staff/:id/status', patchStaffStatus);
router.get('/staff-scans', getStaffScans);

router.get('/promos', getPromos);
router.post('/promos', postPromo);
router.patch('/promos/:id', patchPromo);

router.get('/snacks', getAdminSnacks);
router.post('/snacks', postAdminSnack);
router.patch('/snacks/:id', patchAdminSnack);

router.get('/support', getSupportTickets);
router.patch('/support/:id/resolve', patchResolveSupportTicket);

router.get('/corporate-requests', getCorporateRequests);
router.patch('/corporate-requests/:id', patchReviewCorporateRequest);

export default router;
