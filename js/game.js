// Jump-'n'-Run-Engine: Bewegung, Kollision, Zeichnen. Aufgaben und Spielstand liegen in main.js.
import {buildLevel, H, GY} from "./level.js";

// Sichtfenster in Spielpunkten. Passt sich an den Bildschirm an: kleine Bildschirme zeigen einen kleineren Ausschnitt, dafür größer.
let W = 960, VH = 540, SC = 1, camY = 0, lastCW = 0, lastCH = 0;

let cv, ctx, cb = {};
let L = null, P = null, G = {pen: 0, coins: 0};
let state = "idle";            // idle | run | quiz | paused | done
let safe = 80, camX = 0, time = 0, last = 0, acc = 0, jumpBuf = 0;
let look = {jacket: "#e9603f", hat: ""};
const keys = {left: false, right: false, jump: false};
const STEP = 1 / 120, TICKET = 5;

/* ---------- Ton ---------- */
let actx = null, muted = false;
export function setMuted(m) { muted = m; }
export function setLook(l) { look = l; }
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
  boing: () => beep(260, .25, "sine", .08, 700),
  power: () => [440, 554, 659, 880].forEach((f, i) => setTimeout(() => beep(f, .09, "square", .04), i * 60)),
  smash: () => beep(120, .18, "sawtooth", .07, -60),
  horn: () => { beep(330, .18, "square", .05); setTimeout(() => beep(415, .25, "square", .05), 160); },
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
  addEventListener("resize", resize);
  requestAnimationFrame(loop);
}
function resize() {
  const cw = cv.clientWidth, ch = cv.clientHeight;
  if (!cw || !ch) return;
  lastCW = cw; lastCH = ch;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  VH = Math.max(380, Math.min(540, ch));
  VH = Math.min(540, Math.max(VH, 350 * ch / cw));   // im Hochformat nicht zu schmal werden
  W = VH * cw / ch;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  SC = cv.height / VH;
}
export function press(name, v) {
  if (name === "jump") { if (v && !keys.jump) jumpBuf = .12; keys.jump = v; }
  else keys[name] = v;
}
function clearKeys() { keys.left = keys.right = keys.jump = false; }
const hud = () => cb.onHud && cb.onHud(G);

// cfg: {gates: ["v","g",...], diff, theme, dest, coins}
export function start(cfg) {
  L = buildLevel(cfg.gates, cfg.diff, cfg.theme);
  L.theme = THEMES[cfg.theme] || THEMES.hills; L.dest = cfg.dest;
  G = {pen: 0, coins: cfg.coins || 0};
  safe = 80; camX = 0; resize(); camY = Math.max(0, H - VH - 45); clearKeys();
  P = {x: 80, y: GY - 54, w: 30, h: 54, vx: 0, vy: 0, ground: true, on: null, face: 1, inv: 0, coy: 0, walk: 0, scale: 1, pow: 0, ride: null};
  state = "run"; hud();
}
export function stop() { state = "idle"; L = null; }
export function setPaused(p) { if (state === "run" && p) state = "paused"; else if (state === "paused" && !p) { state = "run"; clearKeys(); } }
export function addCoins(n) { G.coins = Math.max(0, G.coins + n); hud(); }
export function coins() { return G.coins; }
export function debug() { return {state, P, L, G}; }

function setScale(s) {
  const cx = P.x + P.w / 2, bottom = P.y + P.h;
  P.scale = s; P.w = 30 * s; P.h = 54 * s; P.x = cx - P.w / 2; P.y = bottom - P.h;
}
function leaveRide(r, atEnd) {
  P.ride = null; P.w = 30; P.h = 54; P.scale = 1;
  if (atEnd) { r.done = true; P.x = r.x1 + 50; P.y = GY - P.h; P.vx = 0; safe = P.x; }
}
function respawn() { P.x = safe; P.y = GY - P.h; P.vx = P.vy = 0; P.inv = 1.5; P.on = null; }

