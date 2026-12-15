const express = require('express');
const { requireUser } = require('../middleware/user');

module.exports = function articlesRouter({ news, store }) {
  const router = express.Router();

  router.get('/categories', (_req, res) => {
    res.json(Object.entries(news.config.categories).map(([key, v]) => ({ key, label: v.label })));
  });

  // Feed with server-side pagination (page) for infinite scroll. Each article is flagged with
  // `bookmarked` so the UI doesn't need to compute anything.
  router.get('/articles', requireUser, async (req, res, next) => {
    try {
      const feed = await news.getFeed({ category: req.query.category, page: req.query.page });
      const saved = new Set(await store.bookmarkIds(req.userId));
      res.json({ ...feed, articles: feed.articles.map((a) => ({ ...a, bookmarked: saved.has(a.id) })) });
    } catch (e) { next(e); }
  });

  return router;
};
