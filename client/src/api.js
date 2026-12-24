export const SERVER_URL = import.meta.env.VITE_SERVER_URL || '';

export async function api(path, { body, ...opts } = {}) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${SERVER_URL}/api${path}`, {
    ...opts,
    headers: { ...headers, ...opts.headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}
