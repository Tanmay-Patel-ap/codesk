import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { CodeRunner } from '../services/CodeRunner.js';

const router = Router();
const runner = new CodeRunner();

// Cap execution requests per IP so a single user cannot exhaust Judge0 quota
const runLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many run requests. Please wait a minute.' },
});

router.post('/run', runLimiter, async (req, res) => {
  try {
    const result = await runner.execute(req.body ?? {});
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Execution failed' });
  }
});

export default router;
