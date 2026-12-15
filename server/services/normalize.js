const crypto = require('crypto');
const { splitSentences } = require('./ai/text');

/**
 * Unified Article model returned to the frontend (all providers are mapped to this):
 * {
 *   id, title, description, body, paragraphs[], url, imageUrl,
 *   source: { name, url }, category, publishedAt (ISO), readingTimeMin
 * }
 */

const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, ' ');

// NewsAPI ends content with "[+1234 chars]"; GNews with "... [1234 chars]".
const stripTruncationMarker = (s) => s.replace(/\s*(\.{3}|…)?\s*\[\+?\d+\s*chars\]\s*$/i, '');

function cleanText(input) {
  return stripTruncationMarker(
    stripHtml(input)
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/\s+/g, ' ')
      .trim()
  );
}

const makeId = (url, title = '') =>
  crypto.createHash('sha1').update(url || title).digest('hex').slice(0, 16);

const wordCount = (s) => (s.match(/\S+/g) || []).length;

/** Provider APIs return truncated bodies; merge description + content without duplicating. */
function buildBody(description, content) {
  if (!content) return description;
  if (!description) return content;
  if (content.startsWith(description.slice(0, 60))) return content.length >= description.length ? content : description;
  return `${description}\n\n${content}`;
}

function toIso(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

/** Reading-mode paragraphs (server-side so the client only renders): groups of up to 3 sentences. */
function toParagraphs(body) {
  return body.split(/\n{2,}/).flatMap((chunk) => {
    const sentences = splitSentences(chunk);
    const out = [];
    for (let i = 0; i < sentences.length; i += 3) out.push(sentences.slice(i, i + 3).join(' '));
    return out;
  }).filter(Boolean);
}

/** Build a unified article from already-extracted raw fields. */
function buildArticle({ title, description, content, url, imageUrl, sourceName, sourceUrl, publishedAt, category }) {
  const cleanTitle = cleanText(title);
  const cleanDesc = cleanText(description);
  const cleanContent = cleanText(content);
  const body = buildBody(cleanDesc, cleanContent);
  return {
    id: makeId(url, cleanTitle),
    title: cleanTitle,
    description: cleanDesc || body.slice(0, 200),
    body,
    paragraphs: toParagraphs(body),
    url: url || '',
    imageUrl: imageUrl || null,
    source: { name: sourceName || 'Unknown', url: sourceUrl || '' },
    category,
    publishedAt: toIso(publishedAt),
    readingTimeMin: Math.max(1, Math.round(wordCount(body) / 220)),
  };
}

/** Drop unusable records (NewsAPI returns "[Removed]" placeholders) and de-duplicate by id. */
function sanitizeList(list) {
  const seen = new Set();
  return list.filter((a) => {
    if (!a.title || /\[removed\]/i.test(a.title) || !a.url) return false;
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });
}

module.exports = { cleanText, makeId, buildArticle, sanitizeList, wordCount };
