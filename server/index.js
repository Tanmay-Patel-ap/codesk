import './env.js';
import express from 'express';
import cors from 'cors';
import { connectDb, isDbReady } from './db.js';
import authRoutes from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import runRoutes from './routes/run.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '2mb' }));

app.get('/api/status', (req, res) => {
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
app.use((err, req, res, _next) => {
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

try {
  await connectDb();
} catch (err) {
  console.error('[db] Connection failed:', err.message);
}

// Express 5 passes bind errors (like EADDRINUSE) to the listen callback
app.listen(PORT, (err) => {
  if (err) {
    console.error(`Failed to start server on port ${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`Server is listening on port ${PORT}`);
});
