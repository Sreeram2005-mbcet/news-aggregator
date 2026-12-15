const { HttpError } = require('../errors');

/**
 * Resolve an article id to its unified record: live feed index first, then the user's saved
 * snapshots (so bookmarks/history keep working after a server restart).
 */
async function resolveArticle({ news, store }, userId, id) {
  const article = news.getArticleById(id) || (await store.findArticle(userId, id));
  if (!article) throw new HttpError(404, 'Article not found or expired. Refresh the feed and try again.');
  return article;
}

module.exports = { resolveArticle };
