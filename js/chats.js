import * as B from './backend.js';
import { $, $$, esc, ICON, chatTime, dayStamp, clock } from './util.js';
import { state, on, nameOf, profileOf, friendList, chatTitle, isUnread, markSeen } from './state.js';
import { avatar, safeImg, openSheet, toast, setBusy, openLightbox } from './ui.js';
import { photoToDataUrl } from './images.js';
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

export function openNewChat(startMode = 'dm') {
  const friends = friendList();
  const picked = new Set();
  let mode = startMode === 'group' ? 'group' : 'dm';
  openSheet({
    title: mode === 'group' ? 'New group' : 'New message', tall: true,
    html: friends.length ? `<div class="stack">
        <div class="seg" role="tablist"><button type="button" role="tab" data-mode="dm">${ICON.chats} Message</button><button type="button" role="tab" data-mode="group">${ICON.people} Group</button></div>
        <div class="pick-list" data-list>${friends.map((f) => `
        <button type="button" class="pick-row" data-uid="${esc(f.uid)}" role="checkbox" aria-checked="false">
          ${avatar({ ...f.profile, uid: f.uid }, { size: 40 })}
          <span><strong>${esc(f.name)}</strong><em>@${esc(f.profile ? f.profile.username : '')}</em></span><i class="tick">${ICON.check}</i></button>`).join('')}</div>
      <label class="field" data-name hidden><span>Group name (optional)</span><input maxlength="40" placeholder="Weekend crew"></label>
      <p class="form-error" role="alert" hidden></p>
      <button class="btn primary big" type="button" data-go hidden disabled>Pick friends</button></div>`
      : '<div class="empty-sheet"><p>You need a friend to chat with.</p><button type="button" class="btn primary" data-addf>Add friends</button></div>',
    onMount(body, ctl) {
      const add = body.querySelector('[data-addf]');
      if (add) { add.addEventListener('click', () => { ctl.close(); openFriends(); }); return; }
      const go = body.querySelector('[data-go]');
      const nameF = body.querySelector('[data-name]');
      const list = body.querySelector('[data-list]');
      const err = body.querySelector('.form-error');
      const sync = () => {
        const group = mode === 'group';
        ctl.setTitle(group ? 'New group' : 'New message');
        $$('[data-mode]', body).forEach((b) => { const on_ = b.dataset.mode === mode; b.classList.toggle('on', on_); b.setAttribute('aria-selected', on_); });
        list.classList.toggle('multi', group);
        list.setAttribute('role', group ? 'group' : 'list');
        nameF.hidden = !group; go.hidden = !group;
        $$('.pick-row', list).forEach((r) => { r.classList.toggle('on', group && picked.has(r.dataset.uid)); r.setAttribute('aria-checked', group && picked.has(r.dataset.uid)); });
        const n = picked.size;
        go.disabled = n < 2;
        go.textContent = n < 2 ? 'Pick 2 or more friends' : `Create group (${n + 1})`;
        err.hidden = true;
      };
      body.addEventListener('click', (e) => {
        const m = e.target.closest('[data-mode]');
        if (m) { mode = m.dataset.mode; sync(); }
      });
      list.addEventListener('click', (e) => {
        const r = e.target.closest('.pick-row'); if (!r) return;
        const u = r.dataset.uid;
        if (mode === 'dm') { ctl.close(); openChatWith(u); return; }
        if (picked.has(u)) picked.delete(u);
        else if (picked.size >= 9) { sync(); err.textContent = 'Groups can have up to 10 people, including you.'; err.hidden = false; return; }
        else picked.add(u);
        sync();
      });
      go.addEventListener('click', async () => {
        const ids = [...picked];
        if (ids.length < 2) return;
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

function bodyOf(m, chat) {
  const kind = m.kind || 'text';
  if (kind === 'image') {
    const src = safeImg(m.image);
    return { cls: ' pic', col: ' has-pic', html: `${src ? `<img src="${src}" alt="Photo" data-zoom draggable="false">` : ''}${m.text ? `<div class="pic-cap">${esc(m.text)}</div>` : ''}` };
  }
  if (kind === 'poll' && m.poll && Array.isArray(m.poll.options)) {
    const votes = m.votes || {};
    const counts = m.poll.options.map((_, i) => Object.values(votes).filter((v) => v === i).length);
    const total = counts.reduce((a, b) => a + b, 0);
    const mine = votes[state.uid];
    return {
      cls: ' card poll', col: ' has-card',
      html: `<p class="card-kicker">${ICON.poll} Poll</p><h4>${esc(m.poll.q)}</h4>
        <div class="opts">${m.poll.options.map((o, i) => `<button type="button" class="opt${mine === i ? ' on' : ''}" data-vote="${i}" aria-pressed="${mine === i}">
          <span class="bar" style="width:${total ? Math.round((counts[i] / total) * 100) : 0}%"></span><span class="lbl">${esc(o)}</span><span class="n">${mine === i ? ICON.check : ''}${counts[i]}</span></button>`).join('')}</div>
        <p class="card-meta">${total} vote${total === 1 ? '' : 's'}${mine !== undefined ? ' · tap your pick again to undo' : ' · tap to vote'}</p>`,
    };
  }
  if (kind === 'event' && m.event) {
    const ev = m.event; const rs = m.rsvps || {};
    const ok = Number.isFinite(ev.startsAt);
    const d = new Date(ev.startsAt);
    const who = (a) => Object.entries(rs).filter(([, v]) => v === a).map(([u]) => u);
    const going = who('going'); const maybe = who('maybe'); const no = who('no');
    const mine = rs[state.uid];
    const names = going.map((u) => nameOf(u, chat).split(' ')[0]).join(', ');
    const btn = (key, label, list) => `<button type="button" data-rsvp="${key}" class="${mine === key ? 'on' : ''}" aria-pressed="${mine === key}">${label}<small>${list.length}</small></button>`;
    return {
      cls: ' card event', col: ' has-card',
      html: `<p class="card-kicker">${ICON.calendar} Event</p>
        <div class="ev-row">${ok ? `<div class="ev-date"><span>${esc(d.toLocaleDateString(undefined, { month: 'short' }))}</span><b>${d.getDate()}</b></div>` : ''}
          <div class="ev-main"><h4>${esc(ev.title)}</h4>${ok ? `<p>${esc(d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))} at ${esc(clock(ev.startsAt))}</p>` : ''}${ev.place ? `<p>${esc(ev.place)}</p>` : ''}</div></div>
        ${ev.note ? `<p class="ev-note">${esc(ev.note)}</p>` : ''}
        <div class="rsvp">${btn('going', 'Going', going)}${btn('maybe', 'Maybe', maybe)}${btn('no', "Can't", no)}</div>
        ${names ? `<p class="card-meta">Going: ${esc(names)}</p>` : ''}`,
    };
  }
  return { cls: '', col: '', html: esc(m.text) };
}

function msgsHtml(chat, msgs) {
  if (!msgs.length) return '<p class="chat-hint">No messages yet. Say hi.</p>';
  return bubbleGroups(msgs).map(({ m, stamp, joinPrev, joinNext }) => {
    const mine = m.from === state.uid;
    const cls = ['msg', mine ? 'me' : 'them', joinPrev ? 'jp' : '', joinNext ? 'jn' : '', Object.keys(m.reactions || {}).length ? 'has-tap' : ''].join(' ');
    const sender = chat.isGroup && !mine && !joinPrev ? `<span class="sender">${esc(nameOf(m.from, chat))}</span>` : '';
    const av = chat.isGroup && !mine
      ? `<span class="m-av">${!joinNext ? avatar({ ...(profileOf(m.from) || { displayName: nameOf(m.from, chat) }), uid: m.from }, { size: 28 }) : ''}</span>` : '';
    const body = bodyOf(m, chat);
    return `${stamp ? `<p class="stamp">${esc(dayStamp(m.createdAt))}</p>` : ''}
      <div class="${cls}" data-mid="${esc(m.id)}">${av}<div class="m-col${body.col}">${sender}<div class="bubble${body.cls}" tabindex="0" title="${esc(clock(m.createdAt))}">${body.html}${reactionsHtml(m)}</div></div></div>`;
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
    html: `<p class="fine">${chat.memberIds.length} people</p><div class="pick-list">${chat.memberIds.map((u) => `<div class="pick-row static">${avatar({ ...(profileOf(u) || { displayName: nameOf(u, chat) }), uid: u }, { size: 40 })}<span><strong>${esc(nameOf(u, chat))}</strong><em>${profileOf(u) ? `@${esc(profileOf(u).username)}` : ''}</em></span></div>`).join('')}</div>`,
  });
}

function drawHeader(chat) {
  const scaled = chatAvatar(chat).replace(/--s:(\d+)px/g, (m, n) => `--s:${Math.round(n * 0.88)}px`);
  $('#cv-title').innerHTML = `<span class="cv-av">${scaled}</span><span class="cv-name"><span>${esc(chatTitle(chat))}</span>${ICON.chevron}</span>`;
}

/* ---------- the + menu, polls and events ---------- */
function closePlusMenu() {
  const m = $('#plusmenu'); if (m) m.remove();
  const sc = $('#plusmenu-scrim'); if (sc) sc.remove();
  const b = $('#cv-plus'); if (b) { b.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }
}

function openPlusMenu() {
  if ($('#plusmenu')) { closePlusMenu(); return; }
  const root = $('#chatview'); const form = $('#cv-form'); const btn = $('#cv-plus');
  const scrim = document.createElement('div'); scrim.id = 'plusmenu-scrim'; scrim.className = 'plusmenu-scrim';
  const menu = document.createElement('div'); menu.id = 'plusmenu'; menu.className = 'plusmenu'; menu.setAttribute('role', 'menu');
  menu.innerHTML = [['photo', ICON.posts, 'Photo'], ['poll', ICON.poll, 'Poll'], ['event', ICON.calendar, 'Event']]
    .map(([k, ic, label]) => `<button type="button" role="menuitem" data-k="${k}"><span class="pm-ic">${ic}</span>${label}</button>`).join('');
  root.append(scrim, menu);
  menu.style.bottom = `${Math.round(root.getBoundingClientRect().bottom - form.getBoundingClientRect().top + 8)}px`;
  btn.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => menu.classList.add('in'));
  scrim.addEventListener('click', closePlusMenu);
  menu.addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]'); if (!k) return;
    const which = k.dataset.k;
    closePlusMenu();
    if (which === 'photo') $('#cv-file').click();
    else if (which === 'poll') openPollSheet();
    else openEventSheet();
  });
}

function openPollSheet() {
  if (!view) return;
  const chatId = view.id;
  let opts = ['', ''];
  openSheet({
    title: 'New poll', tall: true,
    html: `<form class="stack" novalidate>
      <label class="field"><span>Question</span><input name="q" maxlength="120" placeholder="Where should we eat?" autocomplete="off"></label>
      <div class="stack" data-opts></div>
      <button type="button" class="btn ghost small" data-add>${ICON.plus} Add option</button>
      <p class="form-error" role="alert" hidden></p>
      <button class="btn primary big" type="submit">Send poll</button></form>`,
    onMount(body, ctl) {
      const form = body.querySelector('form');
      const host = body.querySelector('[data-opts]');
      const err = body.querySelector('.form-error');
      const draw = (focusLast) => {
        host.innerHTML = opts.map((v, i) => `<div class="opt-edit"><input data-o="${i}" maxlength="60" placeholder="Option ${i + 1}" value="${esc(v)}" autocomplete="off" aria-label="Option ${i + 1}">${i >= 2 ? `<button type="button" class="icon-btn sm" data-rm="${i}" aria-label="Remove option ${i + 1}">${ICON.close}</button>` : ''}</div>`).join('');
        body.querySelector('[data-add]').hidden = opts.length >= 5;
        if (focusLast) host.querySelector(`[data-o="${opts.length - 1}"]`).focus();
      };
      draw();
      host.addEventListener('input', (e) => { const i = e.target.dataset.o; if (i !== undefined) opts[+i] = e.target.value; });
      host.addEventListener('click', (e) => { const r = e.target.closest('[data-rm]'); if (r) { opts.splice(+r.dataset.rm, 1); draw(); } });
      body.querySelector('[data-add]').addEventListener('click', () => { if (opts.length < 5) { opts.push(''); draw(true); } });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const q = form.q.value.trim();
        const options = opts.map((o) => o.trim()).filter(Boolean);
        if (!q) { err.textContent = 'Ask a question first.'; err.hidden = false; return; }
        if (options.length < 2) { err.textContent = 'Give at least two options.'; err.hidden = false; return; }
        const btn = form.querySelector('[type=submit]');
        setBusy(btn, true, 'Sending');
        try { await B.sendMessage(chatId, state.uid, { poll: { q, options } }); ctl.close(); }
        catch (x) { err.textContent = B.friendly(x); err.hidden = false; setBusy(btn, false, 'Send poll'); }
      });
    },
  });
}

