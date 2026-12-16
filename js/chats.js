import * as B from './backend.js';
import { $, $$, esc, ICON, chatTime, dayStamp, clock } from './util.js';
import { state, on, nameOf, profileOf, friendList, chatTitle, isUnread, markSeen } from './state.js';
import { avatar, openSheet, toast, setBusy } from './ui.js';
import { openFriends } from './friends.js';

const TAPBACKS = ['❤️', '👍', '👎', '😂', '‼️', '❓'];
const GAP = 20 * 60000;

/* =========================================================
   Chat list
   ========================================================= */
function chatAvatar(chat) {
  if (!chat.isGroup) {
    const other = chat.memberIds.find((u) => u !== state.uid);
    return avatar({ ...(profileOf(other) || { displayName: nameOf(other, chat) }), uid: other }, { size: 52 });
  }
  const three = chat.memberIds.filter((u) => u !== state.uid).slice(0, 2);
  return `<span class="av-stack">${three.map((u) => avatar({ ...(profileOf(u) || { displayName: nameOf(u, chat) }), uid: u }, { size: 34 })).join('')}</span>`;
}

export function renderChatList() {
  const host = $('#chat-list');
  if (!host || !state.me) return;
  const list = [...state.chats].sort((a, b) => b.lastAt - a.lastAt);
  $('#chats-empty').hidden = list.length > 0;
  host.innerHTML = list.map((c) => {
    const un = isUnread(c);
    const who = c.isGroup && c.lastFrom ? `${c.lastFrom === state.uid ? 'You' : nameOf(c.lastFrom, c).split(' ')[0]}: ` : '';
    const prev = c.lastText ? `${who}${c.lastText}` : 'Say hi';
    return `<button type="button" class="chat-row${un ? ' unread' : ''}" data-id="${esc(c.id)}">
      <span class="chat-av">${chatAvatar(c)}</span>
      <span class="chat-main"><span class="chat-top"><strong>${esc(chatTitle(c))}</strong><time>${esc(chatTime(c.lastAt))}</time></span>
      <span class="chat-prev">${esc(prev)}</span></span>${un ? '<i class="dot" aria-label="Unread"></i>' : ''}</button>`;
  }).join('');
}

/* =========================================================
   Start a chat
   ========================================================= */
export async function openChatWith(uid) {
  const id = B.dmId(state.uid, uid);
  if (!state.chats.some((c) => c.id === id)) {
    try { await B.createChat({ uid: state.uid, displayName: state.me.displayName }, [{ uid, name: nameOf(uid) }], ''); }
    catch (e) { /* it may already exist (list not loaded yet): just try to open it */ if (!/exists|already|permission/i.test(`${e.code}${e.message}`)) { toast(B.friendly(e)); return; } }
  }
  location.hash = `#chat/${id}`;
}

export function openNewChat() {
  const friends = friendList();
  const picked = new Set();
  openSheet({
    title: 'New chat', tall: true,
    html: friends.length ? `<div class="stack"><div class="pick-list" data-list>${friends.map((f) => `
        <button type="button" class="pick-row" data-uid="${esc(f.uid)}" role="checkbox" aria-checked="false">
          ${avatar({ ...f.profile, uid: f.uid }, { size: 40 })}
          <span><strong>${esc(f.name)}</strong><em>@${esc(f.profile ? f.profile.username : '')}</em></span><i class="tick">${ICON.check}</i></button>`).join('')}</div>
      <label class="field" data-name hidden><span>Group name (optional)</span><input maxlength="40" placeholder="Weekend crew"></label>
      <p class="form-error" role="alert" hidden></p>
      <button class="btn primary big" type="button" data-go disabled>Pick friends</button></div>`
      : '<div class="empty-sheet"><p>You need a friend to chat with.</p><button type="button" class="btn primary" data-addf>Add friends</button></div>',
    onMount(body, ctl) {
      const add = body.querySelector('[data-addf]');
      if (add) { add.addEventListener('click', () => { ctl.close(); openFriends(); }); return; }
      const go = body.querySelector('[data-go]');
      const nameF = body.querySelector('[data-name]');
      const err = body.querySelector('.form-error');
      const sync = () => {
        const n = picked.size;
        nameF.hidden = n < 2;
        go.disabled = n === 0;
        go.textContent = n === 0 ? 'Pick friends' : n === 1 ? 'Start chat' : `Start group (${n + 1})`;
      };
      body.querySelector('[data-list]').addEventListener('click', (e) => {
        const r = e.target.closest('.pick-row'); if (!r) return;
        const u = r.dataset.uid;
        if (picked.has(u)) picked.delete(u);
        else if (picked.size >= 9) { err.textContent = 'Groups can have up to 10 people, including you.'; err.hidden = false; return; }
        else picked.add(u);
        err.hidden = true;
        r.classList.toggle('on', picked.has(u)); r.setAttribute('aria-checked', picked.has(u));
        sync();
      });
      go.addEventListener('click', async () => {
        const ids = [...picked];
        if (ids.length === 1) { ctl.close(); openChatWith(ids[0]); return; }
        setBusy(go, true);
        try {
          const id = await B.createChat({ uid: state.uid, displayName: state.me.displayName }, ids.map((u) => ({ uid: u, name: nameOf(u) })), nameF.querySelector('input').value);
          ctl.close(); location.hash = `#chat/${id}`;
        } catch (x) { err.textContent = B.friendly(x); err.hidden = false; setBusy(go, false); }
      });
      sync();
    },
  });
}

