import { Router } from 'express';
import { blockRolesIfAuthenticated } from '../auth/auth.middleware.js';
import {
  getEvent,
  getEvents,
  getEventShows,
  getSeatsForShow,
} from './events.controller.js';

const router = Router();

router.use(blockRolesIfAuthenticated('admin', 'staff'));

router.get('/', getEvents);
router.get('/shows/:showId/seats', getSeatsForShow);
router.get('/:id/shows', getEventShows);
router.get('/:id', getEvent);

export default router;
