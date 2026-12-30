// Jump-'n'-Run-Engine: Bewegung, Kollision, Zeichnen. Aufgaben und Spielstand liegen in main.js.
import {buildLevel, H, GY} from "./level.js?v=1798628729";
import {drawFigure, drawPet, petFlies, DEFAULT_LOOK} from "./figure.js?v=1798628729";

// Sichtfenster in Spielpunkten. Passt sich an den Bildschirm an: kleine Bildschirme zeigen einen kleineren Ausschnitt, dafür größer.
let W = 960, VH = 540, SC = 1, camY = 0, lastCW = 0, lastCH = 0;

let cv, ctx, cb = {};
let L = null, P = null, G = {pen: 0, coins: 0};
let state = "idle";            // idle | run | quiz | paused | done
let pet = null;
let safe = 80, safeY = GY, camX = 0, fx = [], squash = 0, time = 0, last = 0, acc = 0, jumpBuf = 0;
let look = DEFAULT_LOOK;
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
  L.theme = makeTheme(cfg.theme, cfg.variant || 0); L.dest = cfg.dest;
  G = {pen: 0, coins: cfg.coins || 0};
  safe = 80; safeY = GY; camX = 0; fx = []; squash = 0; pet = null; resize(); camY = Math.max(0, H - VH - 45); clearKeys();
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
  if (atEnd) { r.done = true; P.x = r.x1 + 50; P.y = GY - P.h; P.vx = 0; safe = P.x; safeY = GY; }
}
function respawn() { P.x = safe; P.y = safeY - P.h; P.vx = P.vy = 0; P.inv = 1.5; P.on = null; }

// Treffer oder Sturz: ein Strafpunkt. Bei drei Strafpunkten folgt eine Extra-Aufgabe.
function hurt(fell) {
  if (P.inv > 0 && !fell) return;
  sfx.hurt(); G.pen++; hud();
  if (fell) {
    if (P.ride) { const r = P.ride; leaveRide(r, false); safe = r.x0 - 70; safeY = GY; }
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

  // Bröselbalken: nach dem Betreten kurz wackeln, dann weg, später wieder da
  for (const s of L.solids) {
    if (!s.cr) continue;
    if (s.dead) { s.ct -= dt; if (s.ct <= 0 && !hit(P, s)) { s.dead = false; s.ct = 0; } }
    else if (s.ct > 0) { s.ct -= dt; if (s.ct <= 0) { s.dead = true; s.ct = 2.6; burst(s.x + s.w / 2, s.y + 8, 7, [L.theme.pal[3]], 120); sfx.smash(); } }
    else if (P.on === s) s.ct = .55;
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
  if (jumpBuf > 0 && P.coy > 0) { P.vy = riding ? -820 : -770; jumpBuf = 0; P.coy = 0; P.on = null; sfx.jump(); squash = -.5; if (!riding) burst(P.x + P.w / 2, P.y + P.h, 4, ["rgba(255,255,255,.85)"], 70, true); }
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
    if (P.vy >= 0 && prevBottom <= s.y + 16) { if (P.vy > 520 && !riding) { squash = Math.min(1, P.vy / 1100); burst(P.x + P.w / 2, s.y, 5, ["rgba(255,255,255,.85)"], 90, true); } P.y = s.y - P.h; P.ground = true; P.coy = .1; on = s; P.vy = 0; }
    else if (P.vy < 0) { P.y = s.y + s.h; P.vy = 0; }
  }
  P.on = on;
  if (P.ground && Math.abs(P.vx) > 20) P.walk += dt * 12;
  if (on && on.type === "ground" && !riding && P.x > on.x + 40 && P.x + P.w < on.x + on.w - 40) { safe = P.x; safeY = on.y; }

  const pcx = P.x + P.w / 2, pcy = P.y + P.h / 2;
  for (const c of L.coins) if (!c.got && Math.abs(c.x - pcx) < P.w / 2 + 12 && Math.abs(c.y - pcy) < P.h / 2 + 12) { c.got = true; G.coins++; sfx.coin(); hud(); burst(c.x, c.y, 5, ["#ffd84a", "#fff3c4"], 110); }

  for (const p of L.powers) if (!p.got && !riding && Math.abs(p.x - pcx) < P.w / 2 + 16 && Math.abs(p.y - pcy) < P.h / 2 + 18) {
    p.got = true; setScale(p.type === "big" ? 1.5 : .6); P.pow = 9; sfx.power(); burst(p.x, p.y, 12, CONF, 190);
    cb.onToast(p.type === "big" ? "Riesig! Kisten und Koffer fliegen weg." : "Winzig! Jetzt passt du durch den Tunnel.");
  }

  for (const s of L.springs) {
    if (s.t > 0) s.t -= dt;
    if (!riding && P.vy >= 0 && hit(P, s)) { P.vy = -1100; P.sprung = true; P.coy = 0; s.t = .25; sfx.boing(); }
  }

  for (const e of L.enemies) {
    if (!e.alive) continue;
    e.x += e.vx * dt;
    if (e.x < e.min) { e.x = e.min; e.vx = Math.abs(e.vx); }
    if (e.x + e.w > e.max) { e.x = e.max - e.w; e.vx = -Math.abs(e.vx); }
    if (e.type === "bird") e.y = e.by + Math.sin(time * 2.2 + e.min) * 42;
    if (hit(P, e)) {
      if (P.scale > 1) { e.alive = false; sfx.smash(); burst(e.x + e.w / 2, e.y + e.h / 2, 10, CONF, 200); }
      else if (e.type !== "hog" && P.vy > 0 && prevBottom <= e.y + 14) { e.alive = false; P.vy = -480; G.coins++; sfx.coin(); hud(); burst(e.x + e.w / 2, e.y + e.h / 2, 10, CONF, 200); }
      else hurt(false);
    }
  }
  if (state !== "run") return;
  if (P.y > H + 120) { hurt(true); return; }   // nach dem Sturz ist die Fahrt vorbei, der Rest des Schritts gilt nicht mehr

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
      cb.onGate(g).then(() => { g.open = true; safe = g.x + 60; safeY = GY; sfx.ok(); burst(g.x + 11, GY - 90, 26, CONF, 260); clearKeys(); if (state === "quiz") state = "run"; });
      break;
    }
  }
  if (P.x > L.finishX && state === "run") { state = "done"; sfx.win(); burst(L.finishX + 60, GY - 200, 60, CONF, 380); cb.onFinish(); }
  const tx = Math.max(0, Math.min(L.length - W, P.x - W * (riding ? .2 : W < 600 ? .24 : .34)));
  camX += (tx - camX) * Math.min(1, dt * (Math.abs(tx - camX) > 500 ? 30 : 9));
  const ty = Math.max(0, Math.min(Math.max(0, H - VH - 45), P.y - 90));
  camY += (ty - camY) * Math.min(1, dt * 6);
}

