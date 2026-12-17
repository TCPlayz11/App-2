import * as B from './backend.js';
import { esc, ICON, $, $$ } from './util.js';
import { state, on, memoryImages, friendList } from './state.js';
import { avatar, safeImg, openSheet, confirmSheet, toast, setBusy, layoutInfo, recentErrors, clearErrors, setGuides } from './ui.js';
import { THEMES, themeVars, savedThemeId, applyTheme } from './themes.js';
import { photoToDataUrl } from './images.js';
import { openPinViewer, showMemory, renderMine, PIN_COLORS } from './posts.js';
import { VERSION } from './version.js';

/* =========================================================
   The "You" tab: your picture, pin, your pictures, then settings
   ========================================================= */
const GRID_MAX = 18;

export function renderMeTop() {
  const host = $('#me-top');
  if (!host || !state.me) return;
  const p = state.me;
  const mine = state.posts[state.uid] || [];
  const pics = mine.flatMap((m) => memoryImages(m).map((src) => ({ src: safeImg(src), id: m.id }))).filter((x) => x.src).slice(0, GRID_MAX);
  const pin = p.pin;
  const color = pin && PIN_COLORS.includes(pin.color) ? pin.color : PIN_COLORS[0];
  const pinInner = pin
    ? `<span class="pin-bubble" style="--pc:${color}">${pin.type === 'song' ? `${ICON.music}<b>${esc(pin.title || 'Song')}</b>` : `<b>${esc(pin.text || '')}</b>`}</span>`
    : `<span class="pin-bubble add">${ICON.plus}<b>Pin a note or song</b></span>`;
  host.innerHTML = `
    <section class="me-hero">
      <button type="button" class="pfp-btn" data-pfp aria-label="Change profile picture">${avatar({ ...p, uid: state.uid }, { size: 96 })}<i>${ICON.camera}</i></button>
      <h2 class="me-name">${esc(p.displayName)}</h2>
      <p class="me-user">@${esc(p.username)}</p>
      <button type="button" class="me-pin" data-pin aria-label="Your pin">${pinInner}</button>
      <div class="me-stats"><span><b>${mine.length}</b>memories</span><span><b>${friendList().length}</b>friends</span></div>
      <div class="chip-row"><p class="ver-chip" id="me-version">Crew v${esc(VERSION)}</p>
        <button type="button" class="ver-chip as-btn" data-jump>Settings ↓</button></div>
    </section>
    <section class="me-sec"><h3>Your pictures</h3>
      ${pics.length
    ? `<div class="pic-grid">${pics.map((x, i) => `<button type="button" data-g="${esc(x.id)}" aria-label="Open memory, picture ${i + 1}"><img src="${x.src}" alt="" draggable="false"></button>`).join('')}</div>`
    : '<p class="pic-empty">Photos from your memories show up here.</p>'}
    </section>`;
}

const maskEmail = (m) => m.replace(/^(.).*(@.*)$/, '$1***$2');

function openChangePassword() {
  openSheet({
    title: 'Change password',
    html: `<form class="stack" novalidate autocomplete="off">
      <label class="field" data-cur><span>Current password</span><input name="cur" type="password" autocomplete="current-password"></label>
      <label class="field"><span>New password</span><input name="n1" type="password" autocomplete="new-password" placeholder="At least 8 characters"></label>
      <label class="field"><span>New password again</span><input name="n2" type="password" autocomplete="new-password"></label>
      <p class="form-error" role="alert" hidden></p>
      <button class="btn primary big" type="submit">Change password</button>
      <button class="text-btn" type="button" data-forgot>Forgot your current password?</button></form>`,
    onMount(body, ctl) {
      const form = body.querySelector('form');
      const err = body.querySelector('.form-error');
      const bad = (m) => { err.textContent = m; err.hidden = false; };
      const forgot = body.querySelector('[data-forgot]');
      let noOld = false; // demo only: skip the current password
      forgot.addEventListener('click', async () => {
        err.hidden = true;
        if (B.isDemo) {
          noOld = true;
          body.querySelector('[data-cur]').hidden = true;
          forgot.hidden = true;
          body.querySelector('[type=submit]').textContent = 'Set new password';
          return;
        }
        const mail = B.currentEmail();
        if (!mail) return bad('No email on this account.');
        setBusy(forgot, true, 'Sending');
        try { await B.sendReset(mail); ctl.close(); toast(`Reset link sent to ${maskEmail(mail)}`); }
        catch (x) { bad(B.friendly(x)); setBusy(forgot, false, 'Forgot your current password?'); }
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        err.hidden = true;
        const cur = form.cur.value; const n1 = form.n1.value; const n2 = form.n2.value;
        if (!cur && !noOld) return bad('Type your current password.');
        if (n1.length < 8) return bad('The new password needs at least 8 characters.');
        if (cur && n1 === cur) return bad('Pick a password different from your current one.');
        if (n1 !== n2) return bad("The two new passwords don't match.");
        const btn = form.querySelector('[type=submit]');
        setBusy(btn, true, 'Changing');
        try { if (noOld) await B.demoResetPassword(B.currentEmail(), n1); else await B.changePassword(cur, n1); ctl.close(); toast('Password changed'); }
        catch (x) { bad(B.friendly(x)); setBusy(btn, false, 'Change password'); }
      });
    },
  });
}

