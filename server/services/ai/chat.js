const { splitSentences, tokenize, termFrequency, truncateAtWord } = require('./text');

const MAX_QUESTION = 500;

/**
 * Feature #1 — "Ask the article": a lightweight conversational Q&A bot grounded ONLY in the
 * article text. Uses intent rules for common questions and keyword retrieval (overlap scoring
 * with a phrase bonus) for everything else. Answers always cite the sentences they came from.
 */
class ArticleChatEngine {
  constructor({ summarizer }) {
    this.summarizer = summarizer;
  }

  suggestions(article) {
    return ['Give me the key points', 'Who published this?', `What is this about?`, 'How long will it take to read?'].slice(0, 4);
  }

  async ask(article, rawQuestion) {
    const question = String(rawQuestion || '').trim();
    const q = question.toLowerCase();

    if (/^(hi|hello|hey|yo)\b/.test(q)) {
      return this.reply(article, `Hi! Ask me anything about "${truncateAtWord(article.title, 80)}" — I only answer from this article.`);
    }
    if (/\b(summar|tl;?dr|key points?|gist|main points?)/.test(q)) {
      const s = await this.summarizer.summarize(article);
      return this.reply(article, `Here are the key points:\n${s.bullets.map((b) => `• ${b}`).join('\n')}`, s.bullets);
    }
    if (/\b(who (wrote|published|reported)|source|publisher|from where)\b/.test(q)) {
      return this.reply(article, `This was reported by ${article.source.name}${article.source.url ? ` (${article.source.url})` : ''}.`);
    }
    if (/\b(when|what (date|time)|how old|published)\b/.test(q) && /\b(publish|post|written|report|date|when)\b/.test(q)) {
      return this.reply(article, `It was published on ${new Date(article.publishedAt).toUTCString()}.`);
    }
    if (/\b(how long|reading time|read time|minutes?)\b/.test(q)) {
      return this.reply(article, `About ${article.readingTimeMin} minute${article.readingTimeMin === 1 ? '' : 's'} to read.`);
    }
    if (/\b(what('?s| is) (this|it|the story|the article) (about)?|about\??$)/.test(q)) {
      return this.reply(article, article.description, [article.description]);
    }

    return this.retrieve(article, question);
  }

  retrieve(article, question) {
    const sentences = splitSentences(`${article.description} ${article.body}`);
    const unique = [...new Set(sentences)];
    const qTokens = tokenize(question);
    if (!qTokens.length) return this.reply(article, 'Could you rephrase that? I need a few keywords to look up.');

    const qSet = new Set(qTokens);
    const scored = unique.map((s, i) => {
      const toks = tokenize(s);
      const tf = termFrequency(toks);
      let score = 0;
      for (const t of qSet) if (tf.has(t)) score += 1 + Math.min(tf.get(t) - 1, 1) * 0.25;
      // phrase bonus: consecutive query words appearing together
      for (let k = 0; k < qTokens.length - 1; k++) if (s.toLowerCase().includes(`${qTokens[k]} ${qTokens[k + 1]}`)) score += 0.75;
      return { s, i, score: score / Math.sqrt(Math.max(toks.length, 5)) * 3 };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);

    if (!scored.length) {
      return this.reply(article, "I couldn't find that in this article. Try asking about the people, numbers or events it mentions.");
    }
    const top = scored.slice(0, 2).sort((a, b) => a.i - b.i).map((x) => x.s);
    return this.reply(article, top.join(' '), top);
  }

  reply(article, answer, citations = []) {
    return { answer, citations, suggestions: this.suggestions(article) };
  }
}

ArticleChatEngine.MAX_QUESTION = MAX_QUESTION;
module.exports = { ArticleChatEngine };
