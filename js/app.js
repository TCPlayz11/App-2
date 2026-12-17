import * as B from './backend.js';
import { $, $$, esc, ICON } from './util.js';
import { state, on, emit, resetState, unreadCount } from './state.js';
import { applyTheme, savedThemeId } from './themes.js';
import { initFx } from './fx.js';
import { trackViewport, avatar, toast, closeAllSheets, logError, trackErrors, setGuides } from './ui.js';
import { renderAuth, authFlow } from './auth.js';
import { initPosts } from './posts.js';
import { initChats, renderChatList, showChat, hideChat } from './chats.js';
import { openFriends, mountBadge } from './friends.js';
import { initMe, enterMe } from './me.js';

let subs = [];          // listeners that live as long as the sign-in
const profSubs = {};    // friend uid -> unsubscribe (profiles)
const postSubs = {};    // uid -> unsubscribe (posts)
let stopBots = null;
let missingTimer = 0;
let pendingChat = null;
let reported = false;

/* ---------- screens ---------- */
const show = (id) => {
  ['#boot', '#auth', '#app'].forEach((s) => { $(s).hidden = s !== id; });
  document.body.classList.toggle('in-app', id === '#app');
};

function fatal(message, { retry = true } = {}) {
  show('#boot');
  $('#boot').innerHTML = `<div class="boot-card"><p>${esc(message)}</p>
    <div class="btn-row">${retry ? '<button class="btn primary" data-retry>Try again</button>' : ''}<button class="btn ghost" data-out>Sign out</button></div></div>`;
  const r = $('#boot [data-retry]'); if (r) r.addEventListener('click', () => location.reload());
  $('#boot [data-out]').addEventListener('click', () => { B.signOut().finally(() => location.reload()); });
}

function reportError(e) {
  logError(`${(e && e.code) || ''} ${(e && e.message) || e}`.trim());
  if (reported) return;
  reported = true;
  toast(e && e.code === 'permission-denied'
    ? "The database said no. Publish firestore.rules in Firebase, then reload."
    : B.friendly(e), { ms: 6000 });
}

/* ---------- tabs and routing ---------- */
function setTab(name) {
  state.tab = name;
  $('#tab-posts').hidden = name !== 'posts';
  $('#tab-chats').hidden = name !== 'chats';
  $('#tab-me').hidden = name !== 'me';
  $$('.tabbar [data-tab]').forEach((b) => {
    const on_ = b.dataset.tab === name;
    b.classList.toggle('on', on_); b.setAttribute('aria-selected', on_);
  });
  $('#fab-post').hidden = name !== 'posts';
  $('#app').dataset.tab = name;
  if (name === 'me') enterMe();
}

function route() {
  if (!state.uid || !state.me) return;
  const h = location.hash.slice(1);
  if (h.startsWith('chat/')) {
    const id = decodeURIComponent(h.slice(5));
    setTab('chats');
    if (!showChat(id)) {
      pendingChat = id;
      setTimeout(() => { if (pendingChat === id) { pendingChat = null; toast("Couldn't open that chat."); if (location.hash === `#chat/${id}`) location.hash = '#chats'; } }, 3500);
    } else pendingChat = null;
  } else {
    pendingChat = null;
    hideChat();
    setTab(h === 'chats' ? 'chats' : h === 'me' ? 'me' : 'posts');
  }
}

function updateChrome() {
  $('#tab-dot').hidden = unreadCount() === 0;
  mountBadge();
  if (state.me) $('#tab-icon-me').innerHTML = avatar({ ...state.me, uid: state.uid }, { size: 30 });
}

/* ---------- session: start and stop everything that listens ---------- */
function syncFriendSubs(list) {
  const map = {};
  list.forEach((d) => {
    const prev = state.friends[d.uid];
    map[d.uid] = { uid: d.uid, nickname: d.nickname || '', since: d.since, profile: prev ? prev.profile : null };
  });
  state.friends = map;
  Object.keys(profSubs).forEach((u) => { if (!map[u]) { profSubs[u](); delete profSubs[u]; } });
  Object.keys(postSubs).forEach((u) => { if (u !== state.uid && !map[u]) { postSubs[u](); delete postSubs[u]; delete state.posts[u]; } });
  Object.keys(map).forEach((u) => {
    if (!profSubs[u]) {
      profSubs[u] = B.watchProfile(u, (p) => { if (state.friends[u]) { state.friends[u].profile = p; emit('friends'); updateChrome(); } }, () => {});
    }
    if (!postSubs[u]) {
      postSubs[u] = B.watchPosts(u, (posts) => { state.posts[u] = posts; emit('posts'); }, () => {});
    }
  });
  emit('friends');
}

