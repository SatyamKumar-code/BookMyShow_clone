import { Router } from 'express';
import {
  getEvent,
  getEvents,
  getEventShows,
  getSeatsForShow,
} from './events.controller.js';

const router = Router();

router.get('/', getEvents);
router.get('/shows/:showId/seats', getSeatsForShow);
router.get('/:id/shows', getEventShows);
router.get('/:id', getEvent);

export default router;
