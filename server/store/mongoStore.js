const { MongoClient } = require('mongodb');

/**
 * MongoDB persistence for user-specific reading history and bookmarks.
 * Each document is a user-scoped JSON object that holds a snapshot of the unified article so
 * saved items remain readable even after they fall out of the live news feed.
 *
 *  history:   { userId, articleId, article, viewedAt, viewCount }
 *  bookmarks: { userId, articleId, article, savedAt }
 */
async function createMongoStore({ mongoUri, mongoDb }) {
  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 3000 });
  await client.connect();
  const db = client.db(mongoDb);
  const history = db.collection('history');
  const bookmarks = db.collection('bookmarks');

  await Promise.all([
    history.createIndex({ userId: 1, articleId: 1 }, { unique: true }),
    history.createIndex({ userId: 1, viewedAt: -1 }),
    bookmarks.createIndex({ userId: 1, articleId: 1 }, { unique: true }),
    bookmarks.createIndex({ userId: 1, savedAt: -1 }),
  ]);

  const strip = ({ _id, ...rest }) => rest;

  return {
    kind: 'mongodb',

    async addHistory(userId, article) {
      await history.updateOne(
        { userId, articleId: article.id },
        { $set: { article, viewedAt: new Date() }, $inc: { viewCount: 1 }, $setOnInsert: { userId, articleId: article.id } },
        { upsert: true }
      );
    },
    async listHistory(userId, limit = 50) {
      return (await history.find({ userId }).sort({ viewedAt: -1 }).limit(limit).toArray()).map(strip);
    },
    async removeHistory(userId, articleId) {
      const r = await history.deleteOne({ userId, articleId });
      return r.deletedCount > 0;
    },
    async clearHistory(userId) {
      const r = await history.deleteMany({ userId });
      return r.deletedCount;
    },

    async addBookmark(userId, article) {
      // $setOnInsert keeps the operation idempotent (double-click safe).
      await bookmarks.updateOne(
        { userId, articleId: article.id },
        { $setOnInsert: { userId, articleId: article.id, article, savedAt: new Date() } },
        { upsert: true }
      );
    },
    async removeBookmark(userId, articleId) {
      const r = await bookmarks.deleteOne({ userId, articleId });
      return r.deletedCount > 0;
    },
    async listBookmarks(userId, limit = 100) {
      return (await bookmarks.find({ userId }).sort({ savedAt: -1 }).limit(limit).toArray()).map(strip);
    },
    async bookmarkIds(userId) {
      return (await bookmarks.find({ userId }, { projection: { articleId: 1 } }).toArray()).map((d) => d.articleId);
    },
    /** Looks up a saved article snapshot (used by AI endpoints after a restart). */
    async findArticle(userId, articleId) {
      const doc = (await bookmarks.findOne({ userId, articleId })) || (await history.findOne({ userId, articleId }));
      return doc ? doc.article : null;
    },
    async close() { await client.close(); },
  };
}

module.exports = { createMongoStore };
