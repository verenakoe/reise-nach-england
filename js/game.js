// Jump-'n'-Run-Engine: Bewegung, Kollision, Zeichnen. Aufgaben und Spielstand liegen in main.js.
import {buildLevel, W, H, GY} from "./level.js";

let cv, ctx, cb = {};
let L = null, P = null, G = {hearts: 3, coins: 0};
let state = "idle";            // idle | run | quiz | paused | done
let checkpoint = 80, camX = 0, time = 0, last = 0, acc = 0, jumpBuf = 0;
const keys = {left: false, right: false, jump: false};
const STEP = 1 / 120;

/* ---------- Ton ---------- */
let actx = null, muted = false;
export function setMuted(m) { muted = m; }
function beep(freq, dur, type = "square", vol = .05, slide = 0) {
  if (muted) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur);
  } catch (e) {}
}
export const sfx = {
  jump: () => beep(380, .12, "square", .04, 260),
  coin: () => beep(980, .08, "triangle", .06, 400),
  hurt: () => beep(200, .25, "sawtooth", .05, -120),
  ok: () => { beep(660, .1, "triangle", .07); setTimeout(() => beep(990, .16, "triangle", .07), 90); },
  no: () => beep(160, .3, "square", .04, -60),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .16, "triangle", .07), i * 120))
};

