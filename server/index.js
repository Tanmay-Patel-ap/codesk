import './env.js';
import express from 'express';
import runRoutes from './routes/run.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json({ limit: '200kb' }));

app.get('/api/status', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running perfectly!' });
});

app.use('/api', runRoutes);

// Return JSON errors (e.g. malformed JSON or >200kb body) instead of HTML traces
app.use((err, req, res, _next) => {
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

// Express 5 passes bind errors (like EADDRINUSE) to the listen callback
app.listen(PORT, (err) => {
  if (err) {
    console.error(`Failed to start server on port ${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`Server is listening on port ${PORT}`);
});
