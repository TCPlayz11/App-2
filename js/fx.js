// Scene effects behind the app: snow, beach waves, forest fireflies.
// One canvas, ~30 fps, paused when the page is hidden. With "reduce motion" on,
// the scene is drawn once and stays still.
let canvas; let ctx; let mode = null; let raf = 0; let parts = [];
let w = 0; let h = 0; let dpr = 1; let lastT = 0; let t0 = 0;
const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);

function resize() {
  if (!canvas) return;
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  w = window.innerWidth; h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  if (mode) { seed(); if (!raf) draw(performance.now()); }
}

function seed() {
  parts = [];
  if (mode === 'snow') {
    const n = Math.max(28, Math.min(90, Math.round((w * h) / 9500)));
    for (let i = 0; i < n; i++) {
      const r = rnd(1, 3.6);
      parts.push({ x: rnd(0, w), y: rnd(0, h), r, vy: rnd(14, 34) * (0.55 + r / 4), amp: rnd(6, 22), ph: rnd(0, 6.28), sp: rnd(0.4, 1.1), a: rnd(0.45, 0.9) });
    }
  } else if (mode === 'forest') {
    for (let i = 0; i < 20; i++) parts.push({ k: 'fly', x: rnd(0, w), y: rnd(h * 0.2, h), vx: rnd(-8, 8), vy: rnd(-6, 6), r: rnd(3, 7), ph: rnd(0, 6.28), sp: rnd(0.6, 1.6) });
    for (let i = 0; i < 9; i++) parts.push({ k: 'leaf', x: rnd(0, w), y: rnd(-h * 0.2, h), vy: rnd(14, 30), amp: rnd(14, 34), ph: rnd(0, 6.28), sp: rnd(0.3, 0.8), s: rnd(5, 9), rot: rnd(0, 6.28), hue: rnd(70, 130) });
  }
}

function drawSnow(dt, t) {
  for (const p of parts) {
    p.y += p.vy * dt;
    if (p.y > h + 6) { p.y = -6; p.x = rnd(0, w); }
    const x = p.x + Math.sin(t * p.sp + p.ph) * p.amp;
    ctx.fillStyle = `rgba(255,255,255,${p.a})`;
    ctx.beginPath(); ctx.arc(x, p.y, p.r, 0, 6.2832); ctx.fill();
  }
  // soft hills at the bottom
  const hill = (base, amp, off, a) => {
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 12) ctx.lineTo(x, base + Math.sin(x / w * 5 + off) * amp);
    ctx.lineTo(w, h); ctx.closePath();
    ctx.fillStyle = `rgba(214,230,248,${a})`; ctx.fill();
  };
  hill(h * 0.9, 12, 0.6, 0.2);
  hill(h * 0.95, 9, 2.4, 0.2);
}

function drawBeach(t) {
  const sun = ctx.createRadialGradient(w * 0.82, h * 0.1, 4, w * 0.82, h * 0.1, w * 0.7);
  sun.addColorStop(0, 'rgba(255,244,200,.85)'); sun.addColorStop(0.35, 'rgba(255,236,170,.25)'); sun.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
  const wave = (base, amp, k, speed, color) => {
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 10) ctx.lineTo(x, base + Math.sin(x / w * k + t * speed) * amp + Math.sin(x / w * k * 2.3 - t * speed * 0.7) * amp * 0.35);
    ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  };
  wave(h * 0.8, 9, 7, 0.7, 'rgba(20,150,170,.16)');
  wave(h * 0.85, 8, 6, -0.55, 'rgba(255,255,255,.34)');
  wave(h * 0.9, 7, 8, 0.45, 'rgba(20,150,170,.12)');
  for (let i = 0; i < 14; i++) {
    const x = ((i * 97) % 100) / 100 * w; const y = h * (0.78 + ((i * 53) % 18) / 100);
    const a = 0.25 + 0.35 * Math.max(0, Math.sin(t * 1.4 + i * 1.7));
    ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(x, y, 2, 2);
  }
}

function drawForest(dt, t) {
  for (const p of parts) {
    if (p.k === 'fly') {
      p.vx += rnd(-12, 12) * dt; p.vy += rnd(-12, 12) * dt;
      p.vx = Math.max(-14, Math.min(14, p.vx)); p.vy = Math.max(-12, Math.min(12, p.vy));
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < -10) p.x = w + 10; if (p.x > w + 10) p.x = -10;
      if (p.y < h * 0.15) p.vy = Math.abs(p.vy); if (p.y > h + 10) p.vy = -Math.abs(p.vy);
      const a = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * p.sp * 2 + p.ph));
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3);
      g.addColorStop(0, `rgba(222,255,140,${a})`); g.addColorStop(0.3, `rgba(190,245,110,${a * 0.45})`); g.addColorStop(1, 'rgba(190,245,110,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3, 0, 6.2832); ctx.fill();
    } else {
      p.y += p.vy * dt; p.rot += dt * 0.8;
      if (p.y > h + 12) { p.y = -12; p.x = rnd(0, w); }
      const x = p.x + Math.sin(t * p.sp + p.ph) * p.amp;
      ctx.save(); ctx.translate(x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = `hsla(${p.hue},55%,48%,.55)`;
      ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.45, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
  }
}

function draw(now) {
  if (!ctx || !mode) return;
  const t = (now - t0) / 1000;
  const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0.016;
  lastT = now;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (mode === 'snow') drawSnow(dt, t);
  else if (mode === 'beach') drawBeach(t);
  else if (mode === 'forest') drawForest(dt, t);
}

function loop(now) {
  raf = requestAnimationFrame(loop);
  if (now - lastT < 32) return; // ~30 fps
  draw(now);
}

function stop() { cancelAnimationFrame(raf); raf = 0; lastT = 0; }

function start() {
  stop();
  if (!mode) return;
  t0 = performance.now();
  if (reduce() || document.hidden) { draw(t0 + 400); return; }
  raf = requestAnimationFrame(loop);
}

export function setScene(m) {
  mode = m || null;
  if (!canvas) return;
  canvas.hidden = !mode;
  stop();
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (mode) { seed(); start(); }
}

export function initFx(el) {
  canvas = el; ctx = canvas.getContext('2d');
  resize();
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 150); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else if (mode) start(); });
  document.addEventListener('crew-theme', (e) => setScene(e.detail.fx));
}
