import { $, esc, ICON, initials, hashHue } from './util.js';

/* ---------- safe image sources (only data: pictures, never remote URLs) ---------- */
export const safeImg = (s) => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s || '') ? s : '');

export function avatar(p, { size = 44, key } = {}) {
  const name = (p && p.displayName) || '?';
  const hue = hashHue(String(key || (p && p.uid) || name));
  const src = p && safeImg(p.pfp);
  const inner = src ? `<img src="${src}" alt="" draggable="false">` : `<span>${esc(initials(name))}</span>`;
  return `<span class="av" style="--s:${size}px;--h:${hue}">${inner}</span>`;
}

/* ---------- viewport: keep overlays above the keyboard, and the tab bar on the real bottom ---------- */
const isStandalone = () => window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
function safeInsets() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const out = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  probe.remove();
  return out;
}
// A line of numbers about the screen, shown in Me > About so layout problems can be described exactly.
export function layoutInfo() {
  const inset = safeInsets();
  return `screen ${screen.width}x${screen.height}, page ${window.innerWidth}x${window.innerHeight}, safe ${Math.round(inset.top)}/${Math.round(inset.bottom)}${isStandalone() ? ', home-screen app' : ', browser'}`;
}

export function trackViewport() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  const set = () => {
    root.style.setProperty('--vvh', `${vv ? vv.height : window.innerHeight}px`);
    root.style.setProperty('--vvtop', `${vv ? vv.offsetTop : 0}px`);
    // Some iPhones give a home-screen app a page that stops short of the real bottom edge.
    // The solid tab bar is painted into that gap (see html background), so only trim its own bottom padding.
    const portrait = window.innerHeight >= window.innerWidth;
    // Only when the page is drawn under the status bar (top inset > 0). With a normal status bar the page
    // simply starts below it, so screen.height - innerHeight is the status bar and not a gap.
    const underBar = isStandalone() && portrait && safeInsets().top > 0;
    const gap = underBar ? Math.round(screen.height - window.innerHeight) : 0;
    const keyboard = vv && vv.height < window.innerHeight - 120;
    if (gap >= 20 && gap <= 140 && !keyboard) {
      root.style.setProperty('--tab-pad-b', `${Math.max(8, Math.round(safeInsets().bottom) - gap)}px`);
    } else root.style.removeProperty('--tab-pad-b');
  };
  set();
  if (vv) { vv.addEventListener('resize', set); vv.addEventListener('scroll', set); }
  window.addEventListener('resize', set);
  window.addEventListener('orientationchange', () => setTimeout(set, 250));
}

/* ---------- full-screen photo ---------- */
export function openLightbox(src) {
  const url = safeImg(src); if (!url) return;
  const el = document.createElement('div');
  el.className = 'lightbox';
  el.innerHTML = `<img src="${url}" alt=""><button type="button" aria-label="Close">${ICON.close}</button>`;
  const kill = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 180); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') kill(); };
  el.addEventListener('click', kill);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
}

/* ---------- toast ---------- */
export function toast(message, { action, onAction, ms = 3200 } = {}) {
  const host = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(message)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const kill = () => { el.classList.remove('in'); setTimeout(() => el.remove(), 220); };
  if (action) el.querySelector('button').addEventListener('click', () => { kill(); if (onAction) onAction(); });
  setTimeout(kill, ms);
  return kill;
}

/* ---------- sheets ---------- */
const open = [];
export function openSheet({ title, html = '', tall = false, onMount, onClose }) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="scrim"></div>
    <section class="sheet${tall ? ' tall' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="grab"></div>
      <header class="sheet-head"><h2>${esc(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Close">${ICON.close}</button></header>
      <div class="sheet-body">${html}</div>
    </section>`;
  $('#sheets').appendChild(wrap);
  document.body.classList.add('sheet-open');
  let closed = false;
  const ctl = {
    el: wrap,
    body: wrap.querySelector('.sheet-body'),
    setTitle(t) { wrap.querySelector('h2').textContent = t; },
    close() {
      if (closed) return;
      closed = true;
      const i = open.indexOf(ctl); if (i >= 0) open.splice(i, 1);
      wrap.classList.remove('in');
      setTimeout(() => { wrap.remove(); if (!open.length) document.body.classList.remove('sheet-open'); }, 230);
      if (onClose) onClose();
    },
  };
  open.push(ctl);
  wrap.querySelector('.scrim').addEventListener('click', () => ctl.close());
  wrap.querySelector('[data-close]').addEventListener('click', () => ctl.close());
  requestAnimationFrame(() => wrap.classList.add('in'));
  if (onMount) onMount(ctl.body, ctl);
  return ctl;
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && open.length) open[open.length - 1].close();
});
export const closeAllSheets = () => [...open].forEach((s) => s.close());

export function confirmSheet({ title, message, confirm = 'Delete', danger = true }) {
  return new Promise((resolve) => {
    let answered = false;
    const done = (v) => { answered = true; resolve(v); };
    openSheet({
      title,
      html: `<p class="sheet-msg">${esc(message)}</p>
        <div class="btn-row"><button type="button" class="btn ghost" data-no>Cancel</button>
        <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(confirm)}</button></div>`,
      onMount(body, ctl) {
        body.querySelector('[data-no]').addEventListener('click', () => { done(false); ctl.close(); });
        body.querySelector('[data-yes]').addEventListener('click', () => { done(true); ctl.close(); });
      },
      onClose() { if (!answered) resolve(false); },
    });
  });
}

/* ---------- small form helpers ---------- */
export function setBusy(btn, busy, label) {
  if (!btn) return;
  btn.disabled = busy;
  btn.classList.toggle('busy', busy);
  if (label !== undefined) btn.textContent = label;
}

/* ---------- dev helpers (only surfaced to the dev account, see me.js) ---------- */
const ERR_KEY = 'crew.errlog';
export const recentErrors = () => { try { return JSON.parse(localStorage.getItem(ERR_KEY)) || []; } catch { return []; } };
export const clearErrors = () => { try { localStorage.removeItem(ERR_KEY); } catch { /* ignore */ } };
export function logError(m) {
  try {
    const list = recentErrors();
    list.push({ t: Date.now(), m: String(m).slice(0, 240) });
    localStorage.setItem(ERR_KEY, JSON.stringify(list.slice(-20)));
  } catch { /* ignore */ }
}
export function trackErrors() {
  window.addEventListener('error', (e) => logError(`${e.message} (${String(e.filename || '').split('/').pop()}:${e.lineno})`));
  window.addEventListener('unhandledrejection', (e) => logError(`Promise: ${(e.reason && (e.reason.code || e.reason.message)) || e.reason}`));
}
// Coloured bands for the safe areas, and a green line where the page really ends.
export function setGuides(on) {
  let el = document.getElementById('dev-guides');
  if (!on) { if (el) el.remove(); return; }
  if (el) return;
  el = document.createElement('div');
  el.id = 'dev-guides'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<i class="g-top"></i><i class="g-bot"></i><i class="g-start"></i><i class="g-end"></i>';
  document.body.appendChild(el);
}