// Treffer oder Sturz: ein Strafpunkt. Bei drei Strafpunkten folgt eine Extra-Aufgabe.
function hurt(fell) {
  if (P.inv > 0 && !fell) return;
  sfx.hurt(); G.pen++; hud();
  if (fell) {
    if (P.ride) { const r = P.ride; leaveRide(r, false); safe = r.x0 - 70; }
    if (P.scale !== 1) { P.pow = 0; setScale(1); }
    respawn();
  } else { P.inv = 1.5; P.vy = -420; P.vx = -P.face * 220; }
  if (G.pen >= 3) {
    state = "quiz"; clearKeys();
    cb.onPenalty().then(() => { G.pen = 0; hud(); P.inv = 1.5; clearKeys(); if (state === "quiz") state = "run"; });
  }
}

/* ---------- Physik ---------- */
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function blockers() {
  const out = [];
  for (const s of L.solids) if (!s.dead && s.x < P.x + 260 && s.x + s.w > P.x - 260) out.push(s);
  for (const g of L.gates) if (!g.open && Math.abs(g.x - P.x) < 260) out.push({x: g.x, y: -400, w: g.w, h: GY + 400, type: "gate"});
  return out;
}
function step(dt) {
  time += dt;
  if (P.inv > 0) P.inv -= dt;

  // bewegliche Plattformen, die Figur fährt mit
  for (const s of L.solids) {
    if (!s.mv) continue;
    const v = s.mv.b + Math.sin(time * s.mv.sp + s.mv.ph) * s.mv.a;
    if (s.mv.ax === "x") { const dx = v - s.x; s.x = v; if (P.on === s) P.x += dx; }
    else { s.y = v; if (P.on === s) P.y = s.y - P.h; }
  }

  // Sondermünze läuft ab
  if (P.pow > 0) {
    P.pow -= dt;
    if (P.pow <= 0) {
      if (P.scale < 1) {   // nur wachsen, wenn Platz ist
        const big = {x: P.x + P.w / 2 - 15, y: P.y + P.h - 54, w: 30, h: 54};
        if (L.solids.some(s => !s.dead && hit(big, s))) P.pow = .2; else setScale(1);
      } else setScale(1);
    }
  }

  const riding = !!P.ride;
  if (riding) { P.vx = 520; P.face = 1; }
  else {
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    P.vx += (dir * 310 - P.vx) * Math.min(1, dt * 14);
    if (dir) P.face = dir;
  }
  jumpBuf -= dt; P.coy -= dt;
  if (jumpBuf > 0 && P.coy > 0) { P.vy = riding ? -820 : -770; jumpBuf = 0; P.coy = 0; P.on = null; sfx.jump(); }
  if (!keys.jump && P.vy < -300 && !P.sprung) P.vy = -300;
  if (P.vy >= 0) P.sprung = false;
  P.vy = Math.min(1200, P.vy + (P.scale < 1 ? 1550 : 2100) * dt);

  let bs = blockers();
  P.x += P.vx * dt;
  if (P.x < 0) P.x = 0;
  for (const s of bs) if (s !== P.on && hit(P, s)) {
    if (s.type === "crate" && P.scale > 1) { s.dead = true; sfx.smash(); continue; }
    P.x = P.vx > 0 ? s.x - P.w : s.x + s.w; if (!riding) P.vx = 0;
  }
  const prevBottom = P.y + P.h;
  P.y += P.vy * dt; P.ground = false;
  let on = null;
  for (const s of bs) if (!s.dead && hit(P, s)) {
    if (P.vy >= 0 && prevBottom <= s.y + 16) { P.y = s.y - P.h; P.ground = true; P.coy = .1; on = s; P.vy = 0; }
    else if (P.vy < 0) { P.y = s.y + s.h; P.vy = 0; }
  }
  P.on = on;
  if (P.ground && Math.abs(P.vx) > 20) P.walk += dt * 12;
  if (on && on.type === "ground" && !riding && P.x > on.x + 40 && P.x + P.w < on.x + on.w - 40) safe = P.x;

  const pcx = P.x + P.w / 2, pcy = P.y + P.h / 2;
  for (const c of L.coins) if (!c.got && Math.abs(c.x - pcx) < P.w / 2 + 12 && Math.abs(c.y - pcy) < P.h / 2 + 12) { c.got = true; G.coins++; sfx.coin(); hud(); }

  for (const p of L.powers) if (!p.got && !riding && Math.abs(p.x - pcx) < P.w / 2 + 16 && Math.abs(p.y - pcy) < P.h / 2 + 18) {
    p.got = true; setScale(p.type === "big" ? 1.5 : .6); P.pow = 9; sfx.power();
    cb.onToast(p.type === "big" ? "Riesig! Kisten und Koffer fliegen weg." : "Winzig! Jetzt passt du durch den Tunnel.");
  }

  for (const s of L.springs) {
    if (s.t > 0) s.t -= dt;
    if (!riding && P.vy > 0 && hit(P, s)) { P.vy = -1100; P.sprung = true; P.coy = 0; s.t = .25; sfx.boing(); }
  }

  for (const e of L.enemies) {
    if (!e.alive) continue;
    e.x += e.vx * dt;
    if (e.x < e.min) { e.x = e.min; e.vx = Math.abs(e.vx); }
    if (e.x + e.w > e.max) { e.x = e.max - e.w; e.vx = -Math.abs(e.vx); }
    if (e.type === "bird") e.y = e.by + Math.sin(time * 2.2 + e.min) * 42;
    if (hit(P, e)) {
      if (P.scale > 1) { e.alive = false; sfx.smash(); }
      else if (P.vy > 0 && prevBottom <= e.y + 14) { e.alive = false; P.vy = -480; G.coins++; sfx.coin(); hud(); }
      else hurt(false);
    }
  }
  if (state !== "run") return;
  if (P.y > H + 120) { hurt(true); if (state !== "run") return; }

  // Auto, Zug oder Bus: einsteigen kostet ein Ticket
  if (riding) {
    const r = P.ride;
    if (P.x + P.w / 2 >= r.x1 && P.ground) { leaveRide(r, true); cb.onToast("Endstation. Zu Fuß weiter."); }
  } else for (const r of L.rides) {
    if (r.done || !P.ground || !hit(P, {x: r.x0, y: GY - 70, w: 120, h: 70})) continue;
    if (!r.paid && G.coins < TICKET) { if (!r.told) { r.told = true; cb.onToast("Das Ticket kostet " + TICKET + " Münzen. Diesmal geht es zu Fuß weiter."); } continue; }
    if (!r.paid) { r.paid = true; G.coins -= TICKET; hud(); cb.onToast("Ticket gekauft. Mit der Sprungtaste hüpft ihr über die Gräben."); }
    if (P.scale !== 1) { P.pow = 0; setScale(1); }
    P.ride = r; P.w = 110; P.h = 62; P.x = r.x0 + 5; P.y = GY - P.h; P.vy = 0; safe = r.x0 - 70; sfx.horn();
    break;
  }

  for (const g of L.gates) {
    if (g.open) { if (g.anim < 1) g.anim = Math.min(1, g.anim + dt * 3); continue; }
    if (P.x + P.w >= g.x - 1 && P.x < g.x + g.w && P.ground) {
      state = "quiz"; clearKeys(); P.vx = 0;
      cb.onGate(g).then(() => { g.open = true; safe = g.x + 60; sfx.ok(); clearKeys(); if (state === "quiz") state = "run"; });
      break;
    }
  }
  if (P.x > L.finishX && state === "run") { state = "done"; sfx.win(); cb.onFinish(); }
  camX = Math.max(0, Math.min(L.length - W, P.x - W * (riding ? .2 : W < 600 ? .24 : .34)));
  const ty = Math.max(0, Math.min(Math.max(0, H - VH - 45), P.y - 90));
  camY += (ty - camY) * Math.min(1, dt * 6);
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

function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function drawFar(th) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,.75)";
  for (let i = -1; i < Math.ceil(W / 260) + 1; i++) {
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
    layer(.35, (x, i) => { ctx.fillStyle = th.midC; ctx.beginPath(); ctx.ellipse(x + 150, base, 220, 60 + hash(i + 5) * 40, 0, Math.PI, 0); ctx.fill(); }, 300);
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
    layer(.2, (x, i) => {
      if (((i % 3) + 3) % 3) return;
      ctx.fillStyle = "#f5f5f0"; ctx.fillRect(x + 40, 246, 60, 14); ctx.fillStyle = "#c0392b"; ctx.fillRect(x + 20, 260, 110, 12);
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

function drawProp(p) {
  ctx.save(); ctx.translate(p.x, GY); ctx.scale(p.s, p.s);
  if (p.t === "fir") {
    ctx.fillStyle = "#6b4a2b"; ctx.fillRect(-4, -18, 8, 18);
    ctx.fillStyle = "#2f7d4f"; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-26 + i * 5, -16 - i * 24); ctx.lineTo(0, -60 - i * 24); ctx.lineTo(26 - i * 5, -16 - i * 24); ctx.fill(); }
  } else if (p.t === "tree") {
    ctx.fillStyle = "#6b4a2b"; ctx.fillRect(-5, -44, 10, 44);
    ctx.fillStyle = "#3f9a55"; ctx.beginPath(); ctx.arc(0, -66, 30, 0, 7); ctx.arc(-22, -50, 20, 0, 7); ctx.arc(22, -50, 20, 0, 7); ctx.fill();
  } else if (p.t === "flower") {
    ctx.strokeStyle = "#3f8f45"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
    ctx.fillStyle = "#f6c21c"; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.ellipse(Math.cos(i * .785) * 9, -40 + Math.sin(i * .785) * 9, 5, 5, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = "#6b4a2b"; ctx.beginPath(); ctx.arc(0, -40, 6, 0, 7); ctx.fill();
  } else if (p.t === "lamp") {
    ctx.fillStyle = "#2c3a40"; ctx.fillRect(-3, -96, 6, 96); ctx.fillRect(-12, -100, 24, 6);
    ctx.fillStyle = "#ffe9a3"; ctx.beginPath(); ctx.arc(0, -108, 9, 0, 7); ctx.fill();
  } else if (p.t === "windmill") {
    ctx.fillStyle = "#e9e2d0"; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-10, -90); ctx.lineTo(10, -90); ctx.lineTo(18, 0); ctx.fill();
    ctx.save(); ctx.translate(0, -90); ctx.rotate(time * .8 + p.x); ctx.fillStyle = "#b6452c";
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(-4, 0, 8, 50); }
    ctx.restore();
  } else if (p.t === "phonebox") {
    ctx.fillStyle = "#c8102e"; roundRect(ctx, -18, -84, 36, 84, 5); ctx.fill();
    ctx.fillStyle = "#dff3ff"; for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) ctx.fillRect(-13 + c * 14, -72 + r * 20, 11, 15);
  }
  ctx.restore();
}

