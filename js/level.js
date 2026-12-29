// Levelbau: erzeugt aus der Liste der Schranken eine Strecke mit Gräben, Trittsteinen, Treppen, Kisten, Schwebe- und
// Bröselbalken, Liften, Sprungfedern, Mauern, Tunneln, Gegnern, Sondermünzen und einer Fahrt mit Auto, Zug oder Bus.
export const W = 960, H = 540, GY = 440;

const PROPS = {
  alps: ["fir", "fir", "flower"], hills: ["tree", "fir", "flower"], city: ["lamp", "tree", "lamp"],
  fields: ["flower", "windmill", "tree", "flower"], sea: ["lamp"], cliffs: ["tree", "flower"], london: ["lamp", "phonebox", "lamp"]
};
const RIDE = {alps: "car", fields: "car", sea: "car", hills: "train", city: "train", cliffs: "bus", london: "bus"};

// gateKinds: z. B. ["v","v","g","v"]. diff: 0 (leicht) bis 1 (schwer). theme: Landschaft.
export function buildLevel(gateKinds, diff, theme) {
  const solids = [], coins = [], enemies = [], gates = [], springs = [], powers = [], rides = [], props = [];
  let x = 500, segStart = -400;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const plist = PROPS[theme] || PROPS.hills;
  const flat = w => {
    if (w >= 100 && Math.random() < .6) props.push({x: x + rnd(20, w - 20), t: plist[Math.floor(Math.random() * plist.length)], s: rnd(.85, 1.2)});
    x += w;
  };
  const pit = w => { solids.push({x: segStart, y: GY, w: x - segStart, h: 200, type: "ground"}); x += w; segStart = x; };
  const coin = (cx, cy) => coins.push({x: cx, y: cy, got: false});
  const arc = (x0, w, top, n = 3) => { for (let i = 0; i < n; i++) { const t = n === 1 ? .5 : i / (n - 1); coin(x0 + t * w, GY - 40 - top * 4 * t * (1 - t)); } };

  // Erhöhter Boden, auf dem man stehen kann (Stufe, Hochebene, Mauer).
  const raise = (rx, w, hgt) => solids.push({x: rx, y: GY - hgt, w, h: hgt, type: "ground", up: true});
  const caseAt = (ex, min, max, y = GY) => enemies.push({type: "case", x: ex, y: y - 34, w: 44, h: 34, min, max, vx: -(70 + 70 * diff), alive: true});

  const features = {
    pit() { flat(110); const w = rnd(125, 150 + 40 * diff); arc(x - 20, w + 40, 100); pit(w); flat(110); },
    // Trittsteine: mehrere Gräben hintereinander, dazwischen nur schmale Inseln
    stones() {
      flat(100);
      const n = diff > .6 ? 3 : 2;
      for (let i = 0; i <= n; i++) {
        const w = rnd(120, 135 + 25 * diff);
        arc(x - 10, w + 20, 90, 2); pit(w);
        if (i < n) { coin(x + 36, GY - 40); x += rnd(70, 96); }
      }
      flat(110);
    },
    crate() {
      flat(140);
      const tall = Math.random() < .5 + diff * .3;
      solids.push({x, y: GY - 48, w: 56, h: 48, type: "crate"});
      if (tall) { solids.push({x: x + 56, y: GY - 96, w: 56, h: 96, type: "crate"}); coin(x + 84, GY - 150); }
      else coin(x + 28, GY - 110);
      x += tall ? 112 : 56; flat(140);
    },
    // Treppe auf eine Hochebene, oben ein Koffer, danach ein Sprung über einen Graben
    stairs() {
      flat(110);
      raise(x, 90, 70); raise(x + 90, 330, 140);
      for (let i = 0; i < 4; i++) coin(x + 150 + i * 60, GY - 180);
      if (diff > .3) caseAt(x + 300, x + 100, x + 410, GY - 140);
      x += 420;
      const w = rnd(150, 180 + 30 * diff); arc(x, w, 60, 3); pit(w);
      flat(130);
    },
    platform() {
      flat(90);
      solids.push({x, y: GY - 105, w: 120, h: 18, type: "plat"});
      coin(x + 40, GY - 140); coin(x + 80, GY - 140);
      solids.push({x: x + 190, y: GY - 200, w: 110, h: 18, type: "plat"});
      coin(x + 225, GY - 235); coin(x + 265, GY - 235);
      if (diff > .4) enemies.push({type: "hog", x: x + 200, y: GY - 30, w: 46, h: 30, min: x + 60, max: x + 380, vx: -45, alive: true});
      flat(430);
    },
    // Breiter Graben mit festen Balken in verschiedenen Höhen
    hop() {
      flat(110);
      const hs = [30, 95, 45];
      hs.forEach((hh, i) => { solids.push({x: x + 110 + i * 190, y: GY - hh, w: 84, h: 18, type: "plat"}); coin(x + 152 + i * 190, GY - hh - 40); });
      pit(110 + 3 * 190 - 10); flat(110);
    },
    // Bröselbalken: halten nur kurz
    crumble() {
      flat(110);
      for (let i = 0; i < 3; i++) { solids.push({x: x + 75 + i * 150, y: GY - 14, w: 88, h: 18, type: "plat", cr: true, ct: 0}); coin(x + 119 + i * 150, GY - 60); }
      pit(75 + 3 * 150 - 10); flat(110);
    },
    enemy() {
      flat(60);
      caseAt(x + 200, x + 40, x + 340);
      if (diff > .55) caseAt(x + 330, x + 180, x + 480);
      flat(diff > .55 ? 520 : 400);
    },
    // Igel: draufspringen hilft nicht, nur drüberspringen
    hog() {
      flat(80);
      enemies.push({type: "hog", x: x + 160, y: GY - 30, w: 46, h: 30, min: x + 30, max: x + 300, vx: -(40 + 30 * diff), alive: true});
      arc(x + 80, 180, 110, 3);
      flat(340);
    },
    bird() {
      flat(60);
      enemies.push({type: "bird", x: x + 300, y: GY - 95, by: GY - 95, w: 42, h: 26, min: x, max: x + 440, vx: -(110 + 70 * diff), alive: true});
      if (diff > .5) enemies.push({type: "bird", x: x + 120, y: GY - 150, by: GY - 150, w: 42, h: 26, min: x, max: x + 440, vx: 90 + 60 * diff, alive: true});
      arc(x + 120, 200, 10, 2);
      flat(440);
    },
    // Schwebebalken: wandert über einen breiten Graben hin und her
    mover() {
      flat(110);
      const w = 340 + 80 * diff, bw = 100 - 20 * diff, a = (w - bw) / 2 - 8;
      solids.push({x: x + (w - bw) / 2, y: GY - 8, w: bw, h: 18, type: "plat", mv: {ax: "x", b: x + (w - bw) / 2, a, sp: 1.5 + diff * .6, ph: Math.random() * 6}});
      arc(x + 40, w - 80, 20, 3);
      pit(w); flat(110);
    },
    // Lift: fährt auf und ab, oben wartet ein Sims mit Münzen
    lift() {
      flat(120);
      solids.push({x, y: GY - 135, w: 84, h: 18, type: "plat", mv: {ax: "y", b: GY - 135, a: 95, sp: 1.7, ph: Math.random() * 6}});
      solids.push({x: x + 130, y: GY - 230, w: 220, h: 18, type: "plat"});
      for (let i = 0; i < 4; i++) coin(x + 165 + i * 50, GY - 265);
      flat(430);
    },
    // Sprungfeder vor einer hohen Mauer: ohne Feder kommt man nicht hinauf
    wall() {
      flat(120);
      springs.push({x, y: GY - 14, w: 46, h: 14, t: 0});
      raise(x + 150, 190, 200);
      for (let i = 0; i < 3; i++) coin(x + 190 + i * 55, GY - 240);
      x += 340; flat(140);
    },
    spring() {
      flat(120);
      springs.push({x, y: GY - 14, w: 46, h: 14, t: 0});
      for (let i = 0; i < 4; i++) { const t = i / 3; coin(x + 60 + t * 240, GY - 60 - 240 * 4 * t * (1 - t) * .9 - 30); }
      flat(380);
    },
    // Tunnel: nur klein kommt man unten durch, sonst geht es obendrüber
    tunnel() {
      flat(100);
      powers.push({x, y: GY - 50, type: "small", got: false});
      flat(170);
      solids.push({x, y: GY - 125, w: 240, h: 85, type: "block"});
      for (let i = 0; i < 5; i++) coin(x + 30 + i * 45, GY - 18);
      x += 240; flat(150);
    },
    // Riesenmünze, danach Kisten und ein Koffer zum Umrennen
    big() {
      flat(100);
      powers.push({x, y: GY - 50, type: "big", got: false});
      flat(160);
      solids.push({x, y: GY - 84, w: 56, h: 84, type: "crate"}, {x: x + 56, y: GY - 84, w: 56, h: 84, type: "crate"});
      coin(x + 56, GY - 150);
      x += 112; flat(120);
      caseAt(x + 120, x, x + 260);
      flat(300);
    }
  };
  // Die schwierigeren Bausteine kommen erst mit steigender Schwierigkeit dazu.
  const MIN = {stones: .2, hog: .15, hop: .3, wall: .3, crumble: .4};

  const ride = () => {
    flat(180);
    const x0 = x; x += 120; flat(240);
    for (let i = 0; i < 4; i++) {
      const w = rnd(150, 190 + 30 * diff);
      arc(x - 10, w + 20, 130, 3);
      pit(w);
      const f = rnd(240, 340); coin(x + f / 2, GY - 40); flat(f);
    }
    rides.push({x0, x1: x, type: RIDE[theme] || "car", paid: false, done: false, told: false});
    flat(220);
  };

  let bag = [];
  const draw = () => { if (!bag.length) bag = Object.keys(features).filter(k => diff >= (MIN[k] || 0)).sort(() => Math.random() - .5); return bag.pop(); };
  const n = gateKinds.length, rideAt = new Set(n >= 6 ? [1, n - 2] : n >= 2 ? [1] : [0]);

  gateKinds.forEach((kind, g) => {
    if (rideAt.has(g)) { ride(); features[draw()](); }
    else for (let k = 0; k < 3; k++) features[draw()]();
    flat(200);
    gates.push({x, w: 22, open: false, anim: 0, final: false, kind, idx: g});
    x += 170;
  });
  if (!n) { ride(); features[draw()](); }
  // Ziel: letzte Kontrolle, dann das Ortsschild
  flat(260);
  gates.push({x, w: 22, open: false, anim: 0, final: true, kind: "f", idx: n});
  x += 320;
  const finishX = x;
  x += 900;
  solids.push({x: segStart, y: GY, w: x - segStart, h: 200, type: "ground"});
  return {solids, coins, enemies, gates, springs, powers, rides, props, finishX, length: x};
}
