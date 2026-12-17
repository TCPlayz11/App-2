import * as B from './backend.js';
import { $, $$, esc, ago, ICON, normalizeLink, hashHue } from './util.js';
import { state, on, nameOf, profileOf, friendList, memories, memoryImages } from './state.js';
import { avatar, safeImg, openSheet, confirmSheet, toast, setBusy } from './ui.js';
import { photoToDataUrl } from './images.js';
import { openChatWith } from './chats.js';
import { openFriends } from './friends.js';

export const PIN_COLORS = ['#FFE8A3', '#FFC9DE', '#CFE8FF', '#CFF5DC', '#E4D4FF', '#FFD7B5'];
const okColor = (c) => (PIN_COLORS.includes(c) ? c : PIN_COLORS[0]);
const pinAge = (at) => { const a = ago(at || Date.now()); return a === 'now' ? 'just now' : /^\d+[mhd]$/.test(a) ? `${a} ago` : `on ${a}`; };

/* =========================================================
   Pins: the row at the top of Memories
   ========================================================= */
function pinPreview(pin, mine) {
  if (!pin) return mine ? `<span class="pin-bubble add">${ICON.plus}<b>Pin</b></span>` : '<span class="pin-bubble none"></span>';
  const text = pin.type === 'song' ? `${ICON.music}<b>${esc(pin.title || 'Song')}</b>` : `<b>${esc(pin.text || '')}</b>`;
  return `<span class="pin-bubble" style="--pc:${okColor(pin.color)}">${text}</span>`;
}

export function renderPins() {
  const host = $('#pins');
  if (!host || !state.me) return;
  const friends = friendList().map((f) => ({ uid: f.uid, profile: f.profile, name: f.name }))
    .filter((f) => f.profile)
    .sort((a, b) => ((b.profile.pin && b.profile.pin.at) || 0) - ((a.profile.pin && a.profile.pin.at) || 0));
  const items = [{ uid: state.uid, profile: state.me, name: 'You', mine: true }, ...friends];
  host.innerHTML = items.map((it) => {
    const pin = it.profile.pin || null;
    return `<button type="button" class="pin" data-uid="${esc(it.uid)}" aria-label="${esc(it.name)}${pin ? ', has a pin' : ''}">
      ${pinPreview(pin, it.mine)}
      <span class="pin-ring${pin ? ' on' : ''}">${avatar({ ...it.profile, uid: it.uid }, { size: 62 })}</span>
      <span class="pin-name">${esc(it.name)}</span></button>`;
  }).join('');
}

export function openPinViewer(uid) {
  const p = profileOf(uid);
  if (!p) return;
  const mine = uid === state.uid;
  if (mine && !p.pin) { openPinEditor(); return; }
  const pin = p.pin;
  const name = nameOf(uid);
  const link = pin && pin.type === 'song' ? normalizeLink(pin.url) : '';
  const card = !pin ? `<p class="sheet-msg">${esc(name)} has nothing pinned right now.</p>`
    : pin.type === 'song'
      ? `<div class="pin-card song" style="--pc:${okColor(pin.color)}"><span class="disc">${ICON.music}</span>
          <div><strong>${esc(pin.title || 'Song')}</strong><span>${esc(pin.artist || '')}</span></div></div>
         ${link ? `<a class="btn ghost" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${ICON.link} Open the song</a>` : ''}`
      : `<div class="pin-card note" style="--pc:${okColor(pin.color)}"><p>${esc(pin.text)}</p></div>`;
  openSheet({
    title: mine ? 'Your pin' : name,
    html: `<div class="pin-view">
      <div class="pin-big">${avatar({ ...p, uid }, { size: 84 })}</div>
      <p class="pin-who">${esc(p.displayName)} <span>@${esc(p.username)}</span></p>
      ${card}
      ${pin ? `<p class="pin-age">Pinned ${esc(pinAge(pin.at))}</p>` : ''}
      <div class="btn-row">${mine
        ? '<button type="button" class="btn primary" data-edit>Change pin</button><button type="button" class="btn ghost" data-clear>Remove</button>'
        : '<button type="button" class="btn primary" data-msg>Message</button>'}</div></div>`,
    onMount(body, ctl) {
      const q = (s) => body.querySelector(s);
      if (mine) {
        q('[data-edit]').addEventListener('click', () => { ctl.close(); openPinEditor(); });
        q('[data-clear]').addEventListener('click', async () => {
          try { await B.clearPin(state.uid); toast('Pin removed'); ctl.close(); } catch (e) { toast(B.friendly(e)); }
        });
      } else {
        q('[data-msg]').addEventListener('click', () => { ctl.close(); openChatWith(uid); });
      }
    },
  });
}

