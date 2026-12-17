// A tiny stand-in for the parts of the Firebase SDK that Crew uses.
// It keeps everything in this phone's localStorage so the app works in demo mode.
// The function names and shapes match the real SDK on purpose: backend.js is
// written once and runs against either.

export const isMock = true;

const DB_KEY = 'crew.demo.db.v1';
const AUTH_KEY = 'crew.demo.auth.v1';

/* ---------- storage ---------- */
let docs = {};
try { docs = JSON.parse(localStorage.getItem(DB_KEY) || '{}') || {}; } catch { docs = {}; }
let saveTimer = 0;
let dirty = false;
// Write the pretend database to localStorage. Called on a short timer, and right away when the page is leaving,
// so a reload can't drop the last few writes.
export function flush() {
  clearTimeout(saveTimer);
  if (!dirty) return;
  dirty = false;
  try { localStorage.setItem(DB_KEY, JSON.stringify(docs)); } catch { /* storage full: demo only */ }
}
function persist() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 150);
}
addEventListener('pagehide', flush);
addEventListener('beforeunload', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const listeners = new Set();

/* ---------- field values ---------- */
const FV = Symbol('fv');
export const arrayUnion = (...v) => ({ [FV]: 'union', v });
export const arrayRemove = (...v) => ({ [FV]: 'remove', v });
export const deleteField = () => ({ [FV]: 'delete' });
const isFV = (x) => x && typeof x === 'object' && FV in x;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function resolveValue(old, val) {
  if (!isFV(val)) return clone(val);
  if (val[FV] === 'union') {
    const out = Array.isArray(old) ? [...old] : [];
    for (const v of val.v) if (!out.some((o) => same(o, v))) out.push(clone(v));
    return out;
  }
  if (val[FV] === 'remove') return (Array.isArray(old) ? old : []).filter((o) => !val.v.some((v) => same(o, v)));
  return undefined; // delete
}

function resolveObject(old, obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (isFV(v)) {
      const r = resolveValue(old && old[k], v);
      if (r !== undefined) out[k] = r;
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = resolveObject(old && old[k], v);
    } else {
      out[k] = clone(v);
    }
  }
  return out;
}

function applyUpdate(existing, patch) {
  const out = clone(existing) || {};
  for (const [key, val] of Object.entries(patch)) {
    const parts = key.split('.');
    let node = out;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!node[parts[i]] || typeof node[parts[i]] !== 'object') node[parts[i]] = {};
      node = node[parts[i]];
    }
    const last = parts[parts.length - 1];
    if (isFV(val)) {
      const r = resolveValue(node[last], val);
      if (r === undefined) delete node[last]; else node[last] = r;
    } else if (val && typeof val === 'object' && !Array.isArray(val)) {
      node[last] = resolveObject(node[last], val);
    } else {
      node[last] = clone(val);
    }
  }
  return out;
}

/* ---------- refs ---------- */
const autoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const docRef = (path) => ({ type: 'doc', path, id: path.split('/').pop() });
const colRef = (path) => ({ type: 'col', path, id: path.split('/').pop() });

export function doc(base, ...segs) {
  if (base && base.type === 'col') return docRef(`${base.path}/${segs[0] || autoId()}`);
  const path = segs.join('/');
  return docRef(base && base.type === 'doc' ? `${base.path}/${path}` : path);
}
export function collection(base, ...segs) {
  const path = segs.join('/');
  return colRef(base && base.type === 'doc' ? `${base.path}/${path}` : path);
}

export const where = (field, op, value) => ({ kind: 'where', field, op, value });
export const orderBy = (field, dir = 'asc') => ({ kind: 'order', field, dir });
export const limit = (n) => ({ kind: 'limit', n });
export function query(col, ...cons) {
  return { type: 'query', col, cons };
}

const getField = (data, field) => field.split('.').reduce((o, k) => (o == null ? undefined : o[k]), data);

function runQuery(q) {
  const col = q.type === 'query' ? q.col : q;
  const prefix = col.path + '/';
  let rows = Object.keys(docs)
    .filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
    .map((p) => ({ path: p, data: docs[p] }));
  const cons = q.type === 'query' ? q.cons : [];
  for (const c of cons) {
    if (c.kind !== 'where') continue;
    rows = rows.filter(({ data }) => {
      const v = getField(data, c.field);
      if (c.op === '==') return same(v, c.value);
      if (c.op === 'array-contains') return Array.isArray(v) && v.some((x) => same(x, c.value));
      if (c.op === 'in') return c.value.some((x) => same(x, v));
      throw new Error('mock: unsupported operator ' + c.op);
    });
  }
  const orders = cons.filter((c) => c.kind === 'order');
  if (orders.length) {
    rows.sort((a, b) => {
      for (const o of orders) {
        const x = getField(a.data, o.field);
        const y = getField(b.data, o.field);
        if (x === y) continue;
        const r = x > y ? 1 : -1;
        return o.dir === 'desc' ? -r : r;
      }
      return a.path < b.path ? -1 : 1;
    });
  } else {
    rows.sort((a, b) => (a.path < b.path ? -1 : 1));
  }
  const lim = cons.find((c) => c.kind === 'limit');
  if (lim) rows = rows.slice(0, lim.n);
  return rows;
}

const docSnap = (path) => {
  const data = docs[path];
  return {
    id: path.split('/').pop(),
    ref: docRef(path),
    exists: () => data !== undefined,
    data: () => clone(data),
  };
};
const querySnap = (q) => {
  const list = runQuery(q).map((r) => docSnap(r.path));
  return { docs: list, size: list.length, empty: list.length === 0, forEach: (fn) => list.forEach(fn) };
};