function openEventSheet() {
  if (!view) return;
  const chatId = view.id;
  const d0 = new Date();
  const today = new Date(d0.getTime() - d0.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  openSheet({
    title: 'New event', tall: true,
    html: `<form class="stack" novalidate>
      <label class="field"><span>What's the plan?</span><input name="title" maxlength="80" placeholder="Pizza and movie night" autocomplete="off"></label>
      <div class="add-row"><label class="field grow"><span>Date</span><input name="date" type="date" value="${today}"></label>
        <label class="field grow"><span>Time</span><input name="time" type="time" value="19:00"></label></div>
      <label class="field"><span>Where (optional)</span><input name="place" maxlength="80" placeholder="Maya's place" autocomplete="off"></label>
      <label class="field"><span>Note (optional)</span><textarea name="note" rows="2" maxlength="200" placeholder="Bring snacks"></textarea></label>
      <p class="form-error" role="alert" hidden></p>
      <button class="btn primary big" type="submit">Send event</button></form>`,
    onMount(body, ctl) {
      const form = body.querySelector('form');
      const err = body.querySelector('.form-error');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = form.title.value.trim();
        const startsAt = new Date(`${form.date.value}T${form.time.value || '12:00'}`).getTime();
        if (!title) { err.textContent = 'Name the event first.'; err.hidden = false; return; }
        if (!Number.isFinite(startsAt)) { err.textContent = 'Pick a date.'; err.hidden = false; return; }
        const btn = form.querySelector('[type=submit]');
        setBusy(btn, true, 'Sending');
        try { await B.sendMessage(chatId, state.uid, { event: { title, startsAt, place: form.place.value, note: form.note.value } }); ctl.close(); }
        catch (x) { err.textContent = B.friendly(x); err.hidden = false; setBusy(btn, false, 'Send event'); }
      });
    },
  });
}

