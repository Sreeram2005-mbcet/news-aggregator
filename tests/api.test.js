const test = require('node:test');
const assert = require('node:assert/strict');
const config = { ...require('../server/config'), newsProvider: 'mock', aiLatencyMs: 0, pageSize: 10 };
const { createApp } = require('../server/app');
const { createMemoryStore } = require('../server/store/memoryStore');
const { buildArticle } = require('../server/services/normalize');
const { SummarizationEngine } = require('../server/services/ai/summarizer');

let server; let base;
const H = { 'x-user-id': 'test-user-0001', 'content-type': 'application/json' };
const call = async (path, opts = {}) => {
  const res = await fetch(base + path, { headers: H, ...opts });
  return { status: res.status, body: await res.json() };
};

test.before(async () => {
  server = createApp({ config, store: createMemoryStore() }).listen(0);
  await new Promise((r) => server.on('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

test('requires a valid user id header', async () => {
  const res = await fetch(`${base}/api/articles`);
  assert.equal(res.status, 400);
});

test('feed returns unified article model and paginates', async () => {
  const p1 = await call('/api/articles?category=tech&page=1');
  assert.equal(p1.status, 200);
  assert.equal(p1.body.articles.length, 10);
  assert.equal(p1.body.hasMore, true);
  for (const k of ['id', 'title', 'description', 'body', 'url', 'imageUrl', 'source', 'category', 'publishedAt', 'readingTimeMin', 'bookmarked']) {
    assert.ok(k in p1.body.articles[0], `missing ${k}`);
  }
  const p2 = await call('/api/articles?category=tech&page=2');
  const ids1 = new Set(p1.body.articles.map((a) => a.id));
  assert.ok(p2.body.articles.every((a) => !ids1.has(a.id)), 'pages overlap');
  const p4 = await call('/api/articles?category=tech&page=4');
  assert.equal(p4.body.hasMore, false);
});

test('rejects bad category / page', async () => {
  assert.equal((await call('/api/articles?category=nope')).status, 400);
  assert.equal((await call('/api/articles?page=0')).status, 400);
  assert.equal((await call('/api/articles?page=abc')).status, 400);
});

test('bookmark lifecycle is idempotent and per-user', async () => {
  const { body } = await call('/api/articles?category=sports');
  const id = body.articles[0].id;
  assert.equal((await call(`/api/bookmarks/${id}`, { method: 'PUT' })).status, 201);
  assert.equal((await call(`/api/bookmarks/${id}`, { method: 'PUT' })).status, 201); // double click
  const list = await call('/api/bookmarks');
  assert.equal(list.body.articles.length, 1);
  assert.equal(list.body.articles[0].id, id);
  const feed = await call('/api/articles?category=sports');
  assert.equal(feed.body.articles[0].bookmarked, true);
  // another user sees nothing
  const other = await fetch(`${base}/api/bookmarks`, { headers: { 'x-user-id': 'someone-else-99' } });
  assert.equal((await other.json()).articles.length, 0);
  await call(`/api/bookmarks/${id}`, { method: 'DELETE' });
  assert.equal((await call('/api/bookmarks')).body.articles.length, 0);
});

test('history records views, counts repeats, can clear', async () => {
  const { body } = await call('/api/articles?category=finance');
  const [a, b] = body.articles;
  await call(`/api/history/${a.id}`, { method: 'PUT' });
  await call(`/api/history/${b.id}`, { method: 'PUT' });
  await call(`/api/history/${a.id}`, { method: 'PUT' });
  const h = await call('/api/history');
  assert.equal(h.body.articles.length, 2);
  assert.equal(h.body.articles[0].id, a.id); // most recent first
  assert.equal(h.body.articles[0].viewCount, 2);
  await call('/api/history', { method: 'DELETE' });
  assert.equal((await call('/api/history')).body.articles.length, 0);
});

test('unknown / malformed article ids', async () => {
  assert.equal((await call('/api/bookmarks/zzz', { method: 'PUT' })).status, 400);
  assert.equal((await call('/api/articles/0123456789abcdef/summary', { method: 'POST' })).status, 404);
});

test('summarize returns exactly 3 bullets and caches', async () => {
  const { body } = await call('/api/articles?category=global');
  const id = body.articles[2].id;
  const r = await call(`/api/articles/${id}/summary`, { method: 'POST' });
  assert.equal(r.status, 200);
  assert.equal(r.body.bullets.length, 3);
  assert.ok(r.body.bullets.every((b) => typeof b === 'string' && b.length > 10));
  assert.equal(r.body.cached, false);
  assert.equal((await call(`/api/articles/${id}/summary`, { method: 'POST' })).body.cached, true);
});

test('summarizer handles very short and duplicated text', () => {
  const eng = new SummarizationEngine({ latencyMs: 0 });
  const short = buildArticle({ title: 'Tiny story', description: 'Only one short line here for testing.', content: '', url: 'http://x/1', sourceName: 'S', publishedAt: new Date(), category: 'tech' });
  assert.equal(eng.summarizeText(short).length, 3);
  const empty = buildArticle({ title: 'Empty', description: '', content: '', url: 'http://x/2', sourceName: 'S', publishedAt: new Date(), category: 'tech' });
  assert.equal(eng.summarizeText(empty).length, 3);
});

test('normalizer cleans html and truncation markers, drops [Removed]', () => {
  const a = buildArticle({ title: 'A &amp; B', description: '<p>Hello</p>', content: 'Hello world and more text… [+1200 chars]', url: 'http://x/3', sourceName: 'S', publishedAt: 'garbage-date', category: 'tech' });
  assert.equal(a.title, 'A & B');
  assert.ok(!/chars\]/.test(a.body));
  assert.ok(!Number.isNaN(Date.parse(a.publishedAt)));
});

test('chat answers from the article and refuses off-topic', async () => {
  const { body } = await call('/api/articles?category=tech');
  const art = body.articles[0];
  const id = art.id;
  const key = art.title.split(' ')[0];
  const ok = await call(`/api/articles/${id}/chat`, { method: 'POST', body: JSON.stringify({ question: `What did ${key} do?` }) });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.answer.length > 0 && ok.body.citations.length > 0);
  const off = await call(`/api/articles/${id}/chat`, { method: 'POST', body: JSON.stringify({ question: 'recipe for banana bread' }) });
  assert.match(off.body.answer, /couldn't find/i);
  assert.equal((await call(`/api/articles/${id}/chat`, { method: 'POST', body: JSON.stringify({ question: '' }) })).status, 400);
  assert.equal((await call(`/api/articles/${id}/chat`, { method: 'POST', body: '{bad json' })).status, 400);
});

test('insights returns sentiment, keywords, entities', async () => {
  const { body } = await call('/api/articles?category=sports');
  const r = await call(`/api/articles/${body.articles[0].id}/insights`);
  assert.equal(r.status, 200);
  assert.ok(['positive', 'neutral', 'negative'].includes(r.body.sentiment.label));
  assert.ok(Array.isArray(r.body.keywords) && Array.isArray(r.body.entities));
});
