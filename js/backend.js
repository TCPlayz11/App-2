// Everything Crew says to the database lives here. It is written against the Firebase
// API once; demo mode swaps in mock-firebase.js, live mode uses the real SDK.
import { firebaseConfig } from './config.js';
import { LIVE, loadSdk } from './sdk.js';

let S; let db; let auth;
export const isDemo = !LIVE;
export const sdk = () => S;
export const database = () => db;

export async function init() {
  S = await loadSdk();
  const app = S.makeApp(firebaseConfig);
  auth = S.makeAuth(app);
  db = S.makeDb(app);
}

/* ---------- helpers ---------- */
const now = () => Date.now();
export const newId = () => now().toString(36) + Math.random().toString(36).slice(2, 8);
export const cleanUsername = (s) => String(s || '').trim().replace(/^@/, '').toLowerCase();
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const dmId = (a, b) => 'dm_' + [a, b].sort().join('_');
const fail = (code, message) => Object.assign(new Error(message || code), { code });

const P = {
  user: (u) => S.doc(db, 'users', u),
  username: (n) => S.doc(db, 'usernames', n),
  friends: (u) => S.collection(db, 'users', u, 'friends'),
  friend: (u, o) => S.doc(db, 'users', u, 'friends', o),
  posts: (u) => S.collection(db, 'users', u, 'posts'),
  post: (u, id) => S.doc(db, 'users', u, 'posts', id),
  comments: (u, pid) => S.collection(db, 'users', u, 'posts', pid, 'comments'),
  comment: (u, pid, id) => S.doc(db, 'users', u, 'posts', pid, 'comments', id),
  request: (from, to) => S.doc(db, 'requests', `${from}_${to}`),
  requests: () => S.collection(db, 'requests'),
  chats: () => S.collection(db, 'chats'),
  chat: (id) => S.doc(db, 'chats', id),
  messages: (id) => S.collection(db, 'chats', id, 'messages'),
  message: (id, mid) => S.doc(db, 'chats', id, 'messages', mid),
};

export function friendly(e) {
  const code = (e && e.code) || '';
  const map = {
    'auth/email-already-in-use': 'That email already has an account. Try signing in.',
    'auth/invalid-email': "That email doesn't look right.",
    'auth/weak-password': 'Pick a longer password (8 characters or more).',
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'Wrong email or password.',
    'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
    'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'auth/operation-not-allowed': 'Email sign-in is not switched on in Firebase yet. See SETUP.md.',
    'auth/requires-recent-login': 'For safety, sign out, sign back in, then try again.',
    'crew/wrong-current': "That isn't your current password.",
    'crew/username-taken': 'That username is taken.',
    'crew/no-user': 'No one has that username.',
    'crew/self': "That's you.",
    'permission-denied': "The database refused that. If this is a fresh setup, the rules in firestore.rules may not be published yet.",
    unavailable: "Can't reach the server right now. Try again in a moment.",
  };
  return map[code] || (e && e.message) || 'Something went wrong.';
}

/* ---------- auth ---------- */
export function onAuth(cb) {
  return S.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid } : null));
}

export async function signIn(email, password) {
  await S.signInWithEmailAndPassword(auth, String(email).trim(), password);
}

export async function signUp({ email, password, username, displayName, pfp }) {
  const name = cleanUsername(username);
  const cred = await S.createUserWithEmailAndPassword(auth, String(email).trim(), password);
  const uid = cred.user.uid;
  try {
    const taken = await S.getDoc(P.username(name));
    if (taken.exists()) throw fail('crew/username-taken');
    const profile = { username: name, displayName: String(displayName).trim(), createdAt: now() };
    if (pfp) profile.pfp = pfp;
    const b = S.writeBatch(db);
    b.set(P.username(name), { uid });
    b.set(P.user(uid), profile);
    await b.commit();
  } catch (e) {
    try { await S.deleteUser(cred.user); } catch { /* ignore */ }
    throw e;
  }
  return uid;
}

export const signOut = () => S.signOut(auth);