/* =========================================================
   The conversation
   ========================================================= */
let view = null; // { id, stop, chat }

function bubbleGroups(msgs) {
  return msgs.map((m, i) => {
    const prev = msgs[i - 1]; const next = msgs[i + 1];
    const newDay = prev && new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
    const stamp = !prev || m.createdAt - prev.createdAt > GAP || newDay;
    const joinPrev = prev && !stamp && prev.from === m.from;
    const nextStamp = next && (next.createdAt - m.createdAt > GAP || new Date(next.createdAt).toDateString() !== new Date(m.createdAt).toDateString());
    const joinNext = next && !nextStamp && next.from === m.from;
    return { m, stamp, joinPrev, joinNext };
  });
}

function reactionsHtml(m) {
  const r = m.reactions || {};
  const by = {};
  Object.entries(r).forEach(([u, e]) => { (by[e] = by[e] || []).push(u); });
  const parts = Object.entries(by).map(([e, us]) => `<span class="tap${us.includes(state.uid) ? ' mine' : ''}">${esc(e)}${us.length > 1 ? `<b>${us.length}</b>` : ''}</span>`);
  return parts.length ? `<span class="taps">${parts.join('')}</span>` : '';
}

function msgsHtml(chat, msgs) {
  if (!msgs.length) return '<p class="chat-hint">No messages yet. Say hi.</p>';
  return bubbleGroups(msgs).map(({ m, stamp, joinPrev, joinNext }) => {
    const mine = m.from === state.uid;
    const cls = ['msg', mine ? 'me' : 'them', joinPrev ? 'jp' : '', joinNext ? 'jn' : '', Object.keys(m.reactions || {}).length ? 'has-tap' : ''].join(' ');
    const sender = chat.isGroup && !mine && !joinPrev ? `<span class="sender">${esc(nameOf(m.from, chat))}</span>` : '';
    const av = chat.isGroup && !mine
      ? `<span class="m-av">${!joinNext ? avatar({ ...(profileOf(m.from) || { displayName: nameOf(m.from, chat) }), uid: m.from }, { size: 28 }) : ''}</span>` : '';
    return `${stamp ? `<p class="stamp">${esc(dayStamp(m.createdAt))}</p>` : ''}
      <div class="${cls}" data-mid="${esc(m.id)}">${av}<div class="m-col">${sender}<div class="bubble" tabindex="0" title="${esc(clock(m.createdAt))}">${esc(m.text)}${reactionsHtml(m)}</div></div></div>`;
  }).join('');
}

function closeTapbar() { const t = $('#tapbar'); if (t) t.remove(); }

function openTapbar(mid, bubble) {
  closeTapbar();
  const m = view.msgs.find((x) => x.id === mid); if (!m) return;
  const mine = (m.reactions || {})[state.uid];
  const bar = document.createElement('div');
  bar.id = 'tapbar'; bar.className = 'tapbar'; bar.setAttribute('role', 'menu');
  bar.innerHTML = TAPBACKS.map((e) => `<button type="button" role="menuitem" class="${mine === e ? 'on' : ''}" data-e="${e}">${e}</button>`).join('');
  $('#chatview').appendChild(bar);
  const r = bubble.getBoundingClientRect(); const vr = $('#chatview').getBoundingClientRect();
  const bw = bar.offsetWidth;
  let left = r.left + r.width / 2 - bw / 2 - vr.left;
  left = Math.max(8, Math.min(vr.width - bw - 8, left));
  let top = r.top - vr.top - 54;
  if (top < 60) top = r.bottom - vr.top + 8;
  bar.style.left = `${left}px`; bar.style.top = `${top}px`;
  requestAnimationFrame(() => bar.classList.add('in'));
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-e]'); if (!b) return;
    const next = mine === b.dataset.e ? null : b.dataset.e;
    closeTapbar();
    B.react(view.id, mid, state.uid, next).catch((x) => toast(B.friendly(x)));
  });
  setTimeout(() => document.addEventListener('pointerdown', function away(ev) {
    if (!ev.target.closest('#tapbar')) { closeTapbar(); document.removeEventListener('pointerdown', away, true); }
  }, true), 0);
}

function membersSheet(chat) {
  openSheet({
    title: chatTitle(chat),
    html: `<div class="pick-list">${chat.memberIds.map((u) => `<div class="pick-row static">${avatar({ ...(profileOf(u) || { displayName: nameOf(u, chat) }), uid: u }, { size: 40 })}<span><strong>${esc(nameOf(u, chat))}</strong><em>${profileOf(u) ? `@${esc(profileOf(u).username)}` : ''}</em></span></div>`).join('')}</div>`,
  });
}

