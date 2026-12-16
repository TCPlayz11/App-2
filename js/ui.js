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

/* ---------- keep overlays above the iOS keyboard ---------- */
export function trackViewport() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  const set = () => {
    root.style.setProperty('--vvh', `${vv ? vv.height : window.innerHeight}px`);
    root.style.setProperty('--vvtop', `${vv ? vv.offsetTop : 0}px`);
  };
  set();
  if (vv) { vv.addEventListener('resize', set); vv.addEventListener('scroll', set); }
  window.addEventListener('orientationchange', () => setTimeout(set, 250));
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