export function openPinEditor() {
  const cur = state.me && state.me.pin;
  let type = (cur && cur.type) || 'note';
  let color = okColor(cur && cur.color);
  openSheet({
    title: 'Pin to your picture',
    html: `<form class="stack" novalidate>
      <div class="seg" role="tablist"><button type="button" data-t="note" role="tab">${ICON.note} Note</button><button type="button" data-t="song" role="tab">${ICON.music} Song</button></div>
      <div data-pane="note"><label class="field"><span>What's up?</span><textarea name="text" rows="3" maxlength="100" placeholder="Say something short">${esc(cur && cur.type === 'note' ? cur.text : '')}</textarea></label><p class="count" data-count></p></div>
      <div data-pane="song"><label class="field"><span>Song</span><input name="title" maxlength="60" value="${esc(cur && cur.type === 'song' ? cur.title : '')}"></label>
        <label class="field"><span>Artist</span><input name="artist" maxlength="60" value="${esc(cur && cur.type === 'song' ? cur.artist : '')}"></label>
        <label class="field"><span>Link (optional)</span><input name="url" inputmode="url" autocapitalize="off" placeholder="Spotify, Apple Music, YouTube..." value="${esc(cur && cur.type === 'song' ? cur.url : '')}"></label></div>
      <div class="swatches" role="radiogroup" aria-label="Pin colour">${PIN_COLORS.map((c) => `<button type="button" class="sw" role="radio" data-c="${c}" style="--pc:${c}" aria-label="Colour ${c}"></button>`).join('')}</div>
      <p class="form-error" role="alert" hidden></p>
      <div class="btn-row">${cur ? '<button type="button" class="btn ghost" data-remove>Remove</button>' : ''}<button class="btn primary" type="submit">Pin it</button></div></form>`,
    onMount(body, ctl) {
      const form = body.querySelector('form');
      const err = body.querySelector('.form-error');
      const sync = () => {
        $$('[data-t]', body).forEach((b) => { b.classList.toggle('on', b.dataset.t === type); b.setAttribute('aria-selected', b.dataset.t === type); });
        $$('[data-pane]', body).forEach((p) => { p.hidden = p.dataset.pane !== type; });
        $$('.sw', body).forEach((s) => { s.classList.toggle('on', s.dataset.c === color); s.setAttribute('aria-checked', s.dataset.c === color); });
        body.querySelector('[data-count]').textContent = `${form.text.value.length}/100`;
      };
      body.addEventListener('click', (e) => {
        const t = e.target.closest('[data-t]'); if (t) { type = t.dataset.t; sync(); }
        const c = e.target.closest('.sw'); if (c) { color = c.dataset.c; sync(); }
      });
      form.text.addEventListener('input', sync);
      sync();
      const rm = body.querySelector('[data-remove]');
      if (rm) rm.addEventListener('click', async () => { try { await B.clearPin(state.uid); ctl.close(); toast('Pin removed'); } catch (e) { toast(B.friendly(e)); } });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        let pin;
        if (type === 'note') {
          const text = form.text.value.trim();
          if (!text) { err.textContent = 'Write a few words first.'; err.hidden = false; return; }
          pin = { type: 'note', text, color };
        } else {
          const title = form.title.value.trim();
          if (!title) { err.textContent = 'Add the song name.'; err.hidden = false; return; }
          const raw = form.url.value.trim();
          const url = normalizeLink(raw);
          if (raw && !url) { err.textContent = 'That link needs to start with http or https.'; err.hidden = false; return; }
          pin = { type: 'song', title, artist: form.artist.value.trim(), url, color };
        }
        const btn = form.querySelector('[type=submit]');
        setBusy(btn, true);
        try { await B.setPin(state.uid, pin); toast('Pinned'); ctl.close(); } catch (x) { err.textContent = B.friendly(x); err.hidden = false; setBusy(btn, false); }
      });
    },
  });
}

