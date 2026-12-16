// The app's live data in one place. Backend listeners write into it,
// screens listen for the event names and redraw.
export const state = {
  uid: null,
  me: null,          // my profile doc
  friends: {},       // uid -> { uid, nickname, since, profile }
  reqIn: [],
  reqOut: [],
  posts: {},         // uid -> [post]
  chats: [],
  tab: 'posts',
  memTab: (() => { try { return localStorage.getItem('crew.memtab') === 'mine' ? 'mine' : 'friends'; } catch { return 'friends'; } })(),
};

const subs = {};
export function on(evt, fn) {
  (subs[evt] = subs[evt] || new Set()).add(fn);
  return () => subs[evt].delete(fn);
}
export function emit(evt) {
  if (subs[evt]) [...subs[evt]].forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
}

export function resetState() {
  state.uid = null; state.me = null; state.friends = {}; state.reqIn = []; state.reqOut = [];
  state.posts = {}; state.chats = [];
}

export const profileOf = (uid) => (uid === state.uid ? state.me : (state.friends[uid] && state.friends[uid].profile) || null);

// Name to show for someone: my nickname for them, else their display name.
export function nameOf(uid, chat) {
  if (uid === state.uid) return 'You';
  const f = state.friends[uid];
  if (f) return f.nickname || (f.profile && f.profile.displayName) || (f.profile && `@${f.profile.username}`) || 'Friend';
  if (chat && chat.names && chat.names[uid]) return chat.names[uid];
  return 'Someone';
}

export function friendList() {
  return Object.values(state.friends)
    .map((f) => ({ ...f, name: nameOf(f.uid) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Memories to show: 'mine' = only mine, 'friends' = everyone else's. Newest first.
export function memories(kind) {
  return Object.entries(state.posts)
    .filter(([uid]) => (kind === 'mine' ? uid === state.uid : uid !== state.uid))
    .flatMap(([, list]) => list)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 60);
}
export const memoryImages = (p) => (Array.isArray(p.images) ? p.images : (p.image ? [p.image] : []));

/* ---------- unread (kept on this device) ---------- */
const seenKey = () => `crew.seen.${state.uid}`;
const readSeen = () => { try { return JSON.parse(localStorage.getItem(seenKey())) || {}; } catch { return {}; } };
export function markSeen(chat) {
  const s = readSeen();
  if ((s[chat.id] || 0) >= chat.lastAt) return;
  s[chat.id] = chat.lastAt;
  try { localStorage.setItem(seenKey(), JSON.stringify(s)); } catch { /* ignore */ }
}
export function isUnread(chat) {
  if (!chat.lastText || chat.lastFrom === state.uid) return false;
  return chat.lastAt > (readSeen()[chat.id] || 0);
}
export const unreadCount = () => state.chats.filter(isUnread).length;

export function chatTitle(chat) {
  if (chat.isGroup) {
    if (chat.name) return chat.name;
    const names = chat.memberIds.filter((u) => u !== state.uid).map((u) => nameOf(u, chat).split(' ')[0]);
    return names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '');
  }
  const other = chat.memberIds.find((u) => u !== state.uid);
  return nameOf(other, chat);
}