function drawHeader(chat) {
  const other = chat.memberIds.find((u) => u !== state.uid);
  const sub = chat.isGroup ? `${chat.memberIds.length} people` : (profileOf(other) ? `@${profileOf(other).username}` : '');
  $('#cv-title').innerHTML = `<span class="cv-av">${chatAvatar(chat).replace(/--s:(\d+)px/g, (m, s) => `--s:${Math.round(s * 0.72)}px`)}</span><strong>${esc(chatTitle(chat))}</strong><em>${esc(sub)}</em>`;
}

export function showChat(id) {
  const chat = state.chats.find((c) => c.id === id);
  if (!chat) return false;
  if (view && view.id === id) { view.chat = chat; drawHeader(chat); return true; }
  hideChat();
  const root = $('#chatview');
  root.hidden = false;
  root.innerHTML = `<header class="cv-head"><button type="button" class="icon-btn" data-back aria-label="Back to chats">${ICON.back}</button>
      <button type="button" class="cv-title" id="cv-title"></button><span class="cv-spacer"></span></header>
    <div class="cv-msgs" id="cv-msgs" aria-live="polite"></div>
    <form class="cv-compose" id="cv-form" novalidate><textarea rows="1" maxlength="2000" placeholder="Message" aria-label="Message" enterkeyhint="send"></textarea>
      <button class="send" type="submit" aria-label="Send" disabled>${ICON.send}</button></form>`;
  requestAnimationFrame(() => root.classList.add('in'));
  document.body.classList.add('chat-open');
  const msgsEl = $('#cv-msgs'); const form = $('#cv-form'); const ta = form.querySelector('textarea'); const send = form.querySelector('.send');
  view = { id, chat, msgs: [], stop: null };
  drawHeader(chat);
  markSeen(chat);

  view.stop = B.watchMessages(id, (msgs) => {
    const near = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 140;
    view.msgs = msgs;
    msgsEl.innerHTML = msgsHtml(view.chat, msgs);
    if (near || !view.drawn) msgsEl.scrollTop = msgsEl.scrollHeight;
    view.drawn = true;
    markSeen(view.chat);
    renderChatList();
  }, () => { msgsEl.innerHTML = '<p class="chat-hint">Could not load this chat.</p>'; });

  root.querySelector('[data-back]').addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#chats'; });
  $('#cv-title').addEventListener('click', () => {
    const c = view && view.chat; if (!c) return;
    if (c.isGroup) membersSheet(c); else { const o = c.memberIds.find((u) => u !== state.uid); import('./posts.js').then((p) => p.openPinViewer(o)); }
  });

  const grow = () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 132)}px`; send.disabled = !ta.value.trim(); };
  ta.addEventListener('input', grow);
  ta.addEventListener('focus', () => setTimeout(() => { msgsEl.scrollTop = msgsEl.scrollHeight; }, 250));
  const fine = window.matchMedia('(pointer: fine)').matches;
  ta.addEventListener('keydown', (e) => { if (fine && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = ta.value.trim(); if (!text) return;
    ta.value = ''; grow(); ta.focus();
    msgsEl.scrollTop = msgsEl.scrollHeight;
    try { await B.sendMessage(id, state.uid, text); }
    catch (x) { ta.value = text; grow(); toast(B.friendly(x)); }
  });

  // long-press (or double-click) a bubble for tapbacks
  let timer = 0; let sx = 0; let sy = 0;
  const cancel = () => clearTimeout(timer);
  msgsEl.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.bubble'); if (!b) return;
    sx = e.clientX; sy = e.clientY;
    timer = setTimeout(() => { navigator.vibrate && navigator.vibrate(8); openTapbar(b.closest('.msg').dataset.mid, b); }, 420);
  });
  msgsEl.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) cancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => msgsEl.addEventListener(t, cancel));
  msgsEl.addEventListener('contextmenu', (e) => { if (e.target.closest('.bubble')) e.preventDefault(); });
  msgsEl.addEventListener('dblclick', (e) => { const b = e.target.closest('.bubble'); if (b) openTapbar(b.closest('.msg').dataset.mid, b); });
  msgsEl.addEventListener('scroll', closeTapbar, { passive: true });
  return true;
}

export function hideChat() {
  if (!view) { const r = $('#chatview'); if (r) { r.hidden = true; r.classList.remove('in'); } return; }
  view.stop && view.stop();
  view = null;
  const root = $('#chatview');
  root.classList.remove('in'); root.hidden = true; root.innerHTML = '';
  document.body.classList.remove('chat-open');
  renderChatList();
}

export const currentChatId = () => (view ? view.id : null);

export function initChats() {
  $('#chat-list').addEventListener('click', (e) => {
    const r = e.target.closest('.chat-row'); if (r) location.hash = `#chat/${r.dataset.id}`;
  });
  $('#btn-compose').addEventListener('click', openNewChat);
  $('#chats-empty [data-new]').addEventListener('click', openNewChat);
  const refresh = () => {
    renderChatList();
    if (view) {
      const c = state.chats.find((x) => x.id === view.id);
      if (c) { view.chat = c; drawHeader(c); markSeen(c); }
    }
  };
  on('chats', refresh);
  on('friends', refresh);
}