function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
  if (L) {
    if (state === "run") { acc += dt; while (acc >= STEP && state === "run") { step(STEP); acc -= STEP; } }
    else { acc = 0; if (state !== "paused") { time += dt; for (const g of L.gates) if (g.open && g.anim < 1) g.anim = Math.min(1, g.anim + dt * 3); } }
    if (state !== "paused") {
      if (look.pet) {   // Begleiter folgt mit etwas Abstand
        const fly = petFlies(look.pet) || P.ride, tx = P.x + P.w / 2 - P.face * (P.ride ? 10 : 42), ty = fly ? P.y - 16 + Math.sin(time * 3) * 6 : P.y + P.h;
        if (!pet || Math.abs(pet.x - tx) > 600) pet = {x: tx, y: ty, f: P.face};
        pet.x += (tx - pet.x) * Math.min(1, dt * 5); pet.y += (ty - pet.y) * Math.min(1, dt * (fly ? 5 : 14));
        if (Math.abs(tx - pet.x) > 6) pet.f = tx > pet.x ? 1 : -1; else pet.f = P.face;
        pet.t = (pet.t || 0) + dt * (4 + Math.min(8, Math.abs(tx - pet.x) * .2));
      }
      squash += (0 - squash) * Math.min(1, dt * 11);
      for (const f of fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += f.g * dt; }
      if (fx.length) fx = fx.filter(f => f.t < f.d);
    }
    draw();
  }
  requestAnimationFrame(loop);
}

/* ---------- Zeichnen ---------- */
// Jede Landschaft hat drei Farbstimmungen (Himmel oben, Himmel unten, Kante, Boden), die Etappe wählt eine davon.
// Die Ferne besteht aus hellen Schattenrissen, die zum Land passen.
const INK = "#2a2150";
const CONF = ["#ff7352", "#ffac14", "#2fbd73", "#12abc4", "#3f7cf5", "#9258ee", "#f54d98"];
const PALS = {
  alps:   ["#d3f7f8 #86dbe9 #12abc4 #17638a", "#defad9 #9ee6ba #2fbd73 #1c7360", "#dbe9ff #9dbfff #3f7cf5 #2c449f"],
  hills:  ["#eafbd7 #c6eea1 #58b62c #2f7030", "#fff6cc #ffe27a #f5b301 #8a5f14", "#dcf7f2 #a2e5da #18a999 #0f6660"],
  city:   ["#efe3ff #c7acff #9258ee #533097", "#ffe9d6 #ffc494 #f7821b #8e4318", "#e0f2ff #abd8fb #2f8fe6 #1b4f93"],
  fields: ["#fff3bd #ffd970 #ffac14 #a8562a", "#f0f7c9 #d6ea7e #9bbf1f #566b12", "#ffe9cf #ffc3a3 #ff7352 #a83d58"],
  sea:    ["#d3f7f8 #86dbe9 #12abc4 #17638a", "#e0f2ff #abd8fb #2f8fe6 #1b4f93", "#fff0c4 #ffcf6b #f5a30a #6a3b8f"],
  cliffs: ["#dff7f1 #a5e6d8 #1fae98 #126b60", "#ffe3f0 #ffabd0 #f54d98 #93296d", "#eafbd7 #c6eea1 #58b62c #2f7030"],
  london: ["#ffe5e0 #ffb9ad #ef4b3f #8f2430", "#e8e4ff #c3b9ff #7b63e6 #463290", "#fff0c4 #ffcf6b #f5a30a #6a3b8f"]
};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t, al = 1) => { const x = rgb(a), y = rgb(b); return "rgba(" + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",") + "," + al + ")"; };
const hash = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };

