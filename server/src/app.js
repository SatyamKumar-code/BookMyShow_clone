import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { getMongoStatus } from './config/db.js';
import { getRedisStatus } from './config/redis.js';
import { notFoundHandler, errorHandler } from './middlewares/errorHandler.js';
import authRoutes from './features/auth/auth.routes.js';
import adminRoutes from './features/admin/admin.routes.js';
import eventsRoutes from './features/events/events.routes.js';
import bookingsRoutes from './features/bookings/bookings.routes.js';
import notificationsRoutes from './features/notifications/notifications.routes.js';
import staffRoutes from './features/staff/staff.routes.js';
import supportRoutes from './features/support/support.routes.js';
import dns from "node:dns";

export function createApp() {

  dns.setServers([
    "8.8.8.8",
    "8.8.4.4"
  ])

  const app = express();

  // Trust Nginx / Render reverse proxy headers for cookies & rate-limiting IP
  app.set('trust proxy', 1);

  app.use(helmet());

  const allowedOrigins = env.clientUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS blocked for origin: ${origin}`));
      },
      credentials: true,
    })
  );

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  // Health & instance check endpoint (used by Nginx & Render)
  app.get('/api/health', (req, res) => {
    res.status(200).json({
      success: true,
      status: 'ok',
      instanceId: env.instanceId,
      environment: env.nodeEnv,
      mongo: getMongoStatus(),
      redis: getRedisStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // Feature routes
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/events', eventsRoutes);
  app.use('/api/bookings', bookingsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/support', supportRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
