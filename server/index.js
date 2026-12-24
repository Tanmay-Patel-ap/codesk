import './env.js';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { connectDb, isDbReady } from './db.js';
import authRoutes from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import runRoutes from './routes/run.js';
import registerProjectSockets from './sockets/project.js';

const app = express();
const PORT = process.env.PORT || 3001;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(cors({ origin: CLIENT_URL }));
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

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_URL } });
const roomManager = registerProjectSockets(io);

app.set('io', io);
app.set('roomManager', roomManager);

try {
  await connectDb();
} catch (err) {
  console.error('[db] Connection failed:', err.message);
}

// Express 5 passes bind errors (like EADDRINUSE) to the listen callback
server.listen(PORT, (err) => {
  if (err) {
    console.error(`Failed to start server on port ${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`Server is listening on port ${PORT}`);
});
