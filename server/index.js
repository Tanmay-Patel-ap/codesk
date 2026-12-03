import 'dotenv/config';
import express from 'express';

const app = express();
const PORT = process.env.PORT || 3001;

app.get('/api/status', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running perfectly!' });
});

// Express 5 passes bind errors (like EADDRINUSE) to the listen callback
app.listen(PORT, (err) => {
  if (err) {
    console.error(`Failed to start server on port ${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`Server is listening on port ${PORT}`);
});