function drawVehicle(type, x, y, withRider) {
  const w = 110, h = 62, wob = withRider ? Math.sin(time * 30) * 1 : 0;
  ctx.save(); ctx.translate(x, y + wob);
  const wheel = (wx, r) => { ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(wx, h - r + 2, r, 0, 7); ctx.fill(); ctx.fillStyle = "#bbb"; ctx.beginPath(); ctx.arc(wx, h - r + 2, r * .4, 0, 7); ctx.fill(); };
  const face = (fx, fy) => { if (!withRider) return; ctx.fillStyle = "#6b4226"; ctx.beginPath(); ctx.arc(fx - 3, fy - 2, 9, 0, 7); ctx.fill(); ctx.fillStyle = "#f3c9a5"; ctx.beginPath(); ctx.arc(fx, fy, 7.5, 0, 7); ctx.fill(); ctx.fillStyle = "#17323a"; ctx.beginPath(); ctx.arc(fx + 3, fy - 1, 1.5, 0, 7); ctx.fill(); };
  if (type === "car") {
    ctx.fillStyle = "#2a9d8f"; roundRect(ctx, 0, 24, w, 28, 10); ctx.fill();
    roundRect(ctx, 20, 2, 62, 30, 12); ctx.fill();
    ctx.fillStyle = "#dff3ff"; roundRect(ctx, 27, 8, 22, 18, 5); ctx.fill(); roundRect(ctx, 53, 8, 22, 18, 5); ctx.fill();
    face(64, 18);
    ctx.fillStyle = "#ffe9a3"; ctx.fillRect(w - 8, 32, 8, 8);
    wheel(24, 11); wheel(w - 24, 11);
  } else if (type === "train") {
    ctx.fillStyle = "#c0392b"; roundRect(ctx, 0, 14, w, 38, 6); ctx.fill();
    ctx.fillStyle = "#17323a"; ctx.fillRect(78, 0, 16, 16); ctx.fillRect(0, 46, w, 6);
    ctx.fillStyle = "#dff3ff"; roundRect(ctx, 10, 20, 26, 18, 4); ctx.fill(); roundRect(ctx, 42, 20, 26, 18, 4); ctx.fill();
    face(55, 30);
    if (withRider) { ctx.fillStyle = "rgba(255,255,255,.7)"; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(82 - i * 16 - (time * 40 % 16), -8 - i * 9, 7 + i * 2, 0, 7); ctx.fill(); } }
    wheel(18, 9); wheel(46, 9); wheel(w - 20, 9);
  } else {   // roter Doppeldeckerbus
    ctx.fillStyle = "#c8102e"; roundRect(ctx, 0, -14, w, 68, 8); ctx.fill();
    ctx.fillStyle = "#dff3ff"; for (let i = 0; i < 4; i++) { ctx.fillRect(8 + i * 25, -8, 19, 16); ctx.fillRect(8 + i * 25, 18, 19, 16); }
    ctx.fillStyle = "#ffd92e"; ctx.fillRect(0, 12, w, 3);
    face(92, 27);
    wheel(22, 10); wheel(w - 22, 10);
  }
  ctx.restore();
}