/* ---------- Start ---------- */
export function init(canvas, callbacks) {
  cv = canvas; ctx = cv.getContext("2d"); cb = callbacks;
  const set = (code, v) => {
    if (code === "ArrowLeft" || code === "KeyA") keys.left = v;
    else if (code === "ArrowRight" || code === "KeyD") keys.right = v;
    else if (code === "ArrowUp" || code === "KeyW" || code === "Space") { if (v && !keys.jump) jumpBuf = .12; keys.jump = v; }
    else return false;
    return true;
  };
  addEventListener("keydown", e => {
    if (state !== "run" || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (set(e.code, true)) e.preventDefault();
  });
  addEventListener("keyup", e => { set(e.code, false); });
  addEventListener("blur", clearKeys);
  requestAnimationFrame(loop);
}
export function press(name, v) {
  if (name === "jump") { if (v && !keys.jump) jumpBuf = .12; keys.jump = v; }
  else keys[name] = v;
}
function clearKeys() { keys.left = keys.right = keys.jump = false; }

// cfg: {gates, diff, theme, dest, coins}
export function start(cfg) {
  L = buildLevel(cfg.gates, cfg.diff);
  L.theme = THEMES[cfg.theme] || THEMES.hills; L.themeName = cfg.theme; L.dest = cfg.dest;
  G = {hearts: 3, coins: cfg.coins || 0};
  checkpoint = 80; camX = 0; clearKeys();
  P = {x: 80, y: GY - 54, w: 30, h: 54, vx: 0, vy: 0, ground: true, face: 1, inv: 0, coy: 0, walk: 0};
  state = "run"; cb.onHud && cb.onHud(G);
}
export function stop() { state = "idle"; L = null; }
export function setPaused(p) { if (state === "run" && p) state = "paused"; else if (state === "paused" && !p) { state = "run"; clearKeys(); } }
export function addCoins(n) { G.coins = Math.max(0, G.coins + n); cb.onHud && cb.onHud(G); }
export function coins() { return G.coins; }
export function loseHeart() { G.hearts = Math.max(0, G.hearts - 1); cb.onHud && cb.onHud(G); }
export function debug() { return {state, P, L, G}; }

function respawn(msg) {
  P.x = checkpoint; P.y = GY - P.h; P.vx = P.vy = 0; P.inv = 1.5;
  if (G.hearts <= 0) { G.hearts = 3; cb.onToast && cb.onToast(msg || "Kurz verschnauft. Weiter geht's ab der letzten Schranke."); }
  cb.onHud && cb.onHud(G);
}
function hurt(fell) {
  if (P.inv > 0 && !fell) return;
  sfx.hurt(); loseHeart();
  if (fell || G.hearts <= 0) respawn();
  else { P.inv = 1.5; P.vy = -420; P.vx = -P.face * 220; }
}

/* ---------- Physik ---------- */
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function blockers() {
  const out = [];
  for (const s of L.solids) if (s.x < P.x + 200 && s.x + s.w > P.x - 200) out.push(s);
  for (const g of L.gates) if (!g.open && Math.abs(g.x - P.x) < 200) out.push({x: g.x, y: -400, w: g.w, h: GY + 400});
  return out;
}
function step(dt) {
  time += dt;
  if (P.inv > 0) P.inv -= dt;
  const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  P.vx += (dir * 290 - P.vx) * Math.min(1, dt * 14);
  if (dir) P.face = dir;
  jumpBuf -= dt; P.coy -= dt;
  if (jumpBuf > 0 && P.coy > 0) { P.vy = -770; jumpBuf = 0; P.coy = 0; sfx.jump(); }
  if (!keys.jump && P.vy < -300) P.vy = -300;
  P.vy = Math.min(1200, P.vy + 2100 * dt);

  const bs = blockers();
  P.x += P.vx * dt;
  if (P.x < 0) P.x = 0;
  for (const s of bs) if (hit(P, s)) { P.x = P.vx > 0 ? s.x - P.w : s.x + s.w; P.vx = 0; }
  const prevBottom = P.y + P.h;
  P.y += P.vy * dt; P.ground = false;
  for (const s of bs) if (hit(P, s)) {
    if (P.vy > 0) { P.y = s.y - P.h; P.ground = true; P.coy = .1; } else P.y = s.y + s.h;
    P.vy = 0;
  }
  if (P.ground && Math.abs(P.vx) > 20) P.walk += dt * 12;

  for (const c of L.coins) if (!c.got && Math.abs(c.x - (P.x + P.w / 2)) < 26 && Math.abs(c.y - (P.y + P.h / 2)) < 38) { c.got = true; G.coins++; sfx.coin(); cb.onHud(G); }

  for (const e of L.enemies) {
    if (!e.alive) continue;
    e.x += e.vx * dt;
    if (e.x < e.min) { e.x = e.min; e.vx = Math.abs(e.vx); }
    if (e.x + e.w > e.max) { e.x = e.max - e.w; e.vx = -Math.abs(e.vx); }
    if (hit(P, e)) {
      if (P.vy > 0 && prevBottom <= e.y + 14) { e.alive = false; P.vy = -480; G.coins += 2; sfx.coin(); cb.onHud(G); }
      else hurt(false);
    }
  }
  if (P.y > H + 120) hurt(true);

  for (const g of L.gates) {
    if (g.open) { if (g.anim < 1) g.anim = Math.min(1, g.anim + dt * 3); continue; }
    if (P.x + P.w >= g.x - 1 && P.x < g.x + g.w && P.ground) {
      state = "quiz"; clearKeys(); P.vx = 0;
      cb.onGate(g).then(() => {
        g.open = true; checkpoint = g.x + 60; sfx.ok();
        if (G.hearts <= 0) respawn();
        if (state === "quiz") state = "run";
        clearKeys();
      });
      break;
    }
  }
  if (P.x > L.finishX && state === "run") { state = "done"; sfx.win(); cb.onFinish(); }
  camX = Math.max(0, Math.min(L.length - W, P.x - 330));
}

function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
  if (L) {
    if (state === "run") { acc += dt; while (acc >= STEP && state === "run") { step(STEP); acc -= STEP; } }
    else { acc = 0; if (state !== "paused") { time += dt; for (const g of L.gates) if (g.open && g.anim < 1) g.anim = Math.min(1, g.anim + dt * 3); } }
    draw();
  }
  requestAnimationFrame(loop);
}

/* ---------- Zeichnen ---------- */
const THEMES = {
  alps:   {sky: ["#7cc4ee", "#dff3ff"], far: "mountains", farC: "#8fa6c4", midC: "#5f8f6b", top: "#58a84a", earth: "#7b5a3c", water: "#3b86b8"},
  hills:  {sky: ["#8fd0f0", "#eaf8ff"], far: "hills", farC: "#9cc79a", midC: "#6fae6a", top: "#5fb04d", earth: "#80603f", water: "#3f8fbf"},
  city:   {sky: ["#9bc7e8", "#f4ead8"], far: "skyline", farC: "#9aa5b8", midC: "#6f7b90", top: "#8d949c", earth: "#5b6068", water: "#44779a"},
  fields: {sky: ["#93d2f2", "#fff6d8"], far: "hills", farC: "#e2cf75", midC: "#b9c35b", top: "#9cba45", earth: "#8a6a3e", water: "#4592bd"},
  sea:    {sky: ["#6fb7e6", "#d8f0fb"], far: "sea", farC: "#3f8dc0", midC: "#2f78aa", top: "#c79a62", earth: "#8b6238", water: "#256a9c"},
  cliffs: {sky: ["#84c6ee", "#eef9ff"], far: "cliffs", farC: "#f3f1e6", midC: "#7fb56c", top: "#64ad52", earth: "#d9d5c4", water: "#2f7fb0"},
  london: {sky: ["#a9bfd6", "#f2e3d3"], far: "london", farC: "#7d879c", midC: "#5d6679", top: "#7f8791", earth: "#4f545c", water: "#3d6f8f"}
};
const hash = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };

