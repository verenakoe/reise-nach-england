// Levelbau: erzeugt aus der Liste der Schranken eine Strecke mit Gräben, Kisten, Schwebebalken, Liften,
// Sprungfedern, Tunneln, Gegnern, Sondermünzen und einer Fahrt mit Auto, Zug oder Bus.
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

  const features = {
    pit() { flat(110); const w = rnd(90, 110 + 60 * diff); arc(x - 20, w + 40, 100); pit(w); flat(110); },
    crate() {
      flat(150);
      const hgt = Math.random() < .4 + diff * .3 ? 84 : 48;
      solids.push({x, y: GY - hgt, w: 56, h: hgt, type: "crate"});
      coin(x + 28, GY - hgt - 60);
      x += 56; flat(150);
    },
    platform() {
      flat(90);
      solids.push({x, y: GY - 105, w: 150, h: 18, type: "plat"});
      coin(x + 50, GY - 140); coin(x + 100, GY - 140);
      solids.push({x: x + 200, y: GY - 200, w: 130, h: 18, type: "plat"});
      coin(x + 245, GY - 235); coin(x + 285, GY - 235);
      flat(450);
    },
    enemy() {
      flat(60);
      enemies.push({type: "case", x: x + 200, y: GY - 34, w: 44, h: 34, min: x + 40, max: x + 340, vx: -(50 + 50 * diff), alive: true});
      flat(400);
    },
    bird() {
      flat(60);
      enemies.push({type: "bird", x: x + 300, y: GY - 95, by: GY - 95, w: 42, h: 26, min: x, max: x + 440, vx: -(90 + 60 * diff), alive: true});
      arc(x + 120, 200, 10, 2);
      flat(440);
    },
    // Schwebebalken: wandert über einen breiten Graben hin und her
    mover() {
      flat(110);
      const w = 300 + 60 * diff, a = (w - 110) / 2 - 8;
      solids.push({x: x + (w - 110) / 2, y: GY - 8, w: 110, h: 18, type: "plat", mv: {ax: "x", b: x + (w - 110) / 2, a, sp: 1.3 + diff * .4, ph: Math.random() * 6}});
      arc(x + 40, w - 80, 20, 3);
      pit(w); flat(110);
    },
    // Lift: fährt auf und ab, oben wartet ein Sims mit Münzen
    lift() {
      flat(120);
      solids.push({x, y: GY - 135, w: 90, h: 18, type: "plat", mv: {ax: "y", b: GY - 135, a: 95, sp: 1.5, ph: Math.random() * 6}});
      solids.push({x: x + 130, y: GY - 230, w: 220, h: 18, type: "plat"});
      for (let i = 0; i < 4; i++) coin(x + 165 + i * 50, GY - 265);
      flat(430);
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
      enemies.push({type: "case", x: x + 120, y: GY - 34, w: 44, h: 34, min: x, max: x + 260, vx: -70, alive: true});
      flat(300);
    }
  };

  const ride = () => {
    flat(180);
    const x0 = x; x += 120; flat(240);
    for (let i = 0; i < 4; i++) {
      const w = rnd(130, 170);
      arc(x - 10, w + 20, 130, 3);
      pit(w);
      const f = rnd(240, 340); coin(x + f / 2, GY - 40); flat(f);
    }
    rides.push({x0, x1: x, type: RIDE[theme] || "car", paid: false, done: false, told: false});
    flat(220);
  };

  let bag = [];
  const draw = () => { if (!bag.length) bag = Object.keys(features).sort(() => Math.random() - .5); return bag.pop(); };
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