// Prove the current password first (Firebase wants a recent sign-in), then set the new one.
export async function changePassword(current, next) {
  const user = auth.currentUser;
  if (!user || !user.email) throw fail('auth/user-not-found');
  try { await S.signInWithEmailAndPassword(auth, user.email, current); }
  catch (e) {
    if (['auth/invalid-credential', 'auth/wrong-password'].includes(e && e.code)) throw fail('crew/wrong-current');
    throw e;
  }
  await S.updatePassword(auth.currentUser, next);
}

// Forgot the password? Firebase emails a link that sets a new one. Nothing is revealed about whether the address has an account.
export async function sendReset(email) {
  const e = String(email).trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw fail('auth/invalid-email');
  await S.sendPasswordResetEmail(auth, e);
}
// Demo mode only (there is no inbox): set a new password right on the phone.
export async function demoResetPassword(email, next) {
  if (!isDemo) throw fail('auth/operation-not-allowed');
  await S.demoResetPassword(email, next);
}
export const currentEmail = () => (auth && auth.currentUser && auth.currentUser.email) || '';

/* ---------- profile ---------- */
export function watchProfile(uid, cb, onErr) {
  return S.onSnapshot(
    P.user(uid),
    (snap) => cb(snap.exists() ? { uid, ...snap.data() } : null),
    (e) => { if (onErr) onErr(e); },
  );
}
export const setDisplayName = (uid, displayName) => S.updateDoc(P.user(uid), { displayName: displayName.trim() });
export const setPfp = (uid, pfp) => S.updateDoc(P.user(uid), { pfp });
export const setPin = (uid, pin) => S.updateDoc(P.user(uid), { pin: { ...pin, at: now() } });
export const clearPin = (uid) => S.updateDoc(P.user(uid), { pin: S.deleteField() });

/* ---------- friends ---------- */
export function watchFriends(uid, cb, onErr) {
  return S.onSnapshot(
    P.friends(uid),
    (snap) => cb(snap.docs.map((d) => ({ uid: d.id, ...d.data() }))),
    (e) => { if (onErr) onErr(e); },
  );
}
export function watchRequests(uid, dir, cb, onErr) {
  const q = S.query(P.requests(), S.where(dir === 'in' ? 'to' : 'from', '==', uid));
  return S.onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { if (onErr) onErr(e); });
}
export async function findUser(username) {
  const name = cleanUsername(username);
  if (!USERNAME_RE.test(name)) return null;
  const snap = await S.getDoc(P.username(name));
  return snap.exists() ? snap.data().uid : null;
}
export async function sendRequest(me, username) {
  const target = await findUser(username);
  if (!target) throw fail('crew/no-user');
  if (target === me.uid) throw fail('crew/self');
  await S.setDoc(P.request(me.uid, target), {
    from: me.uid,
    to: target,
    fromUsername: me.username,
    fromName: me.displayName,
    toUsername: cleanUsername(username),
    createdAt: now(),
  });
  return target;
}
export async function acceptRequest(meUid, req) {
  const b = S.writeBatch(db);
  b.set(P.friend(meUid, req.from), { since: now(), nickname: '' });
  b.set(P.friend(req.from, meUid), { since: now(), nickname: '' });
  b.delete(P.request(req.from, meUid));
  await b.commit();
}
export const deleteRequest = (id) => S.deleteDoc(S.doc(db, 'requests', id));
export async function removeFriend(meUid, other) {
  const b = S.writeBatch(db);
  b.delete(P.friend(meUid, other));
  b.delete(P.friend(other, meUid));
  await b.commit();
}
export const setNickname = (meUid, other, nickname) => S.updateDoc(P.friend(meUid, other), { nickname: nickname.trim().slice(0, 30) });

/* ---------- posts ---------- */
export function watchPosts(uid, cb, onErr, max = 15) {
  const q = S.query(P.posts(uid), S.orderBy('createdAt', 'desc'), S.limit(max));
  return S.onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, uid, ...d.data() }))),
    (e) => { if (onErr) onErr(e); },
  );
}
// A memory is stored as a "post" document: a title, when it happened, a story, and up to 4 photos.
export async function createMemory(uid, { title, when, caption, images }) {
  const data = {
    title: String(title || '').trim().slice(0, 80),
    when: /^\d{4}-\d{2}-\d{2}$/.test(when || '') ? when : '',
    caption: String(caption || '').trim().slice(0, 500),
    images: (images || []).slice(0, 4),
    createdAt: now(),
    likes: [],
  };
  await S.setDoc(P.post(uid, newId()), data);
}
export const deletePost = (uid, id) => S.deleteDoc(P.post(uid, id));
export function setLike(post, meUid, on) {
  return S.updateDoc(P.post(post.uid, post.id), { likes: on ? S.arrayUnion(meUid) : S.arrayRemove(meUid) });
}
export function watchComments(post, cb, onErr) {
  const q = S.query(P.comments(post.uid, post.id), S.orderBy('createdAt', 'asc'), S.limit(100));
  return S.onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { if (onErr) onErr(e); });
}
export const addComment = (post, meUid, text) =>
  S.setDoc(P.comment(post.uid, post.id, newId()), { from: meUid, text: text.trim().slice(0, 500), createdAt: now() });
