// Demo mode only: pretend friends so you can try every screen before Firebase is set up.
// Nothing here runs in live mode.
import * as B from './backend.js';

const BOTS = [
  { uid: 'bot_maya', username: 'maya', displayName: 'Maya Chen', pin: { type: 'song', title: 'Midnight City', artist: 'M83', url: '', color: '#CFE8FF' } },
  { uid: 'bot_theo', username: 'theo', displayName: 'Theo Park', pin: { type: 'note', text: 'free after 6. who is hooping?', color: '#FFE8A3' } },
  { uid: 'bot_jordan', username: 'jordan', displayName: 'Jordan Reyes' },
  { uid: 'bot_sam', username: 'sam', displayName: 'Sam Okafor', pin: { type: 'note', text: 'finals week survival mode', color: '#FFC9DE' } },
];
const KAI = { uid: 'bot_kai', username: 'kai', displayName: 'Kai Morgan' }; // has sent you an invite
const RILEY = { uid: 'bot_riley', username: 'riley', displayName: 'Riley Brooks', pin: { type: 'note', text: 'new here. hi', color: '#CFF5DC' } }; // add @riley to see an invite get accepted
const ALL = [...BOTS, KAI, RILEY];

const REPLIES = {
  bot_maya: ['ha okay yes', 'wait that is so good', 'sending you a song later', 'lol i was literally about to text you', 'i am in', 'say less'],
  bot_theo: ['bet', 'lemme check my schedule', 'nahh you are cooking', 'down. what time', 'ok but only if there is pizza', 'haha fr'],
  bot_jordan: ['lol', 'cannot tonight, maybe saturday?', 'wait really', 'that is wild', 'i will bring snacks', 'okay okay'],
  bot_sam: ['ok that is actually a great idea', 'who is driving', 'i am so tired but yes', 'mood', 'no way', 'put it on the calendar'],
};
const REACTS = ['❤️', '😂', '👍', '‼️'];

function art(seed, w = 720, h = 900) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const hue = (seed * 47) % 360;
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, `hsl(${hue},80%,72%)`);
  bg.addColorStop(0.55, `hsl(${(hue + 40) % 360},75%,62%)`);
  bg.addColorStop(1, `hsl(${(hue + 90) % 360},60%,38%)`);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = `hsla(${(hue + 20) % 360},100%,88%,.9)`;
  g.beginPath(); g.arc(w * (0.3 + (seed % 4) * 0.15), h * 0.3, w * 0.16, 0, 6.2832); g.fill();
  for (let i = 0; i < 3; i++) {
    g.fillStyle = `hsla(${(hue + 120 + i * 25) % 360},55%,${22 + i * 8}%,${0.55 + i * 0.15})`;
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 20) g.lineTo(x, h * (0.62 + i * 0.11) + Math.sin(x / w * (4 + i) + seed + i) * 34);
    g.lineTo(w, h); g.closePath(); g.fill();
  }
  return c.toDataURL('image/jpeg', 0.6);
}

function pfp(name, hue) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, `hsl(${hue},75%,62%)`); grad.addColorStop(1, `hsl(${(hue + 50) % 360},70%,48%)`);
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff'; g.font = '700 56px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name.split(' ').map((p) => p[0]).join('').slice(0, 2), 64, 68);
  return c.toDataURL('image/jpeg', 0.8);
}

// Profiles for the pretend friends. Written before anyone can sign up, so their usernames are taken.
export async function seedBots() {
  const S = B.sdk(); const db = B.database();
  if ((await S.getDoc(S.doc(db, 'usernames', 'maya'))).exists()) return;
  const mins = (m) => Date.now() - m * 60000;
  const b = S.writeBatch(db);
  ALL.forEach((bot, i) => {
    const prof = { username: bot.username, displayName: bot.displayName, createdAt: mins(5000), pfp: pfp(bot.displayName, (i * 63 + 20) % 360) };
    if (bot.pin) prof.pin = { ...bot.pin, at: mins(40 + i * 25) };
    b.set(S.doc(db, 'users', bot.uid), prof);
    b.set(S.doc(db, 'usernames', bot.username), { uid: bot.uid });
  });
  await b.commit();
  if (S.flush) S.flush();
}

