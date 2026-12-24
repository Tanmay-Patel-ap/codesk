import express from 'express';
import cors from 'cors';
import { isDbReady } from './db.js';
import authRoutes from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import runRoutes from './routes/run.js';

export function parseCorsOrigins(raw = process.env.CLIENT_URL || 'http://localhost:5173') {
  const list = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length === 1 ? list[0] : list;
}

export function createApp({ io = null, roomManager = null } = {}) {
  const app = express();

  // Required behind Render/Railway reverse proxies so express-rate-limit sees real client IPs
  app.set('trust proxy', 1);
  app.use(cors({ origin: parseCorsOrigins() }));
  app.use(express.json({ limit: '2mb' }));

  if (io) app.set('io', io);
  if (roomManager) app.set('roomManager', roomManager);

  app.get('/api/status', (_req, res) => {
    res.json({
      status: 'ok',
      db: isDbReady(),
      message: 'Server is running perfectly!',
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api', runRoutes);

  // Return JSON errors (e.g. malformed JSON or oversized payload) instead of HTML traces
  app.use((err, _req, res, _next) => {
    res.status(err.status || 500).json({ error: err.message || 'Server error' });
  });

  return app;
}
