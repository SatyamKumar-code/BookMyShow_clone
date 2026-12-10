import { Router } from 'express';
import {
  getOrSetCache,
  invalidateUserNotificationsCache,
  userNotificationsCacheKey,
} from '../../config/cache.js';
import { verifyJWT } from '../auth/auth.middleware.js';
import { Notification } from './notification.model.js';

const router = Router();

router.use(verifyJWT);

router.get('/', async (req, res, next) => {
  try {
    const { data } = await getOrSetCache({
      key: userNotificationsCacheKey(req.user.id),
      ttlSeconds: 60,
      jitterSeconds: 20,
      loader: async () => {
        const [notifications, unreadCount] = await Promise.all([
          Notification.find({ userId: req.user.id })
            .sort({ createdAt: -1 })
            .limit(20)
            .lean(),
          Notification.countDocuments({ userId: req.user.id, isRead: false }),
        ]);
        return { notifications, unreadCount };
      },
    });

    res.status(200).json({
      success: true,
      notifications: data.notifications,
      unreadCount: data.unreadCount,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', async (req, res, next) => {
  try {
    await Notification.updateMany(
      { userId: req.user.id, isRead: false },
      { $set: { isRead: true } }
    );
    await invalidateUserNotificationsCache(req.user.id);
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    await Notification.updateOne(
      { _id: req.params.id, userId: req.user.id },
      { $set: { isRead: true } }
    );
    await invalidateUserNotificationsCache(req.user.id);
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