// Figur zeichnen. Auch für die Vorschau im Reiseladen. (cx, footY) ist der Punkt zwischen den Füßen.
export function drawFigure(c, cx, footY, f, walk, ground, lk, s) {
  c.save(); c.translate(cx, footY); c.scale(s, s);
  const y = -54, sw = ground ? Math.sin(walk) * 9 : 7;
  c.lineCap = "round";
  c.strokeStyle = "#2c4a7c"; c.lineWidth = 8;
  c.beginPath(); c.moveTo(-5, y + 38); c.lineTo(-5 + sw, y + 51); c.moveTo(5, y + 38); c.lineTo(5 - sw, y + 51); c.stroke();
  c.fillStyle = "#1f8a8a"; roundRect(c, -f * 20 - 7, y + 18, 14, 22, 5); c.fill();
  c.fillStyle = lk.jacket; roundRect(c, -12, y + 16, 24, 26, 8); c.fill();
  c.strokeStyle = lk.jacket; c.lineWidth = 7;
  c.beginPath(); c.moveTo(f * 4, y + 24); c.lineTo(f * 4 - sw * .7 * f, y + 36); c.stroke();
  c.fillStyle = "#6b4226"; c.beginPath(); c.arc(-f * 2, y + 9, 12, 0, 7); c.fill();
  c.beginPath(); c.ellipse(-f * 14, y + 14 + (ground ? Math.sin(walk * 2) * 1.5 : -3), 5, 10, f * .5, 0, 7); c.fill();
  c.fillStyle = "#f3c9a5"; c.beginPath(); c.arc(f * 2, y + 11, 9.5, 0, 7); c.fill();
  c.fillStyle = "#17323a"; c.beginPath(); c.arc(f * 6, y + 10, 1.8, 0, 7); c.fill();
  const hx = -f * 1, hy = y + 1;
  if (lk.hat === "cap") { c.fillStyle = "#2c4a7c"; c.beginPath(); c.arc(hx, hy + 2, 12, Math.PI, 0); c.fill(); c.fillRect(hx + (f > 0 ? 0 : -18), hy, 18, 4); }
  else if (lk.hat === "bobble") { c.fillStyle = "#d93a2b"; c.beginPath(); c.arc(hx, hy + 4, 12.5, Math.PI, 0); c.fill(); c.fillStyle = "#fff"; c.fillRect(hx - 13, hy + 1, 26, 5); c.beginPath(); c.arc(hx, hy - 9, 5, 0, 7); c.fill(); }
  else if (lk.hat === "sun") { c.fillStyle = "#f2d16b"; c.beginPath(); c.ellipse(hx, hy + 2, 21, 5, 0, 0, 7); c.fill(); c.beginPath(); c.arc(hx, hy + 2, 11, Math.PI, 0); c.fill(); c.fillStyle = "#d93a2b"; c.fillRect(hx - 11, hy - 2, 22, 3); }
  else if (lk.hat === "bowler") { c.fillStyle = "#1b1b1b"; c.beginPath(); c.ellipse(hx, hy + 2, 17, 4, 0, 0, 7); c.fill(); c.beginPath(); c.arc(hx, hy + 2, 11, Math.PI, 0); c.fill(); }
  else if (lk.hat === "crown") { c.fillStyle = "#f2b632"; c.beginPath(); c.moveTo(hx - 12, hy + 3); c.lineTo(hx - 12, hy - 11); c.lineTo(hx - 6, hy - 4); c.lineTo(hx, hy - 13); c.lineTo(hx + 6, hy - 4); c.lineTo(hx + 12, hy - 11); c.lineTo(hx + 12, hy + 3); c.fill(); }
  c.restore();
}

