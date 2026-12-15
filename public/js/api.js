// Thin API client. All business logic lives on the server; this only transports data.
function getUserId() {
  const KEY = 'digest.userId';
  try {
    let id = localStorage.getItem(KEY);
    if (!id) { id = crypto.randomUUID(); localStorage.setItem(KEY, id); }
    return id;
  } catch {
    return (getUserId.fallback ||= crypto.randomUUID());
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'X-User-Id': getUserId(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error */ }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  categories: () => request('/categories'),
  feed: (category, page) => request(`/articles?category=${encodeURIComponent(category)}&page=${page}`),
  bookmarks: () => request('/bookmarks'),
  history: () => request('/history'),
  addBookmark: (id) => request(`/bookmarks/${id}`, { method: 'PUT' }),
  removeBookmark: (id) => request(`/bookmarks/${id}`, { method: 'DELETE' }),
  addHistory: (id) => request(`/history/${id}`, { method: 'PUT' }),
  removeHistory: (id) => request(`/history/${id}`, { method: 'DELETE' }),
  clearHistory: () => request('/history', { method: 'DELETE' }),
  summarize: (id) => request(`/articles/${id}/summary`, { method: 'POST' }),
  ask: (id, question) => request(`/articles/${id}/chat`, { method: 'POST', body: { question } }),
  insights: (id) => request(`/articles/${id}/insights`),
};