/* ---------- dev tools: shown only when signed in as @cameron (cosmetic, grants no access to anything) ---------- */
const DEV_USERS = ['cameron'];
const isDev = () => !!state.me && DEV_USERS.includes(String(state.me.username || '').toLowerCase());
const GUIDES_KEY = 'crew.devguides';
const guidesOn = () => { try { return localStorage.getItem(GUIDES_KEY) === '1'; } catch { return false; } };

function debugText() {
  const errs = recentErrors().map((e) => `  ${new Date(e.t).toLocaleTimeString()} ${e.m}`).join('\n') || '  none';
  return [
    `Crew v${VERSION} (${B.isDemo ? 'demo' : 'live'})`,
    `Screen: ${layoutInfo()}`,
    `UA: ${navigator.userAgent}`,
    `User: @${state.me && state.me.username} ${state.uid}`,
    `Loaded: ${(state.posts[state.uid] || []).length} memories, ${friendList().length} friends, ${state.chats.length} chats`,
    `Theme: ${savedThemeId()}`,
    'Recent errors:', errs,
  ].join('\n');
}

function renderDev() {
  const host = $('#me-dev');
  if (!host) return;
  setGuides(isDev() && guidesOn());
  if (!isDev()) { host.innerHTML = ''; return; }
  const errs = recentErrors();
  host.innerHTML = `<h3>Dev tools</h3>
    <div class="kv"><span>Mode</span><b>${B.isDemo ? 'Demo (this phone only)' : 'Live (Firebase)'}</b></div>
    <div class="kv"><span>Loaded</span><b>${(state.posts[state.uid] || []).length} memories, ${friendList().length} friends, ${state.chats.length} chats</b></div>
    <p class="fine dev-mono" id="layout-info">Screen: ${esc(layoutInfo())}</p>
    <label class="kv dev-toggle"><span>Layout guides</span><input type="checkbox" data-guides ${guidesOn() ? 'checked' : ''} aria-label="Layout guides"></label>
    <p class="fine">Red = top safe area, blue = bottom safe area, green = where the page really ends.</p>
    <div class="btn-row"><button type="button" class="btn ghost" data-copy>Copy debug info</button>
      <button type="button" class="btn ghost" data-clearlog>Clear errors</button></div>
    <h3>Recent errors</h3>
    ${errs.length ? `<ul class="dev-errs">${errs.slice().reverse().map((e) => `<li><small>${esc(new Date(e.t).toLocaleTimeString())}</small> ${esc(e.m)}</li>`).join('')}</ul>` : '<p class="pic-empty">None.</p>'}`;
}

export function refreshInfo() {
  const el = $('#layout-info');
  if (el) el.textContent = `Screen: ${layoutInfo()}`;
}