function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
const rr = (x, y, w, h, r) => { roundRect(ctx, x, y, w, h, r); ctx.fill(); };
const poly = (...p) => { ctx.beginPath(); for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.fill(); };
const disc = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
const outline = (w = 3) => { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = "round"; ctx.stroke(); };

// Schattenrisse: (x, Grundlinie, Größe, Zufallszahl)
const FORMS = {
  peak: (x, b, s, w) => { const h = (220 + w * 14) * s; poly(x - 170 * s, b, x - 20 * s, b - h, x + 30 * s, b - h * .86, x + 190 * s, b); },
  fir: (x, b, s) => { ctx.fillRect(x - 5 * s, b - 30 * s, 10 * s, 30 * s); for (let i = 0; i < 3; i++) poly(x - (34 - i * 7) * s, b - (22 + i * 30) * s, x, b - (78 + i * 30) * s, x + (34 - i * 7) * s, b - (22 + i * 30) * s); },
  chalet: (x, b, s) => { ctx.fillRect(x - 50 * s, b - 56 * s, 100 * s, 56 * s); poly(x - 66 * s, b - 52 * s, x, b - 100 * s, x + 66 * s, b - 52 * s); },
  hill: (x, b, s, w) => { ctx.beginPath(); ctx.ellipse(x, b, (190 + w * 8) * s, (80 + w * 6) * s, 0, Math.PI, 0); ctx.fill(); },
  tree: (x, b, s) => { ctx.fillRect(x - 6 * s, b - 60 * s, 12 * s, 60 * s); disc(x, b - 84 * s, 38 * s); disc(x - 28 * s, b - 62 * s, 26 * s); disc(x + 28 * s, b - 62 * s, 26 * s); },
  church: (x, b, s) => { ctx.fillRect(x - 60 * s, b - 60 * s, 90 * s, 60 * s); ctx.fillRect(x + 30 * s, b - 120 * s, 34 * s, 120 * s); poly(x + 26 * s, b - 118 * s, x + 47 * s, b - 180 * s, x + 68 * s, b - 118 * s); },
  houses: (x, b, s, w) => { for (let i = 0; i < 3; i++) { const h = (70 + ((w + i * 5) % 7) * 12) * s, hx = x - 90 * s + i * 62 * s; ctx.fillRect(hx, b - h, 58 * s, h); poly(hx - 3 * s, b - h + 2, hx + 29 * s, b - h - 34 * s, hx + 61 * s, b - h + 2); } },
  tower: (x, b, s, w) => { const h = (150 + w * 10) * s; ctx.fillRect(x - 26 * s, b - h, 52 * s, h); for (let i = 0; i < 3; i++) ctx.fillRect(x - 32 * s + i * 24 * s, b - h - 14 * s, 16 * s, 16 * s); },
  dom: (x, b, s) => { ctx.fillRect(x - 70 * s, b - 90 * s, 140 * s, 90 * s); for (const d of [-44, 44]) { ctx.fillRect(x + (d - 20) * s, b - 170 * s, 40 * s, 170 * s); poly(x + (d - 24) * s, b - 168 * s, x + d * s, b - 250 * s, x + (d + 24) * s, b - 168 * s); } },
  mill: (x, b, s) => { poly(x - 30 * s, b, x - 16 * s, b - 120 * s, x + 16 * s, b - 120 * s, x + 30 * s, b); ctx.save(); ctx.translate(x, b - 120 * s); ctx.rotate(.5); for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(-7 * s, 0, 14 * s, 84 * s); } ctx.restore(); },
  poplar: (x, b, s) => { for (const d of [-36, 0, 36]) { ctx.beginPath(); ctx.ellipse(x + d * s, b - 70 * s, 16 * s, (64 + Math.abs(d) * .3) * s, 0, 0, 7); ctx.fill(); } },
  ship: (x, b, s) => { const y = b - 26 * s; poly(x - 120 * s, y - 34 * s, x + 130 * s, y - 34 * s, x + 100 * s, y + 20 * s, x - 100 * s, y + 20 * s); ctx.fillRect(x - 70 * s, y - 70 * s, 130 * s, 38 * s); ctx.fillRect(x - 10 * s, y - 110 * s, 30 * s, 42 * s); },
  light: (x, b, s) => { poly(x - 30 * s, b, x - 18 * s, b - 150 * s, x + 18 * s, b - 150 * s, x + 30 * s, b); ctx.fillRect(x - 26 * s, b - 164 * s, 52 * s, 12 * s); ctx.fillRect(x - 14 * s, b - 190 * s, 28 * s, 28 * s); poly(x - 20 * s, b - 188 * s, x, b - 214 * s, x + 20 * s, b - 188 * s); },
  cliff: (x, b, s, w) => { const h = (120 + w * 9) * s; roundRect(ctx, x - 150 * s, b - h, 300 * s, h + 30, 34 * s); ctx.fill(); },
  castle: (x, b, s) => { ctx.fillRect(x - 80 * s, b - 80 * s, 160 * s, 80 * s); for (const d of [-80, 46]) { ctx.fillRect(x + d * s, b - 130 * s, 34 * s, 130 * s); for (let i = 0; i < 2; i++) ctx.fillRect(x + (d - 4 + i * 24) * s, b - 142 * s, 16 * s, 14 * s); } },
  ben: (x, b, s) => { ctx.fillRect(x - 24 * s, b - 230 * s, 48 * s, 230 * s); ctx.fillRect(x - 30 * s, b - 250 * s, 60 * s, 46 * s); poly(x - 30 * s, b - 248 * s, x, b - 320 * s, x + 30 * s, b - 248 * s); ctx.fillRect(x - 130 * s, b - 70 * s, 110 * s, 70 * s); },
  bridge: (x, b, s) => { for (const d of [-90, 60]) { ctx.fillRect(x + d * s, b - 170 * s, 40 * s, 170 * s); poly(x + (d - 4) * s, b - 168 * s, x + (d + 20) * s, b - 214 * s, x + (d + 44) * s, b - 168 * s); } ctx.fillRect(x - 170 * s, b - 62 * s, 360 * s, 16 * s); ctx.fillRect(x - 60 * s, b - 140 * s, 130 * s, 12 * s); },
  wheel: (x, b, s) => { ctx.save(); ctx.lineWidth = 12 * s; ctx.strokeStyle = ctx.fillStyle; ctx.beginPath(); ctx.arc(x, b - 130 * s, 100 * s, 0, 7); ctx.stroke(); ctx.lineWidth = 5 * s; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x, b - 130 * s); ctx.lineTo(x + Math.cos(i * 1.047) * 100 * s, b - 130 * s + Math.sin(i * 1.047) * 100 * s); ctx.stroke(); } ctx.restore(); poly(x - 50 * s, b, x, b - 130 * s, x + 50 * s, b, x + 34 * s, b, x, b - 96 * s, x - 34 * s, b); }
};
const FAR = {
  alps: ["peak", "fir", "chalet", "peak"], hills: ["hill", "tree", "church", "hill"], city: ["houses", "tower", "dom", "houses"],
  fields: ["mill", "poplar", "hill", "chalet"], sea: ["ship", "light", "hill"], cliffs: ["cliff", "light", "castle", "cliff"], london: ["ben", "houses", "bridge", "wheel"]
};
function makeTheme(name, variant) {
  const list = PALS[name] || PALS.hills, pal = list[variant % list.length].split(" ");
  return {pal, far: FAR[name] || FAR.hills, stone: name === "city" || name === "london",
    water: [mix(pal[2], "#3a2fb5", .55), mix(pal[3], "#1b1470", .6), mix(pal[1], "#ffffff", .5, .8)]};
}
function burst(x, y, n, colors, power, dust) {
  for (let i = 0; i < n; i++) {
    const a = dust ? Math.PI + Math.random() * Math.PI : Math.random() * 6.28, k = power * (.4 + Math.random() * .6);
    fx.push({x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k * (dust ? .35 : 1) - (dust ? 0 : power * .5), t: 0, d: dust ? .35 + Math.random() * .2 : .6 + Math.random() * .5,
      g: dust ? 0 : 900, r: dust ? 5 + Math.random() * 4 : 3 + Math.random() * 3, c: colors[i % colors.length], dust});
  }
}

