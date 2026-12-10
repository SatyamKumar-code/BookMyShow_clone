import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import {
  connectRedis,
  disconnectRedis,
  redisPubClient,
  redisSubClient,
} from './config/redis.js';
import { createApp } from './app.js';
import { registerBookingSocketHandlers } from './features/bookings/bookings.socket.js';
import { startLockCleanupJob } from './jobs/lockCleanup.js';
import { startReminderJob } from './jobs/reminderJob.js';

async function bootstrap() {
  const app = createApp();
  const httpServer = http.createServer(app);

  const allowedOrigins = env.clientUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Connect MongoDB (log warning in Phase 1 if local Mongo isn't running yet)
  try {
    await connectDB();
  } catch (err) {
    console.warn('[Startup] MongoDB unavailable, continuing in degraded mode:', err.message);
  }

  // Connect Redis & bind Socket.io Redis Adapter for cross-instance sync
  const redisReady = await connectRedis();
  if (redisReady) {
    io.adapter(createAdapter(redisPubClient, redisSubClient));
    console.log(`[Socket.io] Redis adapter attached (${env.instanceId})`);
  } else {
    console.warn('[Socket.io] Running with default in-memory adapter (Redis unavailable)');
  }

  // Expose io on app for controllers/services in later phases
  app.set('io', io);
  registerBookingSocketHandlers(io);
  const cleanupTimer = startLockCleanupJob(io);
  const stopReminderJob = startReminderJob();

  io.on('connection', (socket) => {
    console.log(`[Socket.io:${env.instanceId}] Client connected: ${socket.id}`);

    socket.on('disconnect', (reason) => {
      console.log(`[Socket.io:${env.instanceId}] Client disconnected: ${socket.id} (${reason})`);
    });
  });

  httpServer.listen(env.port, () => {
    console.log(
      `[Server:${env.instanceId}] Listening on port ${env.port} (${env.nodeEnv})`
    );
  });

  const shutdown = async (signal) => {
    console.log(`[Server:${env.instanceId}] ${signal} received, shutting down gracefully...`);
    clearInterval(cleanupTimer);
    stopReminderJob();
    io.close();
    httpServer.close(async () => {
      await disconnectRedis();
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap();