function drawFar(th) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Wolken
  ctx.fillStyle = "rgba(255,255,255,.75)";
  for (let i = -1; i < 6; i++) {
    const cx = i * 260 - (camX * .08) % 260 + hash(i) * 80, cy = 60 + hash(i + 9) * 90;
    ctx.beginPath(); ctx.ellipse(cx, cy, 46, 16, 0, 0, 7); ctx.ellipse(cx + 30, cy - 10, 30, 16, 0, 0, 7); ctx.ellipse(cx - 28, cy - 6, 26, 13, 0, 0, 7); ctx.fill();
  }
  const layer = (par, fn, span) => {
    const off = camX * par, i0 = Math.floor(off / span) - 1;
    for (let i = i0; i < i0 + Math.ceil(W / span) + 3; i++) fn(i * span - off, i);
  };
  const base = GY + 40;
  if (th.far === "mountains") {
    layer(.15, (x, i) => {
      const hgt = 170 + hash(i) * 130; ctx.fillStyle = th.farC;
      ctx.beginPath(); ctx.moveTo(x - 40, base); ctx.lineTo(x + 130, base - hgt); ctx.lineTo(x + 300, base); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(x + 130, base - hgt); ctx.lineTo(x + 104, base - hgt + 44); ctx.lineTo(x + 130, base - hgt + 34); ctx.lineTo(x + 156, base - hgt + 44); ctx.fill();
    }, 240);
    layer(.35, (x, i) => { ctx.fillStyle = th.midC; ctx.beginPath(); ctx.ellipse(x + 150, base, 210, 70 + hash(i + 5) * 50, 0, Math.PI, 0); ctx.fill(); }, 300);
  } else if (th.far === "hills") {
    layer(.15, (x, i) => { ctx.fillStyle = th.farC; ctx.beginPath(); ctx.ellipse(x + 200, base, 280, 110 + hash(i) * 70, 0, Math.PI, 0); ctx.fill(); }, 380);
    layer(.35, (x, i) => {
      ctx.fillStyle = th.midC; ctx.beginPath(); ctx.ellipse(x + 150, base, 220, 60 + hash(i + 5) * 40, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "#3f7d47"; const tx = x + 60 + hash(i + 2) * 180, ty = base - 60;
      ctx.fillRect(tx - 3, ty, 6, 22); ctx.beginPath(); ctx.arc(tx, ty - 6, 16, 0, 7); ctx.fill();
    }, 300);
  } else if (th.far === "skyline" || th.far === "london") {
    layer(.15, (x, i) => { const hgt = 90 + hash(i) * 150; ctx.fillStyle = th.farC; ctx.fillRect(x, base - hgt, 70, hgt); }, 84);
    layer(.35, (x, i) => {
      const hgt = 60 + hash(i + 7) * 120; ctx.fillStyle = th.midC; ctx.fillRect(x, base - hgt, 96, hgt);
      ctx.fillStyle = "rgba(255,236,170,.75)";
      for (let r = 0; r < Math.floor(hgt / 26) - 1; r++) for (let c = 0; c < 3; c++) if (hash(i * 31 + r * 7 + c) > .35) ctx.fillRect(x + 12 + c * 28, base - hgt + 14 + r * 26, 14, 12);
      if (th.far === "london" && ((i % 9) + 9) % 9 === 4) {   // Uhrturm
        ctx.fillStyle = "#b08a4f"; ctx.fillRect(x + 30, base - 270, 40, 270);
        ctx.beginPath(); ctx.moveTo(x + 24, base - 270); ctx.lineTo(x + 50, base - 320); ctx.lineTo(x + 76, base - 270); ctx.fill();
        ctx.fillStyle = "#fff8e0"; ctx.beginPath(); ctx.arc(x + 50, base - 238, 15, 0, 7); ctx.fill();
        ctx.strokeStyle = "#333"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 50, base - 238); ctx.lineTo(x + 50, base - 249); ctx.moveTo(x + 50, base - 238); ctx.lineTo(x + 58, base - 238); ctx.stroke();
      }
    }, 110);
  } else if (th.far === "sea") {
    ctx.fillStyle = th.farC; ctx.fillRect(0, 270, W, H - 270);
    layer(.2, (x, i) => {   // ferne Schiffe
      if (((i % 3) + 3) % 3) return;
      const y = 268; ctx.fillStyle = "#f5f5f0"; ctx.fillRect(x + 40, y - 22, 60, 14); ctx.fillStyle = "#c0392b"; ctx.fillRect(x + 20, y - 8, 110, 12);
    }, 300);
  } else if (th.far === "cliffs") {
    ctx.fillStyle = "#3f8dc0"; ctx.fillRect(0, 300, W, H - 300);
    layer(.25, (x, i) => {
      const hgt = 120 + hash(i) * 70; ctx.fillStyle = th.farC; ctx.fillRect(x, base - hgt, 200, hgt);
      ctx.fillStyle = th.midC; ctx.fillRect(x, base - hgt, 200, 16);
      ctx.fillStyle = "rgba(0,0,0,.06)"; for (let k = 0; k < 4; k++) ctx.fillRect(x + 20 + k * 45, base - hgt + 30, 6, hgt - 40);
    }, 200);
  }
}