function drawFar(th) {
  const g = ctx.createLinearGradient(0, 0, 0, GY + 40);
  g.addColorStop(0, th.pal[0]); g.addColorStop(1, th.pal[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,.5)";
  for (let i = -1; i < Math.ceil(W / 300) + 2; i++) {
    const k = Math.floor(camX * .06 / 300) + i, cx = k * 300 - camX * .06 + hash(k) * 120, cy = 50 + hash(k + 9) * 110;
    rr(cx - 60, cy, 120, 30, 15); disc(cx - 18, cy + 2, 26); disc(cx + 22, cy + 6, 20);
  }
  const base = GY + 24;
  for (const [par, span, sc, t] of [[.12, 430, 1.45, .2], [.3, 300, 1, .42]]) {
    const off = camX * par, i0 = Math.floor(off / span) - 1;
    ctx.fillStyle = mix(th.pal[1], th.pal[2], t, .8);
    for (let i = i0; i < i0 + Math.ceil(W / span) + 3; i++) {
      const w = Math.floor(hash(i * 3 + sc * 10) * 13);
      FORMS[th.far[(w + i) % th.far.length]](i * span - off + hash(i) * 60, base, sc, w);
    }
    ctx.fillRect(0, base - 2, W, H);
  }
}

function drawProp(p, th) {
  const dark = th.pal[3], mid = th.pal[2], lite = mix(th.pal[2], "#ffffff", .45);
  ctx.save(); ctx.translate(p.x, GY + 2); ctx.scale(p.s, p.s);
  if (p.t === "fir") {
    ctx.fillStyle = dark; ctx.fillRect(-4, -18, 8, 18);
    ctx.fillStyle = mid; for (let i = 0; i < 3; i++) poly(-26 + i * 5, -16 - i * 24, 0, -60 - i * 24, 26 - i * 5, -16 - i * 24);
  } else if (p.t === "tree") {
    ctx.fillStyle = dark; ctx.fillRect(-5, -44, 10, 44);
    ctx.fillStyle = mid; disc(0, -66, 30); disc(-22, -50, 20); disc(22, -50, 20);
    ctx.fillStyle = lite; disc(-8, -74, 9);
  } else if (p.t === "flower") {
    ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
    ctx.fillStyle = lite; for (let i = 0; i < 8; i++) disc(Math.cos(i * .785) * 9, -40 + Math.sin(i * .785) * 9, 5);
    ctx.fillStyle = "#ffc928"; disc(0, -40, 6);
  } else if (p.t === "lamp") {
    ctx.fillStyle = dark; ctx.fillRect(-3, -96, 6, 96); ctx.fillRect(-12, -100, 24, 6);
    ctx.fillStyle = "#fff3c4"; disc(0, -108, 9);
  } else if (p.t === "windmill") {
    ctx.fillStyle = lite; poly(-18, 0, -10, -90, 10, -90, 18, 0);
    ctx.save(); ctx.translate(0, -90); ctx.rotate(time * .8 + p.x); ctx.fillStyle = mid;
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(-4, 0, 8, 50); }
    ctx.restore();
  } else if (p.t === "phonebox") {
    ctx.fillStyle = "#ef4b3f"; roundRect(ctx, -18, -84, 36, 84, 6); ctx.fill(); outline(3);
    ctx.fillStyle = "#fff"; for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) ctx.fillRect(-13 + c * 14, -72 + r * 20, 11, 15);
  }
  ctx.restore();
}

