export const SERVER_URL = import.meta.env.VITE_SERVER_URL || '';

export async function api(path, { body, ...opts } = {}) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${SERVER_URL}/api${path}`, {
      ...opts,
      headers: { ...headers, ...opts.headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Unable to reach server. Please check your connection.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token && !path.startsWith('/auth/')) {
      localStorage.removeItem('token');
      throw new Error('Session expired. Please sign in again.');
    }
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}