function drawWorld(th) {
  // Wasser in den Gräben
  ctx.fillStyle = th.water; ctx.fillRect(0, GY + 34, W, H);
  ctx.fillStyle = "rgba(255,255,255,.35)";
  for (let i = 0; i < 14; i++) { const wx = ((i * 80 - camX * 1 + Math.sin(time * 2 + i) * 8) % (W + 80) + W + 80) % (W + 80) - 40; ctx.fillRect(wx, GY + 44 + (i % 3) * 18, 34, 3); }

  ctx.save(); ctx.translate(-Math.round(camX), 0);
  const vis = o => o.x + (o.w || 0) > camX - 60 && o.x < camX + W + 60;
  for (const s of L.solids) {
    if (!vis(s)) continue;
    if (s.type === "ground") {
      ctx.fillStyle = th.earth; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = th.top; ctx.fillRect(s.x, s.y, s.w, 14);
      ctx.fillStyle = "rgba(0,0,0,.08)"; for (let gx = Math.ceil(s.x / 64) * 64; gx < s.x + s.w - 10; gx += 64) ctx.fillRect(gx, s.y + 30 + hash(gx) * 40, 18, 6);
    } else if (s.type === "crate") {
      ctx.fillStyle = "#b9814a"; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = "#7a4f28"; ctx.lineWidth = 3; ctx.strokeRect(s.x + 1.5, s.y + 1.5, s.w - 3, s.h - 3);
      ctx.beginPath(); ctx.moveTo(s.x + 3, s.y + 3); ctx.lineTo(s.x + s.w - 3, s.y + s.h - 3); ctx.moveTo(s.x + s.w - 3, s.y + 3); ctx.lineTo(s.x + 3, s.y + s.h - 3); ctx.stroke();
    } else {
      ctx.fillStyle = "#8a5a2f"; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = "#c98f55"; ctx.fillRect(s.x, s.y, s.w, 6);
    }
  }
  for (const c of L.coins) {
    if (c.got || !vis(c)) continue;
    const sq = Math.abs(Math.cos(time * 4 + c.x * .02));
    ctx.fillStyle = "#f2b632"; ctx.beginPath(); ctx.ellipse(c.x, c.y, 10 * sq + 2, 11, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.ellipse(c.x - 2 * sq, c.y - 3, 3 * sq + 1, 4, 0, 0, 7); ctx.fill();
  }
  for (const e of L.enemies) {
    if (!e.alive || !vis(e)) continue;   // Rollkoffer
    ctx.fillStyle = "#7a3fa0"; roundRect(e.x, e.y + 2, e.w, e.h - 8, 6); ctx.fill();
    ctx.fillStyle = "#5c2d7a"; ctx.fillRect(e.x + e.w / 2 - 8, e.y - 6, 16, 9); ctx.fillRect(e.x + 6, e.y + 12, e.w - 12, 3);
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(e.x + 9, e.y + e.h - 4, 5, 0, 7); ctx.arc(e.x + e.w - 9, e.y + e.h - 4, 5, 0, 7); ctx.fill();
    const ex = e.vx < 0 ? e.x + 8 : e.x + e.w - 20;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, e.y + 9, 4, 0, 7); ctx.arc(ex + 12, e.y + 9, 4, 0, 7); ctx.fill();
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(ex + (e.vx < 0 ? -1 : 1), e.y + 9, 2, 0, 7); ctx.arc(ex + 12 + (e.vx < 0 ? -1 : 1), e.y + 9, 2, 0, 7); ctx.fill();
  }
  for (const g of L.gates) {
    if (!vis({x: g.x - 100, w: 200})) continue;
    const top = GY - (g.final ? 190 : 150), lift = g.anim * (GY - top + 20);
    ctx.fillStyle = "#555"; ctx.fillRect(g.x + 4, top - 26, 14, 26);            // Mast
    ctx.save(); ctx.beginPath(); ctx.rect(g.x - 4, top - 30, g.w + 8, GY - top + 30); ctx.clip();
    for (let y = top; y < GY; y += 20) { ctx.fillStyle = ((y - top) / 20) % 2 ? "#fff" : "#d93a2b"; ctx.fillRect(g.x, y - lift, g.w, 20); }
    ctx.restore();
    ctx.fillStyle = g.open ? "#2f9e77" : "#f2b632"; roundRect(g.x - 34, top - 64, 90, 36, 8); ctx.fill();
    ctx.fillStyle = "#17323a"; ctx.font = "800 18px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(g.open ? "frei" : g.final ? "Kontrolle" : "Stopp", g.x + 11, top - 45);
  }
  // Ortsschild am Ziel
  const fx = L.finishX + 60;
  ctx.fillStyle = "#555"; ctx.fillRect(fx - 4, GY - 150, 8, 150);
  ctx.font = "800 26px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const tw = Math.max(150, ctx.measureText(L.dest).width + 40);
  ctx.fillStyle = "#ffd92e"; roundRect(fx - tw / 2, GY - 190, tw, 56, 8); ctx.fill();
  ctx.strokeStyle = "#17323a"; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = "#17323a"; ctx.fillText(L.dest, fx, GY - 161);

  drawPlayer();
  ctx.restore();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawPlayer() {
  if (P.inv > 0 && Math.floor(time * 14) % 2) return;
  const cx = P.x + P.w / 2, f = P.face, y = P.y;
  const sw = P.ground ? Math.sin(P.walk) * 9 : 7;
  ctx.lineCap = "round";
  // Beine
  ctx.strokeStyle = "#2c4a7c"; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(cx - 5, y + 38); ctx.lineTo(cx - 5 + sw, y + 51); ctx.moveTo(cx + 5, y + 38); ctx.lineTo(cx + 5 - sw, y + 51); ctx.stroke();
  // Rucksack
  ctx.fillStyle = "#1f8a8a"; roundRect(cx - f * 20 - 7, y + 18, 14, 22, 5); ctx.fill();
  // Jacke
  ctx.fillStyle = "#e9603f"; roundRect(cx - 12, y + 16, 24, 26, 8); ctx.fill();
  // Arm
  ctx.strokeStyle = "#e9603f"; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(cx + f * 4, y + 24); ctx.lineTo(cx + f * 4 - sw * .7 * f, y + 36); ctx.stroke();
  // Kopf und Haare
  ctx.fillStyle = "#6b4226"; ctx.beginPath(); ctx.arc(cx - f * 2, y + 9, 12, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx - f * 14, y + 14 + (P.ground ? Math.sin(P.walk * 2) * 1.5 : -3), 5, 10, f * .5, 0, 7); ctx.fill();
  ctx.fillStyle = "#f3c9a5"; ctx.beginPath(); ctx.arc(cx + f * 2, y + 11, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = "#17323a"; ctx.beginPath(); ctx.arc(cx + f * 6, y + 10, 1.8, 0, 7); ctx.fill();
}

function draw() {
  const th = L.theme;
  drawFar(th); drawWorld(th);
}