export function showChat(id) {
  const chat = state.chats.find((c) => c.id === id);
  if (!chat) return false;
  if (view && view.id === id) { view.chat = chat; drawHeader(chat); return true; }
  hideChat();
  const root = $('#chatview');
  root.hidden = false;
  root.innerHTML = `<header class="cv-head"><button type="button" class="icon-btn soft" data-back aria-label="Back to chats">${ICON.back}</button>
      <button type="button" class="cv-title" id="cv-title"></button><span class="cv-spacer"></span></header>
    <div class="cv-msgs" id="cv-msgs" aria-live="polite"></div>
    <div class="attach" id="cv-attach" hidden></div>
    <form class="cv-compose" id="cv-form" novalidate>
      <button type="button" class="cv-plus" id="cv-plus" aria-label="Add photo, poll or event" aria-haspopup="menu" aria-expanded="false">${ICON.plus}</button>
      <div class="cv-field"><textarea rows="1" maxlength="2000" placeholder="Message" aria-label="Message" enterkeyhint="send"></textarea>
        <button class="send" type="submit" aria-label="Send" disabled>${ICON.send}</button></div>
      <input type="file" accept="image/*" hidden id="cv-file"></form>`;
  requestAnimationFrame(() => root.classList.add('in'));
  document.body.classList.add('chat-open');
  const msgsEl = $('#cv-msgs'); const form = $('#cv-form'); const ta = form.querySelector('textarea'); const send = form.querySelector('.send');
  view = { id, chat, msgs: [], stop: null, pending: null };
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

  const attach = $('#cv-attach');
  const grow = () => {
    ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`;
    send.disabled = !ta.value.trim() && !view.pending;
  };
  const drawAttach = () => {
    attach.hidden = !view.pending;
    attach.innerHTML = view.pending ? `<span class="ph"><img src="${view.pending}" alt="Photo to send"><button type="button" data-unattach aria-label="Remove photo">${ICON.close}</button></span><span>Add a caption if you like</span>` : '';
    grow();
  };
  attach.addEventListener('click', (e) => { if (e.target.closest('[data-unattach]')) { view.pending = null; drawAttach(); } });
  $('#cv-plus').addEventListener('click', openPlusMenu);
  $('#cv-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f || !view) return;
    try { view.pending = await photoToDataUrl(f, { size: 900, quality: 0.72, maxChars: 190000 }); drawAttach(); ta.focus(); }
    catch (x) { toast(x.message || B.friendly(x)); }
  });
  ta.addEventListener('input', grow);
  ta.addEventListener('focus', () => { closePlusMenu(); setTimeout(() => { msgsEl.scrollTop = msgsEl.scrollHeight; }, 250); });
  const fine = window.matchMedia('(pointer: fine)').matches;
  ta.addEventListener('keydown', (e) => { if (fine && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = ta.value.trim(); const image = view.pending;
    if (!text && !image) return;
    ta.value = ''; view.pending = null; drawAttach(); ta.focus();
    msgsEl.scrollTop = msgsEl.scrollHeight;
    try { await B.sendMessage(id, state.uid, image ? { text, image } : text); }
    catch (x) { ta.value = text; view.pending = image; drawAttach(); toast(B.friendly(x)); }
  });

  // polls, RSVPs and photos
  let held = 0;
  msgsEl.addEventListener('click', (e) => {
    if (Date.now() - held < 700 || !view) return;
    const row = e.target.closest('.msg'); if (!row) return;
    const m = view.msgs.find((x) => x.id === row.dataset.mid); if (!m) return;
    const v = e.target.closest('[data-vote]');
    if (v) { const i = Number(v.dataset.vote); B.vote(view.id, m.id, state.uid, (m.votes || {})[state.uid] === i ? null : i).catch((x) => toast(B.friendly(x))); return; }
    const r = e.target.closest('[data-rsvp]');
    if (r) { const a = r.dataset.rsvp; B.rsvp(view.id, m.id, state.uid, (m.rsvps || {})[state.uid] === a ? null : a).catch((x) => toast(B.friendly(x))); return; }
    if (e.target.closest('[data-zoom]')) openLightbox(m.image);
  });

  // long-press (or double-click) a bubble for tapbacks
  let timer = 0; let sx = 0; let sy = 0;
  const cancel = () => clearTimeout(timer);
  msgsEl.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.bubble'); if (!b || e.target.closest('button')) return;
    sx = e.clientX; sy = e.clientY;
    timer = setTimeout(() => { held = Date.now(); navigator.vibrate && navigator.vibrate(8); openTapbar(b.closest('.msg').dataset.mid, b); }, 420);
  });
  msgsEl.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) cancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => msgsEl.addEventListener(t, cancel));
  msgsEl.addEventListener('contextmenu', (e) => { if (e.target.closest('.bubble')) e.preventDefault(); });
  msgsEl.addEventListener('dblclick', (e) => { const b = e.target.closest('.bubble'); if (b && !e.target.closest('button')) openTapbar(b.closest('.msg').dataset.mid, b); });
  msgsEl.addEventListener('scroll', closeTapbar, { passive: true });
  return true;
}

export function hideChat() {
  closePlusMenu(); closeTapbar();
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
  $('#btn-compose').innerHTML = ICON.compose;
  $('#btn-group').innerHTML = ICON.groupPlus;
  $('#btn-compose').addEventListener('click', () => openNewChat('dm'));
  $('#btn-group').addEventListener('click', () => openNewChat('group'));
  $('#chats-empty [data-new]').addEventListener('click', () => openNewChat('dm'));
  $('#chats-empty [data-newgroup]').addEventListener('click', () => openNewChat('group'));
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
