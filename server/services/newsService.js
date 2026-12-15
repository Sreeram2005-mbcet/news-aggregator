const { HttpError } = require('../errors');
const { sanitizeList } = require('./normalize');
const createGNews = require('./providers/gnews');
const createNewsApi = require('./providers/newsapi');
const createMock = require('./providers/mock');

const MAX_PAGE = 50;
const MAX_INDEX = 3000; // cap of the in-memory id -> article index

/** Picks the live provider from config; falls back to mock when no API key is present. */
function selectProvider(config) {
  if (config.newsProvider === 'gnews' && config.gnewsKey) return createGNews({ apiKey: config.gnewsKey });
  if (config.newsProvider === 'newsapi' && config.newsApiKey) return createNewsApi({ apiKey: config.newsApiKey });
  return createMock();
}

class NewsService {
  constructor(config, provider = selectProvider(config)) {
    this.config = config;
    this.provider = provider;
    this.fallback = createMock();
    this.pageCache = new Map(); // key -> { at, value }
    this.index = new Map();     // article id -> article (needed by summarizer / chat)
  }

  validate({ category = 'all', page = 1 }) {
    if (!this.config.categories[category]) {
      throw new HttpError(400, `Unknown category "${category}". Use one of: ${Object.keys(this.config.categories).join(', ')}`);
    }
    const p = Number(page);
    if (!Number.isInteger(p) || p < 1 || p > MAX_PAGE) throw new HttpError(400, `"page" must be an integer between 1 and ${MAX_PAGE}`);
    return { category, page: p };
  }

  remember(articles) {
    for (const a of articles) {
      this.index.delete(a.id); // refresh insertion order (simple LRU)
      this.index.set(a.id, a);
    }
    while (this.index.size > MAX_INDEX) this.index.delete(this.index.keys().next().value);
  }

  getArticleById(id) {
    return this.index.get(id) || null;
  }

  /** Aggregation pipeline: fetch -> normalize -> sanitize -> cache -> respond. */
  async getFeed(query) {
    const { category, page } = this.validate(query);
    const pageSize = this.config.pageSize;
    const key = `${this.provider.name}:${category}:${page}:${pageSize}`;

    const cached = this.pageCache.get(key);
    if (cached && Date.now() - cached.at < this.config.cacheTtlMs) {
      this.remember(cached.value.articles); // keep ids resolvable for AI endpoints
      return cached.value;
    }

    const topic = this.config.categories[category][this.provider.name] || 'general';
    let notice = null;
    let providerName = this.provider.name;
    let result;
    try {
      result = await this.provider.fetchPage({ topic, category, page, pageSize });
    } catch (err) {
      if (this.provider.name === 'mock') throw new HttpError(502, 'News provider failed');
      console.warn(`[news] ${this.provider.name} failed (${err.message}); serving demo articles`);
      notice = `Live provider unavailable (${err.message}). Showing demo articles.`;
      providerName = 'mock';
      result = await this.fallback.fetchPage({ topic, category, page, pageSize });
    }

    const articles = sanitizeList(result.articles);
    this.remember(articles);
    const value = { articles, page, hasMore: result.hasMore, category, provider: providerName, notice };
    if (!notice) this.pageCache.set(key, { at: Date.now(), value });
    return value;
  }
}

module.exports = { NewsService, selectProvider };
