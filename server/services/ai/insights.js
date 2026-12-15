const { tokenize, termFrequency, normalizeSpace } = require('./text');
const { wordCount } = require('../normalize');

/**
 * Feature #2 — "Article insights": tone/sentiment, top keywords and key people/organisations.
 * Lexicon-based, deterministic, no network calls.
 */
const POSITIVE = new Set('win won wins victory record growth gain gains rally rallies strong success successful praise welcome breakthrough boost improve improves improved surge rise rises benefit benefits secure secures clinch commanding dramatic constructive launch launches unveil unveils expand expands partnership agree agreement'.split(' '));
const NEGATIVE = new Set('loss lose lost crisis warn warns warning fall falls fell drop drops decline slump scrutiny concern condemn tension tensions risk risks threat injury injuries fail fails failure attack ban fraud deteriorate deteriorat volatility volatile cautious cautioned slowing disrupt disruptions'.split(' '));

function sentimentOf(tokens) {
  let pos = 0; let neg = 0;
  for (const t of tokens) {
    if (POSITIVE.has(t)) pos++;
    if (NEGATIVE.has(t)) neg++;
  }
  const total = pos + neg;
  const score = total === 0 ? 0 : (pos - neg) / total;
  const label = score > 0.2 ? 'positive' : score < -0.2 ? 'negative' : 'neutral';
  return { label, score: Number(score.toFixed(2)), positiveHits: pos, negativeHits: neg };
}

function topKeywords(text, n = 6) {
  // Group stems back to the most common surface form for readable output.
  const surface = new Map();
  (text.toLowerCase().match(/[a-z]{4,}/g) || []).forEach((w) => {
    const key = tokenize(w)[0];
    if (!key) return;
    const m = surface.get(key) || new Map();
    m.set(w, (m.get(w) || 0) + 1);
    surface.set(key, m);
  });
  const tf = termFrequency(tokenize(text));
  return [...tf.entries()]
    .filter(([k, c]) => c >= 2 && surface.has(k))
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, c]) => ({ term: [...surface.get(k).entries()].sort((a, b) => b[1] - a[1])[0][0], count: c }));
}

function entities(text, n = 5) {
  const counts = new Map();
  // Capitalised word sequences that are not sentence starters only.
  const re = /(?<![.!?]\s)(?<!^)\b([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,2})\b/g;
  let m;
  while ((m = re.exec(text))) {
    const e = m[1];
    if (e.length < 3) continue;
    counts.set(e, (counts.get(e) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));
}

function analyze(article) {
  const text = normalizeSpace(`${article.title}. ${article.body}`);
  return {
    articleId: article.id,
    sentiment: sentimentOf(tokenize(text)),
    keywords: topKeywords(text),
    entities: entities(text),
    wordCount: wordCount(article.body),
    readingTimeMin: article.readingTimeMin,
  };
}

module.exports = { analyze, sentimentOf };