function drawWorld(th) {
  ctx.fillStyle = th.water; ctx.fillRect(0, GY + 34, W, H);
  ctx.fillStyle = "rgba(255,255,255,.35)";
  for (let i = 0; i < 14; i++) { const wx = ((i * 80 - camX + Math.sin(time * 2 + i) * 8) % (W + 80) + W + 80) % (W + 80) - 40; ctx.fillRect(wx, GY + 44 + (i % 3) * 18, 34, 3); }

  ctx.save(); ctx.translate(-Math.round(camX), 0);
  const vis = o => o.x + (o.w || 0) > camX - 80 && o.x < camX + W + 80;
  for (const p of L.props) if (vis(p)) drawProp(p);
  for (const s of L.solids) {
    if (s.dead || !vis(s)) continue;
    if (s.type === "ground") {
      ctx.fillStyle = th.earth; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.fillStyle = th.top; ctx.fillRect(s.x, s.y, s.w, 14);
      ctx.fillStyle = "rgba(0,0,0,.08)"; for (let gx = Math.ceil(s.x / 64) * 64; gx < s.x + s.w - 10; gx += 64) ctx.fillRect(gx, s.y + 30 + hash(gx) * 40, 18, 6);
    } else if (s.type === "crate") {
      ctx.fillStyle = "#b9814a"; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = "#7a4f28"; ctx.lineWidth = 3; ctx.strokeRect(s.x + 1.5, s.y + 1.5, s.w - 3, s.h - 3);
      ctx.beginPath(); ctx.moveTo(s.x + 3, s.y + 3); ctx.lineTo(s.x + s.w - 3, s.y + s.h - 3); ctx.moveTo(s.x + s.w - 3, s.y + 3); ctx.lineTo(s.x + 3, s.y + s.h - 3); ctx.stroke();
    } else if (s.type === "block") {
      ctx.fillStyle = "#8b8f98"; roundRect(ctx, s.x, s.y, s.w, s.h, 10); ctx.fill();
      ctx.fillStyle = "#6d717a"; for (let i = 0; i < 4; i++) ctx.fillRect(s.x + 18 + i * 58, s.y + 14 + (i % 2) * 26, 34, 12);
      ctx.fillStyle = "#17323a"; ctx.font = "800 15px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("Tunnel", s.x + s.w / 2, s.y + s.h - 14);
    } else {
      ctx.fillStyle = s.mv ? "#d97b2b" : "#8a5a2f"; roundRect(ctx, s.x, s.y, s.w, s.h, 5); ctx.fill();
      ctx.fillStyle = s.mv ? "#ffc46b" : "#c98f55"; ctx.fillRect(s.x + 3, s.y, s.w - 6, 6);
      if (s.mv) { ctx.fillStyle = "#17323a"; ctx.fillRect(s.x + 8, s.y + 9, 6, 6); ctx.fillRect(s.x + s.w - 14, s.y + 9, 6, 6); }
    }
  }
  for (const s of L.springs) {
    if (!vis(s)) continue;
    const sq = s.t > 0 ? 6 : 0;
    ctx.strokeStyle = "#555"; ctx.lineWidth = 4; ctx.beginPath();
    for (let i = 0; i < 4; i++) { ctx.moveTo(s.x + 8, s.y + 4 + i * 3 + sq * .2); ctx.lineTo(s.x + s.w - 8, s.y + 6 + i * 3 + sq * .2); }
    ctx.stroke();
    ctx.fillStyle = "#d93a2b"; roundRect(ctx, s.x, s.y - 4 + sq, s.w, 8, 4); ctx.fill();
  }
  for (const c of L.coins) {
    if (c.got || !vis(c)) continue;
    const sq = Math.abs(Math.cos(time * 4 + c.x * .02));
    ctx.fillStyle = "#f2b632"; ctx.beginPath(); ctx.ellipse(c.x, c.y, 10 * sq + 2, 11, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.ellipse(c.x - 2 * sq, c.y - 3, 3 * sq + 1, 4, 0, 0, 7); ctx.fill();
  }
  for (const p of L.powers) {
    if (p.got || !vis(p)) continue;
    const by = p.y + Math.sin(time * 3 + p.x) * 5, big = p.type === "big", r = big ? 19 : 12;
    ctx.fillStyle = big ? "rgba(46,160,90,.25)" : "rgba(60,120,220,.25)"; ctx.beginPath(); ctx.arc(p.x, by, r + 9 + Math.sin(time * 6) * 2, 0, 7); ctx.fill();
    ctx.fillStyle = big ? "#2ea05a" : "#3c78dc"; ctx.beginPath(); ctx.arc(p.x, by, r, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "800 " + (big ? 26 : 16) + "px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(big ? "+" : "–", p.x, by + 1);
  }
  for (const e of L.enemies) {
    if (!e.alive || !vis(e)) continue;
    if (e.type === "bird") {
      const fl = Math.sin(time * 14) * 10, d = e.vx < 0 ? -1 : 1, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
      ctx.fillStyle = "#f4f4f4"; ctx.beginPath(); ctx.ellipse(cx, cy, 18, 10, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - 6, cy); ctx.lineTo(cx, cy - 16 - fl); ctx.lineTo(cx + 8, cy); ctx.fill();
      ctx.fillStyle = "#f2a030"; ctx.beginPath(); ctx.moveTo(cx + d * 17, cy - 3); ctx.lineTo(cx + d * 27, cy); ctx.lineTo(cx + d * 17, cy + 3); ctx.fill();
      ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(cx + d * 11, cy - 3, 2, 0, 7); ctx.fill();
      continue;
    }
    ctx.fillStyle = "#7a3fa0"; roundRect(ctx, e.x, e.y + 2, e.w, e.h - 8, 6); ctx.fill();
    ctx.fillStyle = "#5c2d7a"; ctx.fillRect(e.x + e.w / 2 - 8, e.y - 6, 16, 9); ctx.fillRect(e.x + 6, e.y + 12, e.w - 12, 3);
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(e.x + 9, e.y + e.h - 4, 5, 0, 7); ctx.arc(e.x + e.w - 9, e.y + e.h - 4, 5, 0, 7); ctx.fill();
    const ex = e.vx < 0 ? e.x + 8 : e.x + e.w - 20, dd = e.vx < 0 ? -1 : 1;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, e.y + 9, 4, 0, 7); ctx.arc(ex + 12, e.y + 9, 4, 0, 7); ctx.fill();
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(ex + dd, e.y + 9, 2, 0, 7); ctx.arc(ex + 12 + dd, e.y + 9, 2, 0, 7); ctx.fill();
  }
  for (const g of L.gates) {
    if (!vis({x: g.x - 100, w: 200})) continue;
    const top = GY - (g.final ? 190 : 150), lift = g.anim * (GY - top + 20), gram = g.kind === "g";
    ctx.fillStyle = "#555"; ctx.fillRect(g.x + 4, top - 26, 14, 26);
    ctx.save(); ctx.beginPath(); ctx.rect(g.x - 4, top, g.w + 8, GY - top); ctx.clip();
    for (let y = top; y < GY; y += 20) { ctx.fillStyle = ((y - top) / 20) % 2 ? "#fff" : gram ? "#2c4a7c" : "#d93a2b"; ctx.fillRect(g.x, y - lift, g.w, 20); }
    ctx.restore();
    const label = g.open ? "frei" : g.final ? "Kontrolle" : gram ? "Grammatik" : "Wörter";
    ctx.font = "800 18px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const lw = ctx.measureText(label).width + 26;
    ctx.fillStyle = g.open ? "#2f9e77" : gram ? "#9cc4f5" : "#f2b632"; roundRect(ctx, g.x + 11 - lw / 2, top - 64, lw, 36, 8); ctx.fill();
    ctx.fillStyle = "#17323a"; ctx.fillText(label, g.x + 11, top - 45);
  }
  for (const r of L.rides) {
    if (P.ride === r) continue;
    const rx = r.done ? r.x1 - 70 : r.x0;
    if (!vis({x: rx - 60, w: 240})) continue;
    drawVehicle(r.type, rx + 5, GY - 62, false);
    if (!r.done) {   // Haltestelle
      ctx.fillStyle = "#555"; ctx.fillRect(rx - 30, GY - 120, 6, 120);
      ctx.fillStyle = "#ffd92e"; roundRect(ctx, rx - 62, GY - 150, 70, 34, 6); ctx.fill();
      ctx.fillStyle = "#17323a"; ctx.font = "800 14px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(r.paid ? "Einsteigen" : "Ticket " + TICKET, rx - 27, GY - 132);
    }
  }
  const fx = L.finishX + 60;
  ctx.fillStyle = "#555"; ctx.fillRect(fx - 4, GY - 150, 8, 150);
  ctx.font = "800 26px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const tw = Math.max(150, ctx.measureText(L.dest).width + 40);
  ctx.fillStyle = "#ffd92e"; roundRect(ctx, fx - tw / 2, GY - 190, tw, 56, 8); ctx.fill();
  ctx.strokeStyle = "#17323a"; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = "#17323a"; ctx.fillText(L.dest, fx, GY - 161);

  if (!(P.inv > 0 && Math.floor(time * 14) % 2)) {
    if (P.ride) drawVehicle(P.ride.type, P.x, P.y, true);
    else {
      if (P.pow > 0 && (P.pow > 2 || Math.floor(time * 10) % 2)) { ctx.fillStyle = P.scale > 1 ? "rgba(46,160,90,.22)" : "rgba(60,120,220,.22)"; ctx.beginPath(); ctx.ellipse(P.x + P.w / 2, P.y + P.h / 2, P.w, P.h * .62, 0, 0, 7); ctx.fill(); }
      drawFigure(ctx, P.x + P.w / 2, P.y + P.h, P.face, P.walk, P.ground, look, P.scale);
    }
  }
  ctx.restore();
}

function draw() {
  if (cv.clientWidth !== lastCW || cv.clientHeight !== lastCH) resize();
  ctx.setTransform(SC, 0, 0, SC, 0, -camY * SC);
  drawFar(L.theme); drawWorld(L.theme);
}
