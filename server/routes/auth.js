import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import User from '../models/User.js';
import { optionalAuth, requireDb } from '../middleware/auth.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Try again later.' },
});

function signAuthReply(user) {
  if (!process.env.JWT_SECRET) {
    const err = new Error('JWT_SECRET is not configured in server/.env');
    err.status = 503;
    throw err;
  }
  const token = jwt.sign(
    { id: String(user._id), name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
  return {
    token,
    user: { id: String(user._id), name: user.name, email: user.email },
  };
}

router.post('/register', authLimiter, requireDb, async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || name.length > 80 || !email.includes('@') || password.length < 6) {
    return res.status(400).json({ error: 'Valid name, email, and 6+ character password required' });
  }
  if (await User.findOne({ email })) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash });
  res.status(201).json(signAuthReply(user));
});

router.post('/login', authLimiter, requireDb, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  res.json(signAuthReply(user));
});

// Returns { user } if valid token is supplied, or { user: null } cleanly for unauthenticated visits
router.get('/me', optionalAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
