/** Tiny hyperscript helper — builds DOM with textContent only (no innerHTML => no XSS). */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
export function timeAgo(iso) {
  const diffSec = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const steps = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [unit, secs] of steps) if (Math.abs(diffSec) >= secs) return rtf.format(Math.round(diffSec / secs), unit);
  return 'just now';
}

let toastTimer;
/** Uses the Popover API (top layer) so toasts stay visible above the reader <dialog>. */
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } catch { /* older browsers: no toast */ }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { try { el.hidePopover(); } catch { /* already hidden */ } }, 2200);
}
