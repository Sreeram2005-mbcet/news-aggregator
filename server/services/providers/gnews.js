const { buildArticle } = require('../normalize');

// GNews: https://gnews.io/docs/v4#top-headlines-endpoint
module.exports = function createGNewsProvider({ apiKey, fetchImpl = fetch }) {
  return {
    name: 'gnews',
    async fetchPage({ topic, category, page, pageSize }) {
      const params = new URLSearchParams({
        category: topic, lang: 'en', max: String(pageSize), page: String(page), apikey: apiKey,
      });
      const res = await fetchImpl(`https://gnews.io/api/v4/top-headlines?${params}`);
      if (!res.ok) throw new Error(`GNews responded ${res.status}`);
      const json = await res.json();
      const raw = json.articles || [];
      return {
        articles: raw.map((a) => buildArticle({
          title: a.title, description: a.description, content: a.content, url: a.url,
          imageUrl: a.image, sourceName: a.source?.name, sourceUrl: a.source?.url,
          publishedAt: a.publishedAt, category,
        })),
        hasMore: raw.length === pageSize && page * pageSize < (json.totalArticles ?? Infinity),
      };
    },
  };
};
