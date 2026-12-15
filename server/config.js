require('dotenv').config();

const int = (v, d) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : d;
};

const config = {
  port: int(process.env.PORT, 3000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  mongoDb: process.env.MONGODB_DB || 'news_aggregator',
  strictDb: String(process.env.STRICT_DB).toLowerCase() === 'true',
  newsProvider: (process.env.NEWS_PROVIDER || 'gnews').toLowerCase(),
  gnewsKey: process.env.GNEWS_API_KEY || '',
  newsApiKey: process.env.NEWSAPI_KEY || '',
  pageSize: Math.min(int(process.env.PAGE_SIZE, 10), 20),
  aiLatencyMs: Number.isFinite(parseInt(process.env.AI_LATENCY_MS, 10)) ? parseInt(process.env.AI_LATENCY_MS, 10) : 700,
  cacheTtlMs: int(process.env.CACHE_TTL_SECONDS, 300) * 1000,
};

// The single source of truth for categories (tab name -> provider-specific topic).
config.categories = {
  all:     { label: 'Top',     gnews: 'general',    newsapi: 'general' },
  tech:    { label: 'Tech',    gnews: 'technology', newsapi: 'technology' },
  finance: { label: 'Finance', gnews: 'business',   newsapi: 'business' },
  global:  { label: 'Global',  gnews: 'world',      newsapi: 'general' },
  sports:  { label: 'Sports',  gnews: 'sports',     newsapi: 'sports' },
};

module.exports = config;