async function startSession(uid) {
  state.uid = uid;
  show('#boot');
  $('#boot').innerHTML = '<div class="boot-card"><div class="spin"></div><p>Setting things up</p></div>';
  missingTimer = setTimeout(() => fatal("Your profile wasn't found. Sign out and make a new account, or check your Firebase setup."), 8000);

  let first = true;
  subs.push(B.watchProfile(uid, async (p) => {
    if (!p) return;
    clearTimeout(missingTimer);
    state.me = p;
    if (first) {
      first = false;
      if (B.isDemo) {
        const demo = await import('./demo.js');
        await demo.seedDemo({ uid, displayName: p.displayName });
        stopBots = demo.startBots({ uid, displayName: p.displayName });
      }
      postSubs[uid] = B.watchPosts(uid, (posts) => { state.posts[uid] = posts; emit('posts'); }, reportError, 60);
      show('#app');
      route();
    }
    emit('me'); updateChrome();
  }, reportError));
  subs.push(B.watchFriends(uid, syncFriendSubs, reportError));
  subs.push(B.watchRequests(uid, 'in', (r) => { state.reqIn = r; emit('requests'); updateChrome(); }, reportError));
  subs.push(B.watchRequests(uid, 'out', (r) => { state.reqOut = r; emit('requests'); }, reportError));
  subs.push(B.watchChats(uid, (c) => {
    state.chats = c; emit('chats'); updateChrome();
    if (pendingChat) route();
  }, reportError));
}

function stopSession() {
  clearTimeout(missingTimer);
  subs.forEach((s) => s()); subs = [];
  Object.values(profSubs).forEach((s) => s()); Object.keys(profSubs).forEach((k) => delete profSubs[k]);
  Object.values(postSubs).forEach((s) => s()); Object.keys(postSubs).forEach((k) => delete postSubs[k]);
  if (stopBots) { stopBots(); stopBots = null; }
  closeAllSheets(); hideChat(); resetState(); reported = false; setGuides(false);
  $('#feed').innerHTML = ''; $('#pins').innerHTML = ''; $('#chat-list').innerHTML = ''; $('#me-top').innerHTML = '';
}

function handleAuth(user) {
  if (authFlow.busy) return;
  if (user && state.uid === user.uid) return;
  stopSession();
  if (!user) {
    show('#auth');
    renderAuth($('#auth'), { demo: B.isDemo, onDone: (uid) => handleAuth({ uid }) });
    if (location.hash) history.replaceState(null, '', location.pathname);
    return;
  }
  startSession(user.uid);
}

/* ---------- service worker (network-first, so updates arrive quickly) ---------- */
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const had = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had || reloaded) return;
    if (document.body.classList.contains('sheet-open') || document.body.classList.contains('chat-open')) return;
    reloaded = true; location.reload();
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
}

/* ---------- boot ---------- */
async function boot() {
  applyTheme(savedThemeId(), { save: false });
  initFx($('#fx'));
  applyTheme(savedThemeId(), { save: false });
  trackErrors();
  trackViewport();
  registerSW();

  $('#btn-friends').innerHTML = ICON.people;
  $('#tab-icon-posts').innerHTML = ICON.posts;
  $('#tab-icon-chats').innerHTML = ICON.chats;
  $('#fab-post').innerHTML = ICON.plus;

  try { await B.init(); } catch (e) {
    console.error(e);
    fatal('Crew could not start. If you just added your Firebase keys, check js/config.js for typos.');
    return;
  }

  if (B.isDemo) await (await import('./demo.js')).seedBots();
  initPosts(); initChats(); initMe();
  $('#btn-friends').addEventListener('click', openFriends);
  $$('.tabbar [data-tab]').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.tab;
    if (t === state.tab && !location.hash.startsWith('#chat/')) { $(`#tab-${t}`).scrollTo({ top: 0, behavior: 'smooth' }); return; }
    location.hash = `#${t}`;
  }));
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.me) { renderChatList(); } });
  on('requests', updateChrome);

  B.onAuth(handleAuth);
}

boot();
