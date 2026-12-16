import * as B from './backend.js';
import { $, esc, ICON } from './util.js';
import { state, on, friendList, nameOf } from './state.js';
import { avatar, openSheet, confirmSheet, toast, setBusy } from './ui.js';

export function openFriend(uid) {
  const f = state.friends[uid];
  if (!f || !f.profile) return;
  const p = f.profile;
  openSheet({
    title: 'Friend',
    html: `<div class="pin-view"><div class="pin-big">${avatar({ ...p, uid }, { size: 84 })}</div>
      <p class="pin-who">${esc(p.displayName)} <span>@${esc(p.username)}</span></p></div>
      <form class="stack" novalidate>
        <label class="field"><span>Nickname (only you see it)</span><input name="nick" maxlength="30" value="${esc(f.nickname || '')}" placeholder="${esc(p.displayName)}"></label>
        <div class="btn-row"><button class="btn primary" type="submit">Save nickname</button><button type="button" class="btn ghost" data-msg>Message</button></div>
      </form>
      <button type="button" class="btn danger-text" data-remove>Remove friend</button>`,
    onMount(body, ctl) {
      const form = body.querySelector('form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await B.setNickname(state.uid, uid, form.nick.value); toast('Nickname saved'); ctl.close(); } catch (x) { toast(B.friendly(x)); }
      });
      body.querySelector('[data-msg]').addEventListener('click', async () => {
        ctl.close(); (await import('./chats.js')).openChatWith(uid);
      });
      body.querySelector('[data-remove]').addEventListener('click', async () => {
        if (!(await confirmSheet({ title: `Remove ${nameOf(uid)}?`, message: "You'll stop seeing each other's posts and pins. You can invite each other again later.", confirm: 'Remove' }))) return;
        try { await B.removeFriend(state.uid, uid); ctl.close(); toast('Removed'); } catch (x) { toast(B.friendly(x)); }
      });
    },
  });
}

export function openFriends() {
  let off = [];
  openSheet({
    title: 'Friends', tall: true,
    html: `<form class="add-row" novalidate><label class="field grow"><span>Invite by username</span>
        <div class="at-wrap"><i>@</i><input name="u" maxlength="21" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text" placeholder="username"></div></label>
        <button class="btn primary medium" type="submit">Invite</button></form>
      <p class="form-error" role="alert" hidden></p><p class="form-ok" role="status" hidden></p>
      <div data-lists></div>`,
    onMount(body) {
      const form = body.querySelector('form');
      const err = body.querySelector('.form-error');
      const ok = body.querySelector('.form-ok');
      const lists = body.querySelector('[data-lists]');

      const draw = () => {
        const fl = friendList();
        lists.innerHTML = `
          ${state.reqIn.length ? `<section><h3>Invites for you</h3>${state.reqIn.map((r) => `
            <div class="person"><span class="av-wrap">${avatar({ displayName: r.fromName }, { size: 44, key: r.from })}</span>
              <span class="who"><strong>${esc(r.fromName)}</strong><em>@${esc(r.fromUsername)}</em></span>
              <button type="button" class="btn primary small" data-acc="${esc(r.id)}">Accept</button>
              <button type="button" class="btn ghost small" data-dec="${esc(r.id)}">Decline</button></div>`).join('')}</section>` : ''}
          ${state.reqOut.length ? `<section><h3>Waiting on</h3>${state.reqOut.map((r) => `
            <div class="person"><span class="av-wrap">${avatar({ displayName: r.toUsername || '?' }, { size: 44, key: r.to })}</span>
              <span class="who"><strong>@${esc(r.toUsername || 'someone')}</strong><em>Invite sent</em></span>
              <button type="button" class="btn ghost small" data-cancel="${esc(r.id)}">Cancel</button></div>`).join('')}</section>` : ''}
          <section><h3>Your friends${fl.length ? ` (${fl.length})` : ''}</h3>
            ${fl.length ? fl.map((f) => `<button type="button" class="person tap" data-f="${esc(f.uid)}">
              <span class="av-wrap">${avatar({ ...(f.profile || { displayName: f.name }), uid: f.uid }, { size: 44 })}</span>
              <span class="who"><strong>${esc(f.name)}</strong><em>${f.profile ? `@${esc(f.profile.username)}` : ''}${f.nickname && f.profile ? ` · ${esc(f.profile.displayName)}` : ''}</em></span>
              <span class="chev">${ICON.back}</span></button>`).join('')
    : '<p class="empty-line">No friends yet. Invite someone by their username. They need to accept before you see each other.</p>'}</section>`;
      };
      draw();
      off = [on('friends', draw), on('requests', draw)];

      lists.addEventListener('click', async (e) => {
        const acc = e.target.closest('[data-acc]'); const dec = e.target.closest('[data-dec]');
        const can = e.target.closest('[data-cancel]'); const fr = e.target.closest('[data-f]');
        try {
          if (acc) {
            const r = state.reqIn.find((x) => x.id === acc.dataset.acc);
            setBusy(acc, true); await B.acceptRequest(state.uid, r); toast(`You and ${r.fromName} are friends`);
          } else if (dec) { await B.deleteRequest(dec.dataset.dec); } else if (can) { await B.deleteRequest(can.dataset.cancel); } else if (fr) { openFriend(fr.dataset.f); }
        } catch (x) { toast(B.friendly(x)); }
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        err.hidden = true; ok.hidden = true;
        const name = B.cleanUsername(form.u.value);
        const bad = (m) => { err.textContent = m; err.hidden = false; };
        if (!B.USERNAME_RE.test(name)) return bad('Usernames are 3 to 20 letters, numbers or underscores.');
        if (name === state.me.username) return bad("That's you.");
        if (friendList().some((f) => f.profile && f.profile.username === name)) return bad('You are already friends.');
        if (state.reqOut.some((r) => r.toUsername === name)) return bad('You already invited them. Waiting on them to accept.');
        if (state.reqIn.some((r) => r.fromUsername === name)) return bad('They already invited you. Accept below.');
        const btn = form.querySelector('[type=submit]');
        setBusy(btn, true);
        try {
          await B.sendRequest({ uid: state.uid, username: state.me.username, displayName: state.me.displayName }, name);
          form.u.value = ''; ok.textContent = `Invite sent to @${name}.`; ok.hidden = false;
        } catch (x) { bad(B.friendly(x)); }
        setBusy(btn, false);
      });
    },
    onClose() { off.forEach((f) => f()); },
  });
}

export const requestCount = () => state.reqIn.length;
export const mountBadge = () => {
  const b = $('#friends-badge'); if (!b) return;
  const n = requestCount();
  b.hidden = n === 0; b.textContent = String(n);
};