/* =========================================================
   Memories (stored as "posts" documents: title, date, story, up to 4 photos)
   ========================================================= */
const els = new Map(); // friends' feed: "uid:id" -> element
const elsMine = new Map(); // my memories on the profile page
let mineLimit = 5;
const imgsOf = (p) => memoryImages(p).map(safeImg).filter(Boolean);
const memTitle = (p) => (p.title || '').trim() || (p.caption || '').trim().split('\n')[0].slice(0, 60) || 'Memory';

function whenLabel(when) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(when || '');
  if (!m) return '';
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function postHtml() {
  return `<article class="post">
    <div class="post-media" data-media></div>
    <header class="post-head"><button type="button" class="who" data-who></button><span class="time"></span>
      <button type="button" class="icon-btn" data-del aria-label="Delete memory" hidden>${ICON.trash}</button></header>
    <p class="cap" data-cap></p>
    <div class="post-actions"><button type="button" class="act like" data-like aria-label="Like"><span class="ic"></span><b></b></button>
      <button type="button" class="act" data-cmt aria-label="Comments">${ICON.comment}<span>Comments</span></button></div></article>`;
}

function fillPost(el, p) {
  const prof = profileOf(p.uid);
  const name = nameOf(p.uid);
  const who = el.querySelector('[data-who]');
  const sig = `${name}|${prof && prof.pfp ? prof.pfp.length : 0}`;
  if (who.dataset.sig !== sig) {
    who.dataset.sig = sig;
    who.dataset.uid = p.uid;
    who.innerHTML = `${avatar({ ...(prof || { displayName: name }), uid: p.uid }, { size: 34 })}<strong>${esc(name)}</strong>`;
  }
  el.querySelector('.time').textContent = ago(p.createdAt);
  el.querySelector('[data-del]').hidden = p.uid !== state.uid;
  const media = el.querySelector('[data-media]');
  const imgs = imgsOf(p);
  if (!media.dataset.built) {
    media.dataset.built = '1';
    const date = whenLabel(p.when);
    const title = `<div class="mem-title">${date ? `<span class="mem-date">${esc(date)}</span>` : ''}<h3>${esc(memTitle(p))}</h3></div>`;
    if (imgs.length) {
      media.innerHTML = `<div class="mem-track">${imgs.map((i) => `<img src="${i}" alt="" draggable="false">`).join('')}</div><div class="mem-shade"></div>${title}
        ${imgs.length > 1 ? `<div class="mem-dots">${imgs.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
        <span class="mem-count">1/${imgs.length}</span>
        <button type="button" class="mem-nav prev" data-nav="-1" aria-label="Previous photo" hidden>${ICON.back}</button>
        <button type="button" class="mem-nav next" data-nav="1" aria-label="Next photo">${ICON.back}</button>` : ''}<i class="burst">${ICON.heartFill}</i>`;
    } else {
      media.classList.add('is-text');
      media.innerHTML = `<div class="textcard" style="--h:${hashHue(memTitle(p))}">${title}</div><i class="burst">${ICON.heartFill}</i>`;
    }
  }
  const cap = el.querySelector('[data-cap]');
  const showCap = !!p.caption && (!!p.title || imgs.length > 0);
  cap.textContent = showCap ? p.caption : '';
  cap.hidden = !showCap;
  const likes = Array.isArray(p.likes) ? p.likes : [];
  const liked = likes.includes(state.uid);
  const btn = el.querySelector('[data-like]');
  btn.classList.toggle('on', liked);
  btn.setAttribute('aria-pressed', liked);
  btn.querySelector('.ic').innerHTML = liked ? ICON.heartFill : ICON.heart;
  btn.querySelector('b').textContent = likes.length ? String(likes.length) : '';
}

// Draw a list of memory cards into a host, reusing elements so photos don't reload.
function syncList(host, list, map) {
  const keep = new Set();
  list.forEach((p, i) => {
    const key = `${p.uid}:${p.id}`;
    keep.add(key);
    let el = map.get(key);
    if (!el) {
      const t = document.createElement('div'); t.innerHTML = postHtml();
      el = t.firstElementChild; el.dataset.key = key; map.set(key, el);
    }
    el._post = p;
    fillPost(el, p);
    if (host.children[i] !== el) host.insertBefore(el, host.children[i] || null);
  });
  for (const [key, el] of map) if (!keep.has(key)) { el.remove(); map.delete(key); }
}

// The Memories tab: what my friends shared.
export function renderFeed() {
  const host = $('#feed');
  if (!host || !state.me) return;
  const list = memories('friends');
  $('#feed-empty').hidden = list.length > 0;
  syncList(host, list, els);
}

// The profile page: my own memories, newest first, a few at a time.
export function renderMine() {
  const host = $('#me-feed');
  if (!host || !state.me) return;
  const all = memories('mine');
  $('#me-empty').hidden = all.length > 0;
  $('#me-more').hidden = all.length <= mineLimit;
  syncList(host, all.slice(0, mineLimit), elsMine);
}

// Jump to a memory. Mine live on the profile page, friends' on the Memories tab.
export function showMemory(uid, id) {
  const find = () => {
    if (uid === state.uid) {
      const idx = memories('mine').findIndex((p) => p.id === id);
      if (idx >= mineLimit) mineLimit = idx + 1;
      renderMine();
    }
    return (uid === state.uid ? elsMine : els).get(`${uid}:${id}`);
  };
  const target = uid === state.uid ? '#me' : '#posts';
  if (location.hash !== target) location.hash = target;
  setTimeout(() => { const el = find(); if (el) el.scrollIntoView({ block: 'center' }); }, 200);
}

function toggleLike(p, force) {
  const liked = (p.likes || []).includes(state.uid);
  if (force === true && liked) return;
  B.setLike(p, state.uid, !liked).catch((e) => toast(B.friendly(e)));
}

export function openComments(p) {
  let stop = () => {};
  openSheet({
    title: 'Comments', tall: true,
    html: '<div class="comments" data-list aria-live="polite"></div><form class="composer-row" novalidate><input name="t" maxlength="500" placeholder="Add a comment" autocomplete="off"><button class="send" type="submit" aria-label="Send">' + ICON.send + '</button></form>',
    onMount(body) {
      const list = body.querySelector('[data-list]');
      const form = body.querySelector('form');
      let rows = [];
      const draw = () => {
        list.innerHTML = rows.length ? rows.map((c) => {
          const can = c.from === state.uid || p.uid === state.uid;
          return `<div class="cmt-row">${avatar({ ...(profileOf(c.from) || { displayName: nameOf(c.from) }), uid: c.from }, { size: 32 })}
            <div><p><strong>${esc(nameOf(c.from))}</strong> ${esc(c.text)}</p><span>${esc(ago(c.createdAt))}</span></div>
            ${can ? `<button type="button" class="icon-btn sm" data-d="${esc(c.id)}" aria-label="Delete comment">${ICON.close}</button>` : ''}</div>`;
        }).join('') : '<p class="empty-line">No comments yet. Say something.</p>';
        list.scrollTop = list.scrollHeight;
      };
      stop = B.watchComments(p, (r) => { rows = r; draw(); }, () => { list.innerHTML = '<p class="empty-line">Could not load comments.</p>'; });
      list.addEventListener('click', (e) => {
        const d = e.target.closest('[data-d]');
        if (d) B.deleteComment(p, d.dataset.d).catch((x) => toast(B.friendly(x)));
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const t = form.t.value.trim();
        if (!t) return;
        form.t.value = '';
        try { await B.addComment(p, state.uid, t); } catch (x) { form.t.value = t; toast(B.friendly(x)); }
      });
    },
    onClose() { stop(); },
  });
}

const MAX_PHOTOS = 4;

export function openNewMemory() {
  const photos = [];
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  openSheet({
    title: 'New memory', tall: true,
    html: `<form class="stack" novalidate>
      <label class="field"><span>What was it?</span><input name="title" maxlength="80" placeholder="Lake Placid weekend" autocomplete="off"></label>
      <label class="field"><span>When (optional)</span><input name="when" type="date" max="${today}"></label>
      <div><div class="photo-grid" data-grid></div><p class="count" data-pcount></p></div>
      <input type="file" accept="image/*" multiple hidden data-file>
      <label class="field"><span>The story (optional)</span><textarea name="caption" rows="3" maxlength="500" placeholder="What happened? Who was there?"></textarea></label>
      <p class="form-error" role="alert" hidden></p>
      <button class="btn primary big" type="submit">Save memory</button></form>`,
    onMount(body, ctl) {
      const form = body.querySelector('form');
      const err = body.querySelector('.form-error');
      const grid = body.querySelector('[data-grid]');
      const file = body.querySelector('[data-file]');
      const draw = () => {
        grid.innerHTML = photos.map((src, i) => `<div class="ph"><img src="${src}" alt="Photo ${i + 1}"><button type="button" data-rm="${i}" aria-label="Remove photo ${i + 1}">${ICON.close}</button></div>`).join('')
          + (photos.length < MAX_PHOTOS ? `<button type="button" class="add" data-pick>${ICON.camera}<span>${photos.length ? 'Add more' : 'Add photos'}</span></button>` : '');
        body.querySelector('[data-pcount]').textContent = photos.length ? `${photos.length}/${MAX_PHOTOS} photos` : '';
      };
      draw();
      grid.addEventListener('click', (e) => {
        if (e.target.closest('[data-pick]')) file.click();
        const rm = e.target.closest('[data-rm]');
        if (rm) { photos.splice(+rm.dataset.rm, 1); draw(); }
      });
      file.addEventListener('change', async () => {
        const picked = [...file.files].slice(0, MAX_PHOTOS - photos.length);
        file.value = '';
        if (!picked.length) return;
        grid.classList.add('busy'); err.hidden = true;
        try {
          for (const f of picked) photos.push(await photoToDataUrl(f, { size: 1000, quality: 0.72, maxChars: 190000 }));
        } catch (x) { err.textContent = x.message; err.hidden = false; }
        grid.classList.remove('busy'); draw();
      });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = form.title.value.trim();
        if (!title) { err.textContent = 'Give it a title first.'; err.hidden = false; return; }
        const btn = form.querySelector('[type=submit]');
        setBusy(btn, true, 'Saving');
        try {
          await B.createMemory(state.uid, { title, when: form.when.value, caption: form.caption.value, images: photos });
          ctl.close(); toast('Memory saved');
          if (location.hash !== '#me') location.hash = '#me';
          setTimeout(() => { renderMine(); const sec = $('#me-memories'); if (sec) sec.scrollIntoView({ block: 'start' }); }, 220);
        } catch (x) { err.textContent = B.friendly(x); err.hidden = false; setBusy(btn, false, 'Save memory'); }
      });
    },
  });
}

