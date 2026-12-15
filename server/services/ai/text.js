// Shared NLP helpers for the simulated AI engines (no external dependencies).

const STOPWORDS = new Set((
  'a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its itself just me more most my no nor not now of off on once only or other our out over own same she should so some such than that the their theirs them then there these they this those through to too under until up us very was we were what when where which while who whom why will with would you your said says say will new one two according'
).split(' '));

const normalizeSpace = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/** Sentence splitter tolerant of common abbreviations. */
function splitSentences(text) {
  const protectedText = normalizeSpace(text)
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|U\.S|U\.K)\./g, '$1<dot>');
  return protectedText
    .split(/(?<=[.!?])\s+(?=["'“(]?[A-Z0-9])/)
    .map((s) => s.replace(/<dot>/g, '.').trim())
    .filter(Boolean);
}

/** Very light stemmer — enough to match "launches"/"launched"/"launching". */
function stem(w) {
  return w.replace(/(ing|edly|ed|es|s)$/i, (m, _g, off) => (off >= 3 ? '' : m));
}

function tokenize(text, { keepStopwords = false } = {}) {
  return (String(text || '').toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) || [])
    .filter((w) => w.length > 1 && (keepStopwords || !STOPWORDS.has(w)))
    .map(stem);
}

function termFrequency(tokens) {
  const tf = new Map();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  return tf;
}

function truncateAtWord(s, max) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max).replace(/\s+\S*$/, '');
  return `${cut}…`;
}

module.exports = { STOPWORDS, splitSentences, tokenize, termFrequency, truncateAtWord, normalizeSpace, stem };
