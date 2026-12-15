const { splitSentences, tokenize, termFrequency, truncateAtWord } = require('./text');

const MODEL = 'sim-extractive-v1';
const BULLETS = 3;

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Simulated "AI" summarization engine.
 * Real request flow is mimicked (async call + latency + model metadata), but the condensing
 * itself is a deterministic extractive algorithm (TF scoring + title overlap + lead bias),
 * so no paid LLM is needed. Swap `summarizeText` for an LLM call to go live.
 */
class SummarizationEngine {
  constructor({ latencyMs = 700, sleep = defaultSleep } = {}) {
    this.latencyMs = latencyMs;
    this.sleep = sleep;
    this.cache = new Map(); // article id -> result
  }

  async summarize(article) {
    const cached = this.cache.get(article.id);
    if (cached) return { ...cached, cached: true };

    const started = Date.now();
    if (this.latencyMs > 0) await this.sleep(this.latencyMs + Math.floor(Math.random() * 400)); // simulated inference latency

    const bullets = this.summarizeText(article);
    const result = {
      articleId: article.id,
      bullets,
      model: MODEL,
      latencyMs: Date.now() - started,
      cached: false,
    };
    this.cache.set(article.id, result);
    return result;
  }

  /** Returns exactly 3 bullet strings. */
  summarizeText(article) {
    const text = [article.description, article.body].filter(Boolean).join(' ');
    // De-duplicate sentences (description is frequently repeated at the start of the body).
    const seen = new Set();
    let sentences = splitSentences(text).filter((s) => {
      const k = s.toLowerCase();
      if (seen.has(k) || s.length < 25) return false;
      seen.add(k);
      return true;
    });

    // Too little text: break sentences into clauses so we can still produce 3 points.
    if (sentences.length < BULLETS) {
      const clauses = sentences.flatMap((s) => s.split(/;\s+|,\s+(?:and|but|while|which)\s+/i)).map((s) => s.trim()).filter((s) => s.length >= 25);
      sentences = clauses.length > sentences.length ? clauses : sentences;
    }

    const titleTokens = new Set(tokenize(article.title));
    const tf = termFrequency(tokenize(text));
    const scored = sentences.map((s, i) => {
      const toks = tokenize(s);
      if (!toks.length) return { s, i, score: 0 };
      const freq = toks.reduce((sum, t) => sum + (tf.get(t) || 0), 0) / Math.sqrt(toks.length);
      const titleOverlap = toks.filter((t) => titleTokens.has(t)).length * 1.5;
      const lead = i === 0 ? 2 : i === 1 ? 1 : 0;
      const hasNumber = /\d/.test(s) ? 0.8 : 0;
      return { s, i, score: freq + titleOverlap + lead + hasNumber };
    });

    const picked = scored
      .sort((a, b) => b.score - a.score)
      .slice(0, BULLETS)
      .sort((a, b) => a.i - b.i) // restore reading order
      .map((x) => x.s);

    // Pad deterministically if the article is extremely short.
    const fillers = [
      `Topic: ${article.title}.`,
      `Reported by ${article.source?.name || 'an unnamed source'}${article.publishedAt ? ` on ${new Date(article.publishedAt).toDateString()}` : ''}.`,
      'Open the original article for complete details.',
    ];
    for (const f of fillers) if (picked.length < BULLETS && !picked.includes(f)) picked.push(f);

    return picked.map((b) => truncateAtWord(b, 220));
  }
}

module.exports = { SummarizationEngine, MODEL };
