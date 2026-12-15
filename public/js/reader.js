import { h, timeAgo } from './dom.js';
import { api } from './api.js';

/**
 * Reading-mode modal: article body, Bookmark / Add to History, Summarize, insights chips and
 * the "Ask this article" chat (extra features).
 */
export function createReader({ onBookmark, onHistory, onSummarize, toast }) {
  const dlg = document.getElementById('reader');
  const root = document.getElementById('readerBody');
  document.getElementById('readerClose').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // backdrop click

  const state = { article: null, inHistory: false };

  function open(article, { inHistory = false } = {}) {
    state.article = article; state.inHistory = inHistory;
    render();
    if (!dlg.open) dlg.showModal();
    dlg.querySelector('.reader-scroll').scrollTop = 0;
    loadInsights(article);
  }

  function setBookmarked(id, on) {
    if (state.article?.id !== id) return;
    state.article.bookmarked = on;
    const b = root.querySelector('[data-role="reader-bookmark"]');
    if (b) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Saved' : 'Bookmark'; }
  }

  function setInHistory(id, on) {
    if (state.article?.id !== id) return;
    state.inHistory = on;
    const b = root.querySelector('[data-role="reader-history"]');
    if (b) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'In history' : 'Add to history'; }
  }

  function render() {
    const a = state.article;
    const summaryBox = h('div', { class: 'summary', hidden: true });
    const sumBtn = h('button', { class: 'btn primary', type: 'button', text: 'Summarize' });
    sumBtn.addEventListener('click', async () => {
      sumBtn.disabled = true; sumBtn.textContent = 'Summarizing…';
      try {
        const s = await onSummarize(a);
        summaryBox.replaceChildren(h('h3', { text: 'Summary in 3 points' }), h('ul', {}, s.bullets.map((b) => h('li', { text: b }))));
        summaryBox.hidden = false; sumBtn.remove();
      } catch { sumBtn.disabled = false; sumBtn.textContent = 'Summarize'; }
    });

    root.replaceChildren(
      h('div', { class: 'meta' },
        h('span', { class: 'chip', text: a.source.name }), h('span', { text: a.category }),
        h('time', { datetime: a.publishedAt, text: timeAgo(a.publishedAt) }), h('span', { text: `${a.readingTimeMin} min read` })),
      h('h2', { class: 'r-title', id: 'readerTitle', text: a.title }),
      h('div', { class: 'r-actions' },
        h('button', { class: 'btn mark', type: 'button', 'data-role': 'reader-bookmark', 'aria-pressed': String(!!a.bookmarked), text: a.bookmarked ? 'Saved' : 'Bookmark', onClick: () => onBookmark(a) }),
        h('button', { class: 'btn mark', type: 'button', 'data-role': 'reader-history', 'aria-pressed': String(state.inHistory), text: state.inHistory ? 'In history' : 'Add to history', onClick: () => onHistory(a, !state.inHistory) }),
        sumBtn,
        a.url ? h('a', { class: 'btn', href: a.url, target: '_blank', rel: 'noopener noreferrer', text: 'Original article' }) : null),
      summaryBox,
      h('div', { class: 'insights', id: 'insights' }),
      a.imageUrl ? h('img', { class: 'r-hero', src: a.imageUrl, alt: '', referrerpolicy: 'no-referrer', onError: (e) => e.target.remove() }) : null,
      h('div', { class: 'r-body' }, a.paragraphs.map((p) => h('p', { text: p }))),
      askPanel(a));
  }

  async function loadInsights(article) {
    try {
      const ins = await api.insights(article.id);
      if (state.article?.id !== article.id) return; // user moved on
      const box = root.querySelector('#insights');
      if (!box) return;
      box.replaceChildren(
        h('span', { class: `tag ${ins.sentiment.label}`, text: `Tone: ${ins.sentiment.label}` }),
        ...ins.keywords.slice(0, 5).map((k) => h('span', { class: 'tag', text: k.term })));
    } catch { /* insights are optional */ }
  }

  function askPanel(article) {
    const log = h('div', { class: 'chat-log', 'aria-live': 'polite' });
    const suggest = h('div', { class: 'suggest' });
    const input = h('input', { type: 'text', maxlength: '500', placeholder: 'Ask about this article…', 'aria-label': 'Question about this article' });
    const send = h('button', { class: 'btn primary', type: 'submit', text: 'Ask' });

    async function ask(q) {
      q = q.trim();
      if (!q) return;
      log.append(h('div', { class: 'msg user', text: q }));
      input.value = ''; send.disabled = true;
      try {
        const r = await api.ask(article.id, q);
        log.append(h('div', { class: 'msg bot', text: r.answer }));
        suggest.replaceChildren(...r.suggestions.map((s) => h('button', { type: 'button', text: s, onClick: () => ask(s) })));
      } catch (e) {
        log.append(h('div', { class: 'msg bot', text: e.message }));
      } finally { send.disabled = false; log.lastElementChild?.scrollIntoView({ block: 'nearest' }); }
    }

    ['Give me the key points', 'Who published this?', 'How long will it take to read?']
      .forEach((s) => suggest.append(h('button', { type: 'button', text: s, onClick: () => ask(s) })));
    const form = h('form', { class: 'ask-form', onSubmit: (e) => { e.preventDefault(); ask(input.value); } }, input, send);
    return h('section', { class: 'ask' }, h('h3', { text: 'Ask this article' }), log, suggest, form);
  }

  return { open, setBookmarked, setInHistory };
}
