const { buildArticle } = require('../normalize');

// NewsAPI: https://newsapi.org/docs/endpoints/top-headlines
module.exports = function createNewsApiProvider({ apiKey, fetchImpl = fetch }) {
  return {
    name: 'newsapi',
    async fetchPage({ topic, category, page, pageSize }) {
      const params = new URLSearchParams({
        category: topic, country: 'us', pageSize: String(pageSize), page: String(page),
      });
      const res = await fetchImpl(`https://newsapi.org/v2/top-headlines?${params}`, {
        headers: { 'X-Api-Key': apiKey },
      });
      const json = await res.json();
      if (!res.ok || json.status === 'error') throw new Error(`NewsAPI error: ${json.message || res.status}`);
      const raw = json.articles || [];
      return {
        articles: raw.map((a) => buildArticle({
          title: a.title, description: a.description, content: a.content, url: a.url,
          imageUrl: a.urlToImage, sourceName: a.source?.name, sourceUrl: '',
          publishedAt: a.publishedAt, category,
        })),
        hasMore: raw.length === pageSize && page * pageSize < (json.totalResults ?? Infinity),
      };
    },
  };
};
