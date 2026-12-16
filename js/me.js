import * as B from './backend.js';
import { esc, ICON, $$ } from './util.js';
import { state } from './state.js';
import { avatar, openSheet, confirmSheet, toast, setBusy } from './ui.js';
import { THEMES, themeVars, savedThemeId, applyTheme } from './themes.js';
import { photoToDataUrl } from './images.js';
import { openPinEditor } from './posts.js';
import { VERSION } from './version.js';

export function openMe() {
  const p = state.me;
  const cur = savedThemeId();
  const groups = ['Classic', 'Gradients', 'Scenes'];
  openSheet({
    title: 'You', tall: true,
    html: `
      <div class="me-head"><button type="button" class="pfp-btn" data-pfp aria-label="Change profile picture">${avatar({ ...p, uid: state.uid }, { size: 84 })}<i>${ICON.camera}</i></button>
        <input type="file" accept="image/*" hidden data-file>
        <p class="pin-who">@${esc(p.username)}</p></div>
      <form class="stack" data-name novalidate>
        <label class="field"><span>Name</span><input name="n" maxlength="40" value="${esc(p.displayName)}"></label>
        <button class="btn ghost medium" type="submit" hidden>Save name</button>
      </form>
      <button type="button" class="row-btn" data-pin>${ICON.note}<span>Pin a note or song</span><i>${ICON.back}</i></button>

      <h3>Theme</h3>
      ${groups.map((g) => `<p class="group">${g}</p><div class="themes">${THEMES.filter((t) => t.group === g).map((t) => `
        <button type="button" class="theme-card${t.id === cur ? ' on' : ''}" data-theme="${t.id}" aria-pressed="${t.id === cur}">
          <span class="prev" style="background:${themeVars(t)['--bg']}"><i style="background:${themeVars(t)['--me']}"></i><b style="background:${t.them}"></b></span>
          <span class="tname">${esc(t.name)}</span></button>`).join('')}</div>`).join('')}

      <h3>About</h3>
      ${B.isDemo ? `<div class="note-card"><strong>Demo mode</strong><p>Everything stays on this phone and your friends are pretend. To go live, add your Firebase keys (see SETUP.md in the repo).</p><button type="button" class="btn ghost small" data-reset>Reset demo data</button></div>` : ''}
      <div class="kv"><span>Crew</span><b id="app-version">v${esc(VERSION)}</b></div>
      <div class="btn-row"><button type="button" class="btn ghost" data-refresh>${ICON.refresh} Refresh app</button>
        <button type="button" class="btn danger-text" data-out>Sign out</button></div>
      <p class="fine">Refresh reloads the newest version of Crew. Your account and posts are not touched.</p>`,
    onMount(body, ctl) {
      const q = (s) => body.querySelector(s);
      const file = q('[data-file]');
      q('[data-pfp]').addEventListener('click', () => file.click());
      file.addEventListener('change', async () => {
        if (!file.files[0]) return;
        try {
          const url = await photoToDataUrl(file.files[0], { size: 192, quality: 0.8, square: true, maxChars: 60000 });
          await B.setPfp(state.uid, url);
          q('[data-pfp]').innerHTML = `${avatar({ ...state.me, pfp: url, uid: state.uid }, { size: 84 })}<i>${ICON.camera}</i>`;
          toast('Picture updated');
        } catch (x) { toast(x.message || B.friendly(x)); }
      });

      const form = q('[data-name]');
      const save = form.querySelector('button');
      form.n.addEventListener('input', () => { save.hidden = form.n.value.trim() === state.me.displayName || !form.n.value.trim(); });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const v = form.n.value.trim(); if (!v) return;
        setBusy(save, true);
        try { await B.setDisplayName(state.uid, v); toast('Name saved'); save.hidden = true; } catch (x) { toast(B.friendly(x)); }
        setBusy(save, false);
      });

      q('[data-pin]').addEventListener('click', () => { ctl.close(); openPinEditor(); });

      body.addEventListener('click', (e) => {
        const c = e.target.closest('[data-theme]'); if (!c) return;
        applyTheme(c.dataset.theme);
        $$('.theme-card', body).forEach((x) => { const on = x === c; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      });

      q('[data-refresh]').addEventListener('click', async () => {
        try {
          if ('serviceWorker' in navigator) (await navigator.serviceWorker.getRegistrations()).forEach((r) => r.unregister());
          if (window.caches) (await caches.keys()).forEach((k) => caches.delete(k));
        } catch { /* reload anyway */ }
        location.reload();
      });
      q('[data-out]').addEventListener('click', async () => {
        if (!(await confirmSheet({ title: 'Sign out?', message: 'You can sign back in any time with your email and password.', confirm: 'Sign out', danger: false }))) return;
        ctl.close(); B.signOut();
      });
      const reset = q('[data-reset]');
      if (reset) {
        reset.addEventListener('click', async () => {
          if (!(await confirmSheet({ title: 'Reset the demo?', message: 'This wipes the demo account, posts and chats on this phone.', confirm: 'Reset' }))) return;
          (await import('./demo.js')).resetDemo(); location.reload();
        });
      }
    },
  });
}