export function initMe() {
  const cur = savedThemeId();
  const groups = ['Classic', 'Gradients', 'Scenes'];
  $('#me-settings').innerHTML = `
    <section class="me-sec">
      <h3>Name</h3>
      <form class="stack" data-name novalidate>
        <label class="field"><input name="n" maxlength="40" aria-label="Name"></label>
        <button class="btn ghost medium" type="submit" hidden>Save name</button>
      </form>

      <h3>Theme</h3>
      ${groups.map((g) => `<p class="group">${g}</p><div class="themes">${THEMES.filter((t) => t.group === g).map((t) => `
        <button type="button" class="theme-card${t.id === cur ? ' on' : ''}" data-theme="${t.id}" aria-pressed="${t.id === cur}">
          <span class="prev" style="background:${themeVars(t)['--bg']}"><i style="background:${themeVars(t)['--me']}"></i><b style="background:${t.them}"></b></span>
          <span class="tname">${esc(t.name)}</span></button>`).join('')}</div>`).join('')}

      <h3>Account</h3>
      <div class="kv"><span>Email</span><b id="me-email"></b></div>
      <button type="button" class="row-btn" data-pw>${ICON.user}<span>Change password</span><i>${ICON.back}</i></button>

      <h3>About</h3>
      ${B.isDemo ? `<div class="note-card"><strong>Demo mode</strong><p>Everything stays on this phone, so you are the only one here. To add real friends, add your Firebase keys (see SETUP.md in the repo).</p><button type="button" class="btn ghost small" data-reset>Reset demo data</button></div>` : ''}
      <div class="kv"><span>Crew</span><b id="app-version">v${esc(VERSION)}</b></div>
      <div class="btn-row"><button type="button" class="btn ghost" data-refresh>${ICON.refresh} Refresh app</button>
        <button type="button" class="btn danger-text" data-out>Sign out</button></div>
      <p class="fine">Refresh loads the newest version of Crew. Your account and memories are not touched.</p>
    </section>
    <section class="me-sec" id="me-dev"></section>`;
  const settings = $('#me-settings');
  const q = (s) => settings.querySelector(s);

  // profile picture + pin + pictures grid live in the top part, which is redrawn
  const file = $('#me-file');
  $('#me-top').addEventListener('click', (e) => {
    if (e.target.closest('[data-pfp]')) file.click();
    else if (e.target.closest('[data-pin]')) openPinViewer(state.uid);
    else if (e.target.closest('[data-jump]')) $('#me-settings').scrollIntoView({ behavior: 'smooth', block: 'start' });
    else {
      const g = e.target.closest('[data-g]');
      if (g) showMemory(state.uid, g.dataset.g);
    }
  });
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    try {
      const url = await photoToDataUrl(f, { size: 192, quality: 0.8, square: true, maxChars: 60000 });
      await B.setPfp(state.uid, url);
      toast('Picture updated');
    } catch (x) { toast(x.message || B.friendly(x)); }
  });

  const form = q('[data-name]');
  const save = form.querySelector('button');
  const syncName = () => { if (document.activeElement !== form.n && state.me) form.n.value = state.me.displayName; };
  form.n.addEventListener('input', () => { save.hidden = form.n.value.trim() === state.me.displayName || !form.n.value.trim(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = form.n.value.trim(); if (!v) return;
    setBusy(save, true);
    try { await B.setDisplayName(state.uid, v); toast('Name saved'); save.hidden = true; } catch (x) { toast(B.friendly(x)); }
    setBusy(save, false);
  });

  settings.addEventListener('click', (e) => {
    const c = e.target.closest('[data-theme]'); if (!c) return;
    applyTheme(c.dataset.theme);
    $$('.theme-card', settings).forEach((x) => { const on_ = x === c; x.classList.toggle('on', on_); x.setAttribute('aria-pressed', on_); });
  });

  q('[data-pw]').addEventListener('click', openChangePassword);
  q('[data-refresh]').addEventListener('click', async () => {
    try {
      if ('serviceWorker' in navigator) (await navigator.serviceWorker.getRegistrations()).forEach((r) => r.unregister());
      if (window.caches) (await caches.keys()).forEach((k) => caches.delete(k));
    } catch { /* reload anyway */ }
    location.reload();
  });
  q('[data-out]').addEventListener('click', async () => {
    if (!(await confirmSheet({ title: 'Sign out?', message: 'You can sign back in any time with your email and password.', confirm: 'Sign out', danger: false }))) return;
    B.signOut();
  });
  const reset = q('[data-reset]');
  if (reset) {
    reset.addEventListener('click', async () => {
      if (!(await confirmSheet({ title: 'Reset the demo?', message: 'This wipes the demo account, memories and chats on this phone.', confirm: 'Reset' }))) return;
      (await import('./demo.js')).resetDemo(); location.reload();
    });
  }

  $('#me-dev').addEventListener('click', async (e) => {
    if (!isDev()) return;
    if (e.target.closest('[data-copy]')) {
      const text = debugText();
      try { await navigator.clipboard.writeText(text); toast('Copied'); }
      catch {
        const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
        let done = false; try { done = document.execCommand('copy'); } catch { /* ignore */ }
        ta.remove(); toast(done ? 'Copied' : 'Could not copy');
      }
    } else if (e.target.closest('[data-clearlog]')) { clearErrors(); renderDev(); }
  });
  $('#me-dev').addEventListener('change', (e) => {
    if (!e.target.matches('[data-guides]')) return;
    try { localStorage.setItem(GUIDES_KEY, e.target.checked ? '1' : '0'); } catch { /* ignore */ }
    setGuides(isDev() && e.target.checked);
  });
  on('me', () => setGuides(isDev() && guidesOn()));

  const redraw = () => { if (state.tab === 'me') { renderMeTop(); syncName(); renderDev(); showEmail(); } };
  on('me', redraw); on('posts', redraw); on('friends', redraw);
  syncName();
  refreshInfo();
}

const showEmail = () => { const el = $('#me-email'); if (el) el.textContent = B.currentEmail() || 'unknown'; };

export function enterMe() {
  showEmail();
  renderMeTop();
  renderMine();
  renderDev();
  const f = $('#me-settings [data-name]');
  if (f && state.me && document.activeElement !== f.n) f.n.value = state.me.displayName;
  refreshInfo();
}