export async function seedDemo(me) {
  const flag = `crew.demo.seeded.${me.uid}`;
  if (localStorage.getItem(flag)) return;
  await seedBots();
  const S = B.sdk(); const db = B.database();
  const t = Date.now();
  const mins = (m) => t - m * 60000;
  const b = S.writeBatch(db);

  BOTS.forEach((bot) => {
    b.set(S.doc(db, 'users', me.uid, 'friends', bot.uid), { since: mins(3000), nickname: '' });
    b.set(S.doc(db, 'users', bot.uid, 'friends', me.uid), { since: mins(3000), nickname: '' });
  });
  b.set(S.doc(db, 'requests', `${KAI.uid}_${me.uid}`), { from: KAI.uid, to: me.uid, fromUsername: KAI.username, fromName: KAI.displayName, createdAt: mins(12) });

  const post = (bot, id, caption, ago, likes, seed) => b.set(S.doc(db, 'users', bot.uid, 'posts', id), { caption, image: art(seed), createdAt: mins(ago), likes });
  post(BOTS[0], 'p1', 'golden hour behind the gym', 35, [BOTS[1].uid, BOTS[3].uid], 3);
  post(BOTS[1], 'p2', 'who took this and why is it so good', 190, [BOTS[0].uid], 7);
  post(BOTS[3], 'p3', 'snow day when', 640, [], 11);
  b.set(S.doc(db, 'users', BOTS[2].uid, 'posts', 'p4'), { caption: 'no photo just vibes. weekend plans??', createdAt: mins(900), likes: [BOTS[0].uid] });
  b.set(S.doc(db, 'users', BOTS[0].uid, 'posts', 'p1', 'comments', 'c1'), { from: BOTS[1].uid, text: 'okay this is wallpaper material', createdAt: mins(30) });

  const names = { [me.uid]: me.displayName };
  BOTS.forEach((x) => { names[x.uid] = x.displayName; });
  const dm = B.dmId(me.uid, BOTS[0].uid);
  b.set(S.doc(db, 'chats', dm), {
    memberIds: [me.uid, BOTS[0].uid], names: { [me.uid]: me.displayName, [BOTS[0].uid]: BOTS[0].displayName }, name: '', isGroup: false,
    createdBy: BOTS[0].uid, createdAt: mins(200), lastText: 'snow day energy', lastAt: mins(8), lastFrom: BOTS[0].uid,
  });
  [['did you see the forecast for saturday', 22], ['it says snow', 21], ['snow day energy', 8]].forEach(([text, a], i) =>
    b.set(S.doc(db, 'chats', dm, 'messages', `m${i}`), { from: BOTS[0].uid, text, createdAt: mins(a), reactions: {} }));

  const gc = 'gc_weekend';
  b.set(S.doc(db, 'chats', gc), {
    memberIds: [me.uid, BOTS[0].uid, BOTS[1].uid, BOTS[3].uid], names, name: 'Weekend crew', isGroup: true,
    createdBy: me.uid, createdAt: mins(900), lastText: 'ok who is driving', lastAt: mins(65), lastFrom: BOTS[3].uid,
  });
  [[BOTS[1], 'saturday plans?', 140], [me, 'down for anything', 130], [BOTS[0], 'sledding then food', 100], [BOTS[0], 'i can bring the sleds', 99], [BOTS[3], 'ok who is driving', 65]]
    .forEach(([who, text, a], i) => b.set(S.doc(db, 'chats', gc, 'messages', `g${i}`), {
      from: who.uid, text, createdAt: mins(a), reactions: i === 1 ? { [BOTS[1].uid]: '👍' } : {},
    }));

  await b.commit();
  if (S.flush) S.flush();
  localStorage.setItem(flag, '1');
}

/* ---------- the pretend friends talk back ---------- */
export function startBots(me) {
  const S = B.sdk(); const db = B.database();
  const stops = [];
  const handled = {};
  let n = 0;

  const botName = (uid) => ALL.find((x) => x.uid === uid);
  const say = async (chat, bot, text) => {
    const t = Date.now();
    const bt = S.writeBatch(db);
    bt.set(S.doc(db, 'chats', chat.id, 'messages', `b${t}${n++}`), { from: bot.uid, text, createdAt: t, reactions: {} });
    bt.update(S.doc(db, 'chats', chat.id), { lastText: text, lastAt: t, lastFrom: bot.uid });
    await bt.commit();
  };

  stops.push(S.onSnapshot(S.query(S.collection(db, 'chats'), S.where('memberIds', 'array-contains', me.uid)), (snap) => {
    snap.docs.forEach((d) => {
      const chat = { id: d.id, ...d.data() };
      if (chat.lastFrom !== me.uid || !chat.lastText) return;
      if ((handled[chat.id] || 0) >= chat.lastAt) return;
      handled[chat.id] = chat.lastAt;
      const bots = chat.memberIds.filter((u) => botName(u));
      if (!bots.length) return;
      const pick = chat.isGroup ? bots.sort(() => Math.random() - 0.5).slice(0, 1 + (Math.random() > 0.6 ? 1 : 0)) : bots;
      pick.forEach((uid, i) => {
        const bot = botName(uid);
        const pool = REPLIES[uid] || REPLIES.bot_maya;
        setTimeout(() => say(chat, bot, pool[Math.floor(Math.random() * pool.length)]), 1100 + i * 1300 + Math.random() * 700);
      });
      // sometimes tap back on your message
      if (Math.random() > 0.45) {
        const r = bots[0];
        S.getDoc(S.doc(db, 'chats', chat.id)).then(() => {
          const q = S.query(S.collection(db, 'chats', chat.id, 'messages'), S.orderBy('createdAt', 'desc'), S.limit(1));
          const un = S.onSnapshot(q, (ms) => {
            un();
            const m = ms.docs[0];
            if (m && m.data().from === me.uid) setTimeout(() => S.updateDoc(m.ref, { [`reactions.${r}`]: REACTS[Math.floor(Math.random() * REACTS.length)] }).catch(() => {}), 700);
          });
        });
      }
    });
  }));

  // riley accepts your invite a couple of seconds after you send it
  stops.push(S.onSnapshot(S.query(S.collection(db, 'requests'), S.where('from', '==', me.uid)), (snap) => {
    snap.docs.forEach((d) => {
      const r = d.data();
      if (r.to !== RILEY.uid) return;
      setTimeout(async () => {
        const bt = S.writeBatch(db);
        bt.set(S.doc(db, 'users', me.uid, 'friends', RILEY.uid), { since: Date.now(), nickname: '' });
        bt.set(S.doc(db, 'users', RILEY.uid, 'friends', me.uid), { since: Date.now(), nickname: '' });
        bt.delete(d.ref);
        await bt.commit();
      }, 1800);
    });
  }));

  return () => stops.forEach((s) => s());
}

export function resetDemo() {
  Object.keys(localStorage).filter((k) => k.startsWith('crew.')).forEach((k) => localStorage.removeItem(k));
  B.sdk().wipeDemo();
}
