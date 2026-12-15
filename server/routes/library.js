const express = require('express');
const { requireUser } = require('../middleware/user');
const { HttpError } = require('../errors');
const { resolveArticle } = require('./resolveArticle');

const ID_RE = /^[a-f0-9]{16}$/;

module.exports = function libraryRouter({ news, store }) {
  const router = express.Router();
  router.use(requireUser);

  const checkId = (id) => { if (!ID_RE.test(id)) throw new HttpError(400, 'Invalid article id'); return id; };
  const present = (docs, extra) => docs.map((d) => ({ ...d.article, ...extra(d) }));

  // ---- Bookmarks ----
  router.get('/bookmarks', async (req, res, next) => {
    try {
      const docs = await store.listBookmarks(req.userId);
      res.json({ articles: present(docs, (d) => ({ bookmarked: true, savedAt: d.savedAt })) });
    } catch (e) { next(e); }
  });

  router.put('/bookmarks/:id', async (req, res, next) => {
    try {
      const article = await resolveArticle({ news, store }, req.userId, checkId(req.params.id));
      await store.addBookmark(req.userId, article);
      res.status(201).json({ bookmarked: true, articleId: article.id });
    } catch (e) { next(e); }
  });

  router.delete('/bookmarks/:id', async (req, res, next) => {
    try {
      await store.removeBookmark(req.userId, checkId(req.params.id));
      res.json({ bookmarked: false, articleId: req.params.id });
    } catch (e) { next(e); }
  });

  // ---- Reading history ----
  router.get('/history', async (req, res, next) => {
    try {
      const [docs, saved] = await Promise.all([store.listHistory(req.userId), store.bookmarkIds(req.userId)]);
      const savedSet = new Set(saved);
      res.json({ articles: present(docs, (d) => ({ viewedAt: d.viewedAt, viewCount: d.viewCount, bookmarked: savedSet.has(d.articleId) })) });
    } catch (e) { next(e); }
  });

  router.put('/history/:id', async (req, res, next) => {
    try {
      const article = await resolveArticle({ news, store }, req.userId, checkId(req.params.id));
      await store.addHistory(req.userId, article);
      res.status(201).json({ recorded: true, articleId: article.id });
    } catch (e) { next(e); }
  });

  router.delete('/history/:id', async (req, res, next) => {
    try {
      const removed = await store.removeHistory(req.userId, checkId(req.params.id));
      res.json({ removed });
    } catch (e) { next(e); }
  });

  router.delete('/history', async (req, res, next) => {
    try {
      res.json({ removed: await store.clearHistory(req.userId) });
    } catch (e) { next(e); }
  });

  return router;
};