/* ---------- reads ---------- */
export async function getDoc(ref) { return docSnap(ref.path); }

export function onSnapshot(target, cb, errCb) {
  const compute = () => (target.type === 'doc' ? docSnap(target.path) : querySnap(target));
  const sig = () => (target.type === 'doc'
    ? JSON.stringify(docs[target.path] ?? null)
    : JSON.stringify(runQuery(target)));
  const entry = { last: null, dead: false };
  entry.fire = () => {
    if (entry.dead) return;
    const s = sig();
    if (s === entry.last) return;
    entry.last = s;
    try { cb(compute()); } catch (e) { if (errCb) errCb(e); else console.error(e); }
  };
  listeners.add(entry);
  setTimeout(entry.fire, 0);
  return () => { entry.dead = true; listeners.delete(entry); };
}

function notify() {
  persist();
  for (const l of [...listeners]) l.fire();
}

/* ---------- writes ---------- */
function writeSet(path, data, opts) {
  docs[path] = opts && opts.merge ? applyUpdate(docs[path], data) : resolveObject(undefined, data);
}
function writeUpdate(path, patch) {
  if (docs[path] === undefined) {
    const e = new Error('No document to update: ' + path);
    e.code = 'not-found';
    throw e;
  }
  docs[path] = applyUpdate(docs[path], patch);
}
function writeDelete(path) {
  delete docs[path];
}

export async function setDoc(ref, data, opts) { writeSet(ref.path, data, opts); notify(); }
export async function updateDoc(ref, patch) { writeUpdate(ref.path, patch); notify(); }
export async function deleteDoc(ref) { writeDelete(ref.path); notify(); }

export function writeBatch() {
  const ops = [];
  const b = {
    set(ref, data, opts) { ops.push(() => writeSet(ref.path, data, opts)); return b; },
    update(ref, patch) { ops.push(() => writeUpdate(ref.path, patch)); return b; },
    delete(ref) { ops.push(() => writeDelete(ref.path)); return b; },
    async commit() {
      const backup = clone(docs);
      try { ops.forEach((op) => op()); } catch (e) { docs = backup; throw e; }
      notify();
    },
  };
  return b;
}

/* ---------- app, db, auth ---------- */
export const makeApp = () => ({ mock: true });
export const makeDb = () => ({ mock: true });
export const makeAuth = () => ({
  mock: true,
  get currentUser() {
    const a = readAuth();
    if (!a.current) return null;
    const email = Object.keys(a.users).find((k) => a.users[k].uid === a.current);
    return email ? { uid: a.current, email } : null;
  },
});

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('crew-demo:' + text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const readAuth = () => {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY)) || { users: {}, current: null }; } catch { return { users: {}, current: null }; }
};
const writeAuth = (a) => { try { localStorage.setItem(AUTH_KEY, JSON.stringify(a)); } catch { /* ignore */ } };
const authSubs = new Set();
const authErr = (code) => Object.assign(new Error(code), { code });
const fireAuth = () => {
  const a = readAuth();
  const user = a.current ? { uid: a.current } : null;
  authSubs.forEach((fn) => fn(user));
};

export function onAuthStateChanged(_auth, cb) {
  authSubs.add(cb);
  setTimeout(() => {
    const a = readAuth();
    cb(a.current ? { uid: a.current } : null);
  }, 0);
  return () => authSubs.delete(cb);
}
export async function createUserWithEmailAndPassword(_auth, email, password) {
  const key = String(email).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(key)) throw authErr('auth/invalid-email');
  if (String(password).length < 6) throw authErr('auth/weak-password');
  const a = readAuth();
  if (a.users[key]) throw authErr('auth/email-already-in-use');
  const uid = 'u' + autoId();
  a.users[key] = { uid, hash: await sha(password) };
  a.current = uid;
  writeAuth(a);
  fireAuth();
  return { user: { uid } };
}
export async function signInWithEmailAndPassword(_auth, email, password) {
  const key = String(email).trim().toLowerCase();
  const a = readAuth();
  const u = a.users[key];
  if (!u || u.hash !== await sha(password)) throw authErr('auth/invalid-credential');
  a.current = u.uid;
  writeAuth(a);
  fireAuth();
  return { user: { uid: u.uid } };
}
export async function updatePassword(user, next) {
  if (String(next).length < 6) throw authErr('auth/weak-password');
  const a = readAuth();
  const key = Object.keys(a.users).find((k) => a.users[k].uid === user.uid);
  if (!key) throw authErr('auth/user-not-found');
  a.users[key].hash = await sha(next);
  writeAuth(a);
}
// Demo mode has no inbox, so this only checks the address. demoResetPassword is what actually works in the demo.
export async function sendPasswordResetEmail(_auth, email) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email).trim())) throw authErr('auth/invalid-email');
}
// Demo only: everything is on this phone anyway, so a new password can be set without the old one.
export async function demoResetPassword(email, next) {
  if (String(next).length < 6) throw authErr('auth/weak-password');
  const a = readAuth();
  const u = a.users[String(email).trim().toLowerCase()];
  if (!u) throw authErr('auth/user-not-found');
  u.hash = await sha(next);
  writeAuth(a);
}
export async function signOut() {
  const a = readAuth();
  a.current = null;
  writeAuth(a);
  fireAuth();
}
export async function deleteUser(user) {
  const a = readAuth();
  for (const k of Object.keys(a.users)) if (a.users[k].uid === user.uid) delete a.users[k];
  a.current = null;
  writeAuth(a);
  fireAuth();
}

/* ---------- demo helpers ---------- */
export function wipeDemo() {
  docs = {};
  try { localStorage.removeItem(DB_KEY); localStorage.removeItem(AUTH_KEY); } catch { /* ignore */ }
}
