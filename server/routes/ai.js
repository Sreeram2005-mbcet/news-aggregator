const express = require('express');
const { requireUser } = require('../middleware/user');
const { HttpError } = require('../errors');
const { resolveArticle } = require('./resolveArticle');
const { analyze } = require('../services/ai/insights');
const { ArticleChatEngine } = require('../services/ai/chat');

const ID_RE = /^[a-f0-9]{16}$/;

module.exports = function aiRouter({ news, store, summarizer, chat }) {
  const router = express.Router();
  router.use(requireUser);

  const load = async (req) => {
    const id = req.params.id;
    if (!ID_RE.test(id)) throw new HttpError(400, 'Invalid article id');
    return resolveArticle({ news, store }, req.userId, id);
  };

  // Summarization Engine: 3-bullet summary
  router.post('/articles/:id/summary', async (req, res, next) => {
    try { res.json(await summarizer.summarize(await load(req))); } catch (e) { next(e); }
  });

  // Extra feature #1: chat with the article
  router.post('/articles/:id/chat', async (req, res, next) => {
    try {
      const q = req.body?.question;
      if (typeof q !== 'string' || !q.trim()) throw new HttpError(400, '"question" is required');
      if (q.length > ArticleChatEngine.MAX_QUESTION) throw new HttpError(400, `"question" must be at most ${ArticleChatEngine.MAX_QUESTION} characters`);
      res.json(await chat.ask(await load(req), q));
    } catch (e) { next(e); }
  });

  // Extra feature #2: sentiment / keywords / entities
  router.get('/articles/:id/insights', async (req, res, next) => {
    try { res.json(analyze(await load(req))); } catch (e) { next(e); }
  });

  return router;
};
