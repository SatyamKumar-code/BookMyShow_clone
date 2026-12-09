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

export function createApp() {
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

  app.use(express.json({ limit: '1mb' }));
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

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
