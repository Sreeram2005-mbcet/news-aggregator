/** In-memory implementation with the same interface as the Mongo store (demo / tests). */
function createMemoryStore() {
  const users = new Map(); // userId -> { history: Map, bookmarks: Map }
  const bucket = (userId) => {
    if (!users.has(userId)) users.set(userId, { history: new Map(), bookmarks: new Map() });
    return users.get(userId);
  };
  const sortDesc = (arr, key) => arr.sort((a, b) => b[key] - a[key]);

  return {
    kind: 'memory',
    async addHistory(userId, article) {
      const { history } = bucket(userId);
      const prev = history.get(article.id);
      history.set(article.id, { userId, articleId: article.id, article, viewedAt: new Date(), viewCount: (prev?.viewCount || 0) + 1 });
    },
    async listHistory(userId, limit = 50) {
      return sortDesc([...bucket(userId).history.values()], 'viewedAt').slice(0, limit);
    },
    async removeHistory(userId, articleId) { return bucket(userId).history.delete(articleId); },
    async clearHistory(userId) {
      const b = bucket(userId); const n = b.history.size; b.history.clear(); return n;
    },
    async addBookmark(userId, article) {
      const { bookmarks } = bucket(userId);
      if (!bookmarks.has(article.id)) bookmarks.set(article.id, { userId, articleId: article.id, article, savedAt: new Date() });
    },
    async removeBookmark(userId, articleId) { return bucket(userId).bookmarks.delete(articleId); },
    async listBookmarks(userId, limit = 100) {
      return sortDesc([...bucket(userId).bookmarks.values()], 'savedAt').slice(0, limit);
    },
    async bookmarkIds(userId) { return [...bucket(userId).bookmarks.keys()]; },
    async findArticle(userId, articleId) {
      const b = bucket(userId);
      return (b.bookmarks.get(articleId) || b.history.get(articleId))?.article || null;
    },
    async close() {},
  };
}

module.exports = { createMemoryStore };
