import mongoose from 'mongoose';

// Fail fast instead of buffering queries for 10s if MongoDB is not connected
mongoose.set('bufferCommands', false);

export const isDbReady = () => mongoose.connection.readyState === 1;

// Fallback for Windows/ISP networks where Node's c-ares SRV lookup returns ECONNREFUSED
async function resolveSrvUri(srvUri) {
  const parsed = new URL(srvUri);
  const host = parsed.hostname;
  const [srvRes, txtRes] = await Promise.all([
    fetch(`https://dns.google/resolve?name=_mongodb._tcp.${host}&type=SRV`, {
      signal: AbortSignal.timeout(5000),
    }).then((r) => r.json()),
    fetch(`https://dns.google/resolve?name=${host}&type=TXT`, {
      signal: AbortSignal.timeout(5000),
    }).then((r) => r.json()),
  ]);

  const hosts = (srvRes.Answer || []).map((a) => {
    const [, , port, target] = a.data.split(' ');
    return `${target.replace(/\.$/, '')}:${port}`;
  });
  if (!hosts.length) {
    throw new Error(`No SRV records found for ${host}`);
  }

  const params = new URLSearchParams();
  params.set('tls', 'true');
  for (const ans of txtRes.Answer || []) {
    const clean = ans.data.replace(/^"|"$/g, '');
    for (const [k, v] of new URLSearchParams(clean)) params.set(k, v);
  }
  for (const [k, v] of parsed.searchParams) params.set(k, v);

  const auth = parsed.username ? `${parsed.username}:${parsed.password}@` : '';
  return `mongodb://${auth}${hosts.join(',')}${parsed.pathname || '/'}?${params}`;
}

export async function connectDb(uri = process.env.MONGO_URI) {
  if (!uri) {
    console.log('[db] MONGO_URI not set in server/.env — auth and project persistence disabled');
    return false;
  }

  try {
    await mongoose.connect(uri);
  } catch (err) {
    if (err.code === 'ECONNREFUSED' && err.syscall === 'querySrv' && uri.startsWith('mongodb+srv://')) {
      const standardUri = await resolveSrvUri(uri);
      await mongoose.connect(standardUri);
    } else {
      throw err;
    }
  }

  console.log('[db] Connected to MongoDB');
  return true;
}