function drawVehicle(type, x, y, withRider) {
  const w = 110, h = 62, wob = withRider ? Math.sin(time * 30) * 1 : 0;
  ctx.save(); ctx.translate(x, y + wob);
  const wheel = (wx, r) => { ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(wx, h - r + 2, r, 0, 7); ctx.fill(); ctx.fillStyle = "#bbb"; ctx.beginPath(); ctx.arc(wx, h - r + 2, r * .4, 0, 7); ctx.fill(); };
  const face = (fx, fy) => { if (!withRider) return; ctx.fillStyle = look.hair; ctx.beginPath(); ctx.arc(fx - 3, fy - 2, 9, 0, 7); ctx.fill(); ctx.fillStyle = look.skin; ctx.beginPath(); ctx.arc(fx, fy, 7.5, 0, 7); ctx.fill(); ctx.fillStyle = "#17323a"; ctx.beginPath(); ctx.arc(fx + 3, fy - 1, 1.5, 0, 7); ctx.fill(); };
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

// Boden: dunkler Körper mit Sprenkeln, darüber eine farbige Kante, die über den Rand läuft.
function drawGround(s, th) {
  const x0 = Math.max(s.x, camX - 40), x1 = Math.min(s.x + s.w, camX + W + 40);
  if (x1 <= x0) return;
  ctx.fillStyle = th.pal[3];
  if (s.up) { roundRect(ctx, s.x, s.y, s.w, s.h + 4, 10); ctx.fill(); } else ctx.fillRect(x0, s.y, x1 - x0, s.h);
  ctx.fillStyle = mix(th.pal[3], th.pal[2], .3);
  for (let gx = Math.ceil(x0 / 46) * 46; gx < x1 - 14; gx += 46) {
    const hh = hash(gx + s.y);
    if (gx > s.x + 8) for (let gy = s.y + 44 + hh * 30; gy < s.y + Math.min(s.h, 150) - 10; gy += 58) disc(gx + hh * 20, gy, 5 + hh * 5);
  }
  ctx.fillStyle = th.pal[2];
  roundRect(ctx, s.x - 5, s.y - 3, s.w + 10, 20, 9); ctx.fill();
  if (th.stone) {
    ctx.fillStyle = "rgba(255,255,255,.34)";
    for (let gx = Math.ceil((x0 - s.x) / 32) * 32 + s.x; gx < x1 - 28; gx += 32) rr(gx + 3, s.y, 26, 11, 5);
  } else {
    for (let gx = Math.ceil((x0 - s.x) / 26) * 26 + s.x; gx < x1 - 20; gx += 26) rr(gx + 4, s.y + 8, 15, 12 + hash(gx) * 20, 7.5);
    ctx.fillStyle = "rgba(255,255,255,.38)"; ctx.fillRect(Math.max(x0, s.x + 4), s.y + 1, Math.min(x1, s.x + s.w - 4) - Math.max(x0, s.x + 4), 4);
  }
}

function drawGuard(g, th) {
  const gram = g.kind === "g", top = GY - (g.final ? 190 : 156), k = g.anim, cx = g.x + 11;
  const col = g.final ? "#ffac14" : gram ? "#3f7cf5" : "#ef4b3f", hgt = (GY - top) * (1 - k), w = 50 + k * 40;
  if (k < 1) {
    ctx.fillStyle = col; roundRect(ctx, cx - w / 2, GY - hgt, w, hgt + 6, 24); ctx.fill(); outline(3.5);
    if (k === 0) {
      for (let j = 0; j < 3; j++) { ctx.fillStyle = col; disc(cx + (j % 2 ? 27 : -27), top + 60 + j * 34, 9 + Math.sin(time * 2 + j) * 1.5); outline(3); }
      const blink = Math.sin(time * 1.3 + g.x) > .96, look = Math.max(-3, Math.min(3, (P.x - g.x) / 60));
      ctx.fillStyle = "#fff"; disc(cx - 10, top + 34, 9); disc(cx + 10, top + 34, 9);
      ctx.fillStyle = INK; if (blink) { ctx.fillRect(cx - 18, top + 33, 16, 3); ctx.fillRect(cx + 2, top + 33, 16, 3); } else { disc(cx - 10 + look, top + 35, 4.5); disc(cx + 10 + look, top + 35, 4.5); }
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(cx, top + 52, 8, .15 * Math.PI, .85 * Math.PI); ctx.stroke();
    }
  }
  const label = g.open ? "frei" : g.final ? "Kontrolle" : gram ? "Grammatik" : "Wörter";
  ctx.font = "800 18px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const lw = ctx.measureText(label).width + 28, ly = top - 52 + Math.sin(time * 2 + g.x) * 3;
  ctx.fillStyle = g.open ? "#35c27a" : "#fff"; roundRect(ctx, cx - lw / 2, ly, lw, 36, 18); ctx.fill(); outline(3);
  ctx.fillStyle = g.open ? "#fff" : INK; ctx.fillText(label, cx, ly + 19);
}

function drawWorld(th) {
  // Wasser in den Gräben
  const wy = x => GY + 30 + Math.sin(x * .03 + time * 2) * 3 + Math.sin(x * .017 - time * 1.3) * 2;
  const wg = ctx.createLinearGradient(0, GY + 26, 0, H + 60);
  wg.addColorStop(0, th.water[0]); wg.addColorStop(1, th.water[1]);
  ctx.fillStyle = wg; ctx.beginPath(); ctx.moveTo(0, H + 80);
  for (let sx = 0; sx <= W + 16; sx += 16) ctx.lineTo(sx, wy(sx + camX));
  ctx.lineTo(W + 16, H + 80); ctx.fill();
  ctx.strokeStyle = th.water[2]; ctx.lineWidth = 4; ctx.beginPath();
  for (let sx = 0; sx <= W + 16; sx += 16) ctx.lineTo(sx, wy(sx + camX) + 2);
  ctx.stroke();

  ctx.save(); ctx.translate(-camX, 0);
  const vis = o => o.x + (o.w || 0) > camX - 80 && o.x < camX + W + 80;
  for (let bx = Math.floor(camX / 140) * 140; bx < camX + W; bx += 140) {
    const k = (time * .35 + hash(bx)) % 1;
    ctx.fillStyle = mix("#ffffff", "#ffffff", 0, .55 * (1 - k)); disc(bx + 60, GY + 110 - k * 70, 4 + k * 3);
  }
  for (const p of L.props) if (vis(p)) drawProp(p, th);
  for (const s of L.solids) if (s.type === "ground" && !s.up && vis(s)) drawGround(s, th);
  for (const s of L.solids) if (s.type === "ground" && s.up && vis(s)) drawGround(s, th);
  for (const s of L.solids) {
    if (s.dead || !vis(s) || s.type === "ground") continue;
    if (s.type === "crate") {
      ctx.fillStyle = "#e6a860"; roundRect(ctx, s.x + 1.5, s.y + 1.5, s.w - 3, s.h - 1.5, 6); ctx.fill(); outline(3);
      ctx.strokeStyle = mix("#e6a860", INK, .45); ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(s.x + 11, s.y + 11); ctx.lineTo(s.x + s.w - 11, s.y + s.h - 10); ctx.moveTo(s.x + s.w - 11, s.y + 11); ctx.lineTo(s.x + 11, s.y + s.h - 10); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.fillRect(s.x + 7, s.y + 5, s.w - 14, 3);
    } else if (s.type === "block") {
      ctx.fillStyle = th.pal[3]; roundRect(ctx, s.x, s.y, s.w, s.h, 16); ctx.fill();
      ctx.fillStyle = th.pal[2]; rr(s.x - 4, s.y - 3, s.w + 8, 18, 9);
      ctx.font = "800 15px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff"; roundRect(ctx, s.x + s.w / 2 - 42, s.y + s.h - 34, 84, 26, 13); ctx.fill(); outline(2.5);
      ctx.fillStyle = INK; ctx.fillText("Tunnel", s.x + s.w / 2, s.y + s.h - 20);
    } else {
      const shake = s.cr && s.ct > 0 ? Math.sin(time * 60) * 2 : 0, x = s.x + shake;
      const top = s.mv ? "#ffc928" : s.cr ? "#f3ecdc" : th.pal[2], body = s.mv ? "#b0602a" : s.cr ? "#b9ae96" : th.pal[3];
      ctx.fillStyle = body; rr(x, s.y, s.w, s.h, 8);
      ctx.fillStyle = top; rr(x, s.y, s.w, 11, 6);
      ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.fillRect(x + 6, s.y + 2, s.w - 12, 3);
      if (s.mv) { ctx.fillStyle = INK; disc(x + 10, s.y + 14, 2.5); disc(x + s.w - 10, s.y + 14, 2.5); }
      if (s.cr) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 1; i < 4; i++) { const cx = x + s.w * i / 4; ctx.moveTo(cx - 4, s.y + 1); ctx.lineTo(cx + 2, s.y + 8); ctx.lineTo(cx - 2, s.y + 16); } ctx.stroke(); }
    }
  }
  for (const s of L.springs) {
    if (!vis(s)) continue;
    const sq = s.t > 0 ? 6 : 0;
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath();
    for (let i = 0; i < 3; i++) { ctx.moveTo(s.x + 9, s.y + 5 + i * 4 + sq * .2); ctx.lineTo(s.x + s.w - 9, s.y + 7 + i * 4 + sq * .2); }
    ctx.stroke();
    ctx.fillStyle = "#ef4b3f"; roundRect(ctx, s.x, s.y - 6 + sq, s.w, 10, 5); ctx.fill(); outline(3);
  }
  for (const c of L.coins) {
    if (c.got || !vis(c)) continue;
    const sq = Math.abs(Math.cos(time * 3 + c.x * .02)), cy = c.y + Math.sin(time * 3 + c.x * .05) * 2;
    ctx.fillStyle = "#ffc928"; ctx.beginPath(); ctx.ellipse(c.x, cy, 9 * sq + 3, 12, 0, 0, 7); ctx.fill(); outline(2.5);
    ctx.fillStyle = "#fff6cf"; ctx.beginPath(); ctx.ellipse(c.x - 2 * sq, cy - 4, 2.5 * sq + 1, 3.5, 0, 0, 7); ctx.fill();
  }
  for (const p of L.powers) {
    if (p.got || !vis(p)) continue;
    const by = p.y + Math.sin(time * 3 + p.x) * 5, big = p.type === "big", r = big ? 19 : 13;
    ctx.fillStyle = big ? "rgba(47,189,115,.28)" : "rgba(63,124,245,.28)"; disc(p.x, by, r + 10 + Math.sin(time * 6) * 2);
    ctx.fillStyle = big ? "#2fbd73" : "#3f7cf5"; disc(p.x, by, r); outline(3);
    ctx.fillStyle = "#fff"; ctx.font = "800 " + (big ? 26 : 17) + "px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(big ? "+" : "–", p.x, by + 1);
  }
  for (const e of L.enemies) {
    if (!e.alive || !vis(e)) continue;
    const d = e.vx < 0 ? -1 : 1, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    if (e.type === "bird") {
      const fl = Math.sin(time * 14) * 10;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(cx, cy, 19, 11, 0, 0, 7); ctx.fill(); outline(2.5);
      ctx.beginPath(); ctx.moveTo(cx - 7, cy - 2); ctx.lineTo(cx, cy - 18 - fl); ctx.lineTo(cx + 9, cy - 2); ctx.closePath(); ctx.fill(); outline(2.5);
      ctx.fillStyle = "#ffac14"; ctx.beginPath(); ctx.moveTo(cx + d * 17, cy - 4); ctx.lineTo(cx + d * 29, cy); ctx.lineTo(cx + d * 17, cy + 4); ctx.closePath(); ctx.fill(); outline(2);
      ctx.fillStyle = INK; disc(cx + d * 10, cy - 3, 2.5);
    } else if (e.type === "hog") {
      ctx.fillStyle = "#8a5a33";
      ctx.beginPath(); for (let i = 0; i <= 7; i++) { const a = Math.PI + i * Math.PI / 7; ctx.lineTo(cx + Math.cos(a) * 20, e.y + e.h + Math.sin(a) * 22); ctx.lineTo(cx + Math.cos(a + .22) * 31, e.y + e.h + Math.sin(a + .22) * 34); }
      ctx.lineTo(cx + 22, e.y + e.h); ctx.closePath(); ctx.fill(); outline(2.5);
      ctx.fillStyle = "#f3d2a8"; ctx.beginPath(); ctx.ellipse(cx + d * 16, e.y + e.h - 9, 12, 9, 0, 0, 7); ctx.fill(); outline(2.5);
      ctx.fillStyle = INK; disc(cx + d * 19, e.y + e.h - 12, 2.2); disc(cx + d * 28, e.y + e.h - 8, 2.6);
    } else {
      ctx.fillStyle = "#9258ee"; roundRect(ctx, e.x, e.y + 2, e.w, e.h - 8, 8); ctx.fill(); outline(3);
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - 8, e.y + 2); ctx.lineTo(cx - 8, e.y - 6); ctx.lineTo(cx + 8, e.y - 6); ctx.lineTo(cx + 8, e.y + 2); ctx.stroke();
      ctx.fillStyle = INK; disc(e.x + 9, e.y + e.h - 4, 5); disc(e.x + e.w - 9, e.y + e.h - 4, 5);
      const ex = d < 0 ? e.x + 9 : e.x + e.w - 21;
      ctx.fillStyle = "#fff"; disc(ex, e.y + 12, 5); disc(ex + 12, e.y + 12, 5);
      ctx.fillStyle = INK; disc(ex + d * 1.5, e.y + 12, 2.4); disc(ex + 12 + d * 1.5, e.y + 12, 2.4);
    }
  }
  for (const g of L.gates) if (vis({x: g.x - 100, w: 200})) drawGuard(g, th);
  ctx.font = "800 14px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const r of L.rides) {
    if (P.ride === r) continue;
    const rx = r.done ? r.x1 - 70 : r.x0;
    if (!vis({x: rx - 60, w: 240})) continue;
    drawVehicle(r.type, rx + 5, GY - 62, false);
    if (!r.done) {   // Haltestelle
      ctx.fillStyle = INK; ctx.fillRect(rx - 30, GY - 120, 5, 122);
      const sw = r.paid ? 96 : 84;
      ctx.fillStyle = "#ffc928"; roundRect(ctx, rx - 27 - sw / 2, GY - 152, sw, 34, 17); ctx.fill(); outline(3);
      ctx.fillStyle = INK; ctx.font = "800 14px Grandstander, sans-serif"; ctx.fillText(r.paid ? "Einsteigen" : "Ticket " + TICKET, rx - 27, GY - 134);
    }
  }
  const fxx = L.finishX + 60;
  ctx.fillStyle = INK; ctx.fillRect(fxx - 4, GY - 150, 8, 152);
  ctx.font = "800 26px Grandstander, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const tw = Math.max(150, ctx.measureText(L.dest).width + 44);
  ctx.fillStyle = "#ffc928"; roundRect(ctx, fxx - tw / 2, GY - 196, tw, 58, 16); ctx.fill(); outline(4);
  ctx.fillStyle = INK; ctx.fillText(L.dest, fxx, GY - 166);
  for (let i = 0; i < 2; i++) { const px = fxx + (i ? 1 : -1) * (tw / 2 - 14), wv = Math.sin(time * 5 + i) * 4; ctx.fillStyle = CONF[i ? 3 : 0]; ctx.beginPath(); ctx.moveTo(px, GY - 196); ctx.lineTo(px, GY - 226); ctx.lineTo(px + 24, GY - 218 + wv); ctx.lineTo(px, GY - 208); ctx.closePath(); ctx.fill(); outline(2.5); }

  if (!(P.inv > 0 && Math.floor(time * 14) % 2)) {
    if (P.ride) drawVehicle(P.ride.type, P.x, P.y, true);
    else {
      if (P.pow > 0 && (P.pow > 2 || Math.floor(time * 10) % 2)) { ctx.fillStyle = P.scale > 1 ? "rgba(47,189,115,.25)" : "rgba(63,124,245,.25)"; ctx.beginPath(); ctx.ellipse(P.x + P.w / 2, P.y + P.h / 2, P.w, P.h * .62, 0, 0, 7); ctx.fill(); }
      const q = Math.max(-.6, Math.min(1, squash)) * .22;
      ctx.save(); ctx.translate(P.x + P.w / 2, P.y + P.h); ctx.scale(1 + q, 1 - q);
      drawFigure(ctx, 0, 0, P.face, P.walk, P.ground, look, P.scale);
      ctx.restore();
    }
  }
  if (look.pet && pet) drawPet(ctx, pet.x, pet.y - (petFlies(look.pet) || !P.ride ? 0 : 20), pet.f, pet.t, look.pet, 1.15);
  for (const f of fx) {
    const k = f.t / f.d;
    ctx.globalAlpha = f.dust ? (1 - k) * .8 : Math.min(1, (1 - k) * 2);
    ctx.fillStyle = f.c;
    if (f.dust) disc(f.x, f.y - 3, f.r * (1 + k)); else { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.t * 9 + f.r); ctx.fillRect(-f.r, -f.r * .6, f.r * 2, f.r * 1.2); ctx.restore(); }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function draw() {
  if (cv.clientWidth !== lastCW || cv.clientHeight !== lastCH) resize();
  ctx.setTransform(SC, 0, 0, SC, 0, -camY * SC);
  drawFar(L.theme); drawWorld(L.theme);
}