export const deleteComment = (post, id) => S.deleteDoc(P.comment(post.uid, post.id, id));

/* ---------- chats ---------- */
export function watchChats(uid, cb, onErr) {
  const q = S.query(P.chats(), S.where('memberIds', 'array-contains', uid));
  return S.onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { if (onErr) onErr(e); });
}
// members: [{uid, name}] other than me. One person = a direct chat, more = a group.
export async function createChat(me, members, groupName) {
  const others = members.map((m) => m.uid);
  const isGroup = others.length > 1;
  const id = isGroup ? S.doc(P.chats()).id : dmId(me.uid, others[0]);
  const names = { [me.uid]: me.displayName };
  members.forEach((m) => { names[m.uid] = m.name; });
  const t = now();
  await S.setDoc(P.chat(id), {
    memberIds: [me.uid, ...others],
    names,
    name: isGroup ? String(groupName || '').trim().slice(0, 40) : '',
    isGroup,
    createdBy: me.uid,
    createdAt: t,
    lastText: '',
    lastAt: t,
    lastFrom: '',
  });
  return id;
}
export function watchMessages(chatId, cb, onErr) {
  const q = S.query(P.messages(chatId), S.orderBy('createdAt', 'desc'), S.limit(150));
  return S.onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse()),
    (e) => { if (onErr) onErr(e); },
  );
}
// payload: a string (plain text) or { text, image, poll: {q, options}, event: {title, startsAt, place, note} }
export async function sendMessage(chatId, meUid, payload) {
  const t = now();
  const p = typeof payload === 'string' ? { text: payload } : payload;
  const text = String(p.text || '').trim().slice(0, 2000);
  const msg = { from: meUid, text, createdAt: t, reactions: {} };
  let preview = text;
  if (p.image) { msg.kind = 'image'; msg.image = p.image; preview = text ? `Photo: ${text}` : 'Photo'; }
  else if (p.poll) {
    msg.kind = 'poll';
    msg.poll = { q: String(p.poll.q).trim().slice(0, 120), options: p.poll.options.map((o) => String(o).trim().slice(0, 60)).slice(0, 5) };
    msg.votes = {};
    preview = `Poll: ${msg.poll.q}`;
  } else if (p.event) {
    msg.kind = 'event';
    msg.event = { title: String(p.event.title).trim().slice(0, 80), startsAt: Number(p.event.startsAt), place: String(p.event.place || '').trim().slice(0, 80), note: String(p.event.note || '').trim().slice(0, 200) };
    msg.rsvps = {};
    preview = `Event: ${msg.event.title}`;
  }
  const b = S.writeBatch(db);
  b.set(P.message(chatId, newId()), msg);
  b.update(P.chat(chatId), { lastText: preview.slice(0, 120), lastAt: t, lastFrom: meUid });
  await b.commit();
}
// Poll vote: option index, or null to take your vote back.
export const vote = (chatId, msgId, meUid, idx) =>
  S.updateDoc(P.message(chatId, msgId), { [`votes.${meUid}`]: idx === null ? S.deleteField() : idx });
// Event RSVP: 'going' | 'maybe' | 'no', or null to clear.
export const rsvp = (chatId, msgId, meUid, answer) =>
  S.updateDoc(P.message(chatId, msgId), { [`rsvps.${meUid}`]: answer || S.deleteField() });
export function react(chatId, msgId, meUid, emoji) {
  return S.updateDoc(P.message(chatId, msgId), { [`reactions.${meUid}`]: emoji || S.deleteField() });
}
