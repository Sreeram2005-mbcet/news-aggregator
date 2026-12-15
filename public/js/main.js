import { api } from './api.js';
import { h, toast } from './dom.js';
import { createCard, setCardBookmarked } from './card.js';
import { createReader } from './reader.js';

const feedEl = document.getElementById('feed');
const statusEl = document.getElementById('status');
const tabsEl = document.getElementById('categoryTabs');
const noticeEl = document.getElementById('notice');
const viewHeader = document.getElementById('viewHeader');
const viewTitle = document.getElementById('viewTitle');
const clearBtn = document.getElementById('clearHistory');
const libButtons = [...document.querySelectorAll('.lib-btn')];

// ---- UI state ----
const state = { view: 'feed', category: 'all', page: 1, hasMore: true, loading: false, epoch: 0 };
const articles = new Map();      // id -> article (for opening the reader)
const historyIds = new Set();    // ids known to be in the user's history (for the reader's button)

const fail = (e) => toast(e.message || 'Something went wrong');

// ---- Actions (thin: server does the real work) ----
async function toggleBookmark(article) {
  const next = !article.bookmarked;
  apply(article.id, next);                       // optimistic
  try {
    await (next ? api.addBookmark(article.id) : api.removeBookmark(article.id));
    toast(next ? 'Saved to bookmarks' : 'Removed from bookmarks');
    if (state.view === 'bookmarks' && !next) document.querySelector(`.card[data-id="${article.id}"]`)?.remove();
    if (state.view === 'bookmarks' && !feedEl.children.length) renderEmpty('Nothing saved yet. Bookmark an article to find it here.');
  } catch (e) { apply(article.id, !next); fail(e); }
}
function apply(id, on) {
  const a = articles.get(id); if (a) a.bookmarked = on;
  setCardBookmarked(id, on); reader.setBookmarked(id, on);
}

async function setHistory(article, on) {
  try {
    await (on ? api.addHistory(article.id) : api.removeHistory(article.id));
    on ? historyIds.add(article.id) : historyIds.delete(article.id);
    reader.setInHistory(article.id, on);
    toast(on ? 'Added to history' : 'Removed from history');
    if (state.view === 'history' && !on) document.querySelector(`.card[data-id="${article.id}"]`)?.remove();
  } catch (e) { fail(e); }
}

const summarize = async (article) => {
  try { return await api.summarize(article.id); } catch (e) { fail(e); throw e; }
};

const reader = createReader({ onBookmark: toggleBookmark, onHistory: setHistory, onSummarize: summarize, toast });

async function openReader(article) {
  reader.open(article, { inHistory: historyIds.has(article.id) });
}

const handlers = { onOpen: openReader, onBookmark: toggleBookmark, onSummarize: summarize };

// ---- Rendering ----
function renderEmpty(msg) { feedEl.replaceChildren(h('p', { class: 'empty', text: msg })); }
function addCards(list) {
  const frag = document.createDocumentFragment();
  for (const a of list) { articles.set(a.id, a); frag.append(createCard(a, handlers)); }
  feedEl.append(frag);
}
const showSkeleton = () => feedEl.append(...[1, 2, 3].map(() => h('div', { class: 'skeleton', 'data-skeleton': '' })));
const clearSkeleton = () => feedEl.querySelectorAll('[data-skeleton]').forEach((n) => n.remove());

// ---- Infinite feed ----
async function loadMore() {
  if (state.view !== 'feed' || state.loading || !state.hasMore) return;
  state.loading = true;
  const epoch = state.epoch;
  if (state.page === 1) showSkeleton(); else statusEl.textContent = 'Loading more…';
  try {
    const data = await api.feed(state.category, state.page);
    if (epoch !== state.epoch) return;           // tab changed while loading
    clearSkeleton();
    if (data.notice) { noticeEl.textContent = data.notice; noticeEl.hidden = false; }
    addCards(data.articles);
    state.page += 1; state.hasMore = data.hasMore;
    statusEl.textContent = data.hasMore ? '' : (feedEl.children.length ? "You're all caught up." : '');
    if (!feedEl.children.length) renderEmpty('No articles found for this category right now.');
  } catch (e) {
    if (epoch !== state.epoch) return;
    clearSkeleton();
    statusEl.replaceChildren(h('span', { text: `${e.message} ` }), h('button', { class: 'text-btn', type: 'button', text: 'Try again', onClick: () => { statusEl.textContent = ''; loadMore(); } }));
  } finally {
    if (epoch === state.epoch) state.loading = false;
  }
}

const observer = new IntersectionObserver((entries) => { if (entries[0].isIntersecting) loadMore(); }, { rootMargin: '500px' });
observer.observe(document.getElementById('sentinel'));

// ---- Views ----
function resetFeed() {
  state.epoch += 1; state.loading = false; state.page = 1; state.hasMore = true;
  feedEl.replaceChildren(); statusEl.textContent = ''; noticeEl.hidden = true;
}

function selectCategory(key) {
  state.view = 'feed'; state.category = key;
  tabsEl.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.key === key)));
  libButtons.forEach((b) => b.setAttribute('aria-pressed', 'false'));
  viewHeader.hidden = true;
  resetFeed();
  window.scrollTo({ top: 0 });
  loadMore();
}

async function showLibrary(view) {
  state.view = view;
  tabsEl.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', 'false'));
  libButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  resetFeed();
  viewHeader.hidden = false;
  viewTitle.textContent = view === 'bookmarks' ? 'Saved articles' : 'Reading history';
  clearBtn.hidden = view !== 'history';
  window.scrollTo({ top: 0 });
  showSkeleton();
  try {
    const data = await (view === 'bookmarks' ? api.bookmarks() : api.history());
    if (state.view !== view) return;
    clearSkeleton();
    if (view === 'history') data.articles.forEach((a) => historyIds.add(a.id));
    if (!data.articles.length) return renderEmpty(view === 'bookmarks' ? 'Nothing saved yet. Bookmark an article to find it here.' : 'No reading history yet. Open an article and add it to your history.');
    addCards(data.articles);
  } catch (e) { clearSkeleton(); renderEmpty(e.message); }
}

libButtons.forEach((b) => b.addEventListener('click', () => (state.view === b.dataset.view ? selectCategory(state.category) : showLibrary(b.dataset.view))));
clearBtn.addEventListener('click', async () => {
  try { await api.clearHistory(); historyIds.clear(); renderEmpty('History cleared.'); toast('History cleared'); } catch (e) { fail(e); }
});

// ---- Boot ----
(async function init() {
  try {
    const cats = await api.categories();
    tabsEl.replaceChildren(...cats.map((c) => h('button', {
      class: 'tab', type: 'button', role: 'tab', 'data-key': c.key, 'aria-selected': 'false', text: c.label,
      onClick: () => selectCategory(c.key),
    })));
    selectCategory(cats[0].key);
  } catch (e) { statusEl.textContent = `Could not reach the server: ${e.message}`; }
})();
