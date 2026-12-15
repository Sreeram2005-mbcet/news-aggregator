const test = require('node:test');
const assert = require('node:assert/strict');
const createGNews = require('../server/services/providers/gnews');
const createNewsApi = require('../server/services/providers/newsapi');
const { NewsService } = require('../server/services/newsService');
const { sanitizeList } = require('../server/services/normalize');

const fakeFetch = (json, ok = true, status = 200) => async () => ({ ok, status, json: async () => json });

test('GNews and NewsAPI schemas normalize to the same unified model', async () => {
  const g = await createGNews({ apiKey: 'k', fetchImpl: fakeFetch({ totalArticles: 1, articles: [{
    title: 'Chip <b>launch</b>', description: 'A chip was launched.', content: 'A chip was launched. More detail follows... [900 chars]',
    url: 'https://a.test/1', image: 'https://a.test/1.jpg', publishedAt: '2026-12-01T10:00:00Z', source: { name: 'A', url: 'https://a.test' },
  }] }) }).fetchPage({ topic: 'technology', category: 'tech', page: 1, pageSize: 10 });

  const n = await createNewsApi({ apiKey: 'k', fetchImpl: fakeFetch({ status: 'ok', totalResults: 2, articles: [
    { title: 'Rates held', description: 'Bank holds rates.', content: 'Bank holds rates. Analysts agree [+1500 chars]', url: 'https://b.test/2', urlToImage: null, publishedAt: '2026-12-02T10:00:00Z', source: { id: null, name: 'B' } },
    { title: '[Removed]', description: '[Removed]', content: null, url: 'https://removed.com', urlToImage: null, publishedAt: '2026-12-02T10:00:00Z', source: { name: '[Removed]' } },
  ] }) }).fetchPage({ topic: 'business', category: 'finance', page: 1, pageSize: 10 });

  const keys = Object.keys(g.articles[0]).sort();
  assert.deepEqual(Object.keys(n.articles[0]).sort(), keys);
  assert.equal(g.articles[0].title, 'Chip launch');
  assert.ok(!/chars\]/.test(g.articles[0].body) && !/chars\]/.test(n.articles[0].body));
  assert.equal(sanitizeList(n.articles).length, 1); // [Removed] dropped
});

test('service falls back to demo articles when the live provider throws', async () => {
  const broken = { name: 'gnews', fetchPage: async () => { throw new Error('quota exceeded'); } };
  const svc = new NewsService({ ...require('../server/config'), pageSize: 10 }, broken);
  const feed = await svc.getFeed({ category: 'tech', page: 1 });
  assert.equal(feed.provider, 'mock');
  assert.match(feed.notice, /quota exceeded/);
  assert.equal(feed.articles.length, 10);
});
