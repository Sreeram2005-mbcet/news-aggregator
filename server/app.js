const path = require('path');
const express = require('express');
const { NewsService } = require('./services/newsService');
const { SummarizationEngine } = require('./services/ai/summarizer');
const { ArticleChatEngine } = require('./services/ai/chat');
const { notFound, errorHandler } = require('./middleware/error');

/** App factory: all dependencies injected so tests can swap the store/provider. */
function createApp({ config, store, newsService, summarizer }) {
  const news = newsService || new NewsService(config);
  const sum = summarizer || new SummarizationEngine({ latencyMs: config.aiLatencyMs });
  const chat = new ArticleChatEngine({ summarizer: sum });

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, db: store.kind, provider: news.provider.name }));
  app.use('/api', require('./routes/articles')({ news, store }));
  app.use('/api', require('./routes/library')({ news, store }));
  app.use('/api', require('./routes/ai')({ news, store, summarizer: sum, chat }));

  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