export function initPosts() {
  $('#pins').addEventListener('click', (e) => {
    const b = e.target.closest('.pin'); if (b) openPinViewer(b.dataset.uid);
  });

  // The same card behaviour on the Memories tab and on the profile page.
  const wire = (listEl) => {
    listEl.addEventListener('click', async (e) => {
      const el = e.target.closest('.post'); if (!el) return;
      const p = el._post;
      const nav = e.target.closest('[data-nav]');
      if (nav) {
        const track = el.querySelector('.mem-track');
        if (track) {
          const n = track.children.length; const w = track.clientWidth;
          const cur = track._to != null ? track._to : Math.round(track.scrollLeft / Math.max(1, w));
          track._to = Math.max(0, Math.min(n - 1, cur + Number(nav.dataset.nav)));
          track.scrollTo({ left: track._to * w, behavior: 'smooth' });
          clearTimeout(track._toT); track._toT = setTimeout(() => { track._to = null; }, 600);
        }
        return;
      }
      if (e.target.closest('[data-like]')) toggleLike(p);
      else if (e.target.closest('[data-cmt]')) openComments(p);
      else if (e.target.closest('[data-who]')) openPinViewer(p.uid);
      else if (e.target.closest('[data-del]')) {
        if (await confirmSheet({ title: 'Delete this memory?', message: 'It will be gone for everyone.' })) {
          B.deletePost(p.uid, p.id).catch((x) => toast(B.friendly(x)));
        }
      }
    });
    // swiping through photos: keep the dots, the 1/3 counter and the arrows in step
    listEl.addEventListener('scroll', (e) => {
      const t = e.target;
      if (!t.classList || !t.classList.contains('mem-track')) return;
      const n = t.children.length;
      const i = Math.min(n - 1, Math.round(t.scrollLeft / Math.max(1, t.clientWidth)));
      const media = t.parentElement;
      media.querySelectorAll('.mem-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
      const c = media.querySelector('.mem-count'); if (c) c.textContent = `${i + 1}/${n}`;
      const pv = media.querySelector('.mem-nav.prev'); if (pv) pv.hidden = i === 0;
      const nx = media.querySelector('.mem-nav.next'); if (nx) nx.hidden = i >= n - 1;
    }, true);
    // double-tap the picture to like (a swipe or an arrow tap doesn't count)
    let lastTap = 0; let lastEl = null; let sx = 0; let sy = 0;
    listEl.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
    listEl.addEventListener('pointerup', (e) => {
      if (e.target.closest('[data-nav]')) { lastTap = 0; return; }
      const media = e.target.closest('[data-media]'); if (!media) return;
      if (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10) { lastTap = 0; return; }
      const now = Date.now();
      if (lastEl === media && now - lastTap < 320) {
        const el = media.closest('.post');
        media.classList.remove('pop'); void media.offsetWidth; media.classList.add('pop');
        toggleLike(el._post, true);
        lastTap = 0;
      } else { lastTap = now; lastEl = media; }
    });
  };
  wire($('#feed')); wire($('#me-feed'));

  $('#fab-post').addEventListener('click', openNewMemory);
  $('#feed-empty [data-add]').addEventListener('click', openFriends);
  $('#feed-empty [data-post]').addEventListener('click', openNewMemory);
  $('#me-add').addEventListener('click', openNewMemory);
  $('#me-empty [data-post]').addEventListener('click', openNewMemory);
  $('#me-more').addEventListener('click', () => { mineLimit += 6; renderMine(); });

  const redraw = () => { renderFeed(); if (state.tab === 'me') renderMine(); };
  on('me', () => { renderPins(); redraw(); });
  on('friends', () => { renderPins(); redraw(); });
  on('posts', redraw);
  setInterval(() => { if (state.me && !document.hidden) redraw(); }, 60000);
}
