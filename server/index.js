import './env.js';
import http from 'node:http';
import { Server } from 'socket.io';
import { connectDb } from './db.js';
import { createApp, parseCorsOrigins } from './app.js';
import registerProjectSockets from './sockets/project.js';

const PORT = process.env.PORT || 3001;

const app = createApp();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: parseCorsOrigins() } });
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
