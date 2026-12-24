import jwt from 'jsonwebtoken';
import { isDbReady } from '../db.js';

export function requireDb(req, res, next) {
  if (!isDbReady()) {
    return res.status(503).json({
      error: 'Database is not connected. Set MONGO_URI in server/.env.',
    });
  }
  next();
}

export function auth(req, res, next) {
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ error: 'JWT_SECRET is not configured in server/.env' });
  }
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return res.status(401).json({ error: 'Login required' });
    req.user = jwt.verify(token, process.env.JWT_SECRET); // { id, name }
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export function optionalAuth(req, _res, next) {
  req.user = null;
  if (!process.env.JWT_SECRET) return next();
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (token) {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.user = { id: payload.id, name: payload.name };
    }
  } catch {}
  next();
}
