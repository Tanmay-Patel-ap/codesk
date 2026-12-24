import dotenv from 'dotenv';

// Loaded as the very first import in server/index.js so ESM-hoisted modules see .env vars
dotenv.config({ path: new URL('./.env', import.meta.url) });
