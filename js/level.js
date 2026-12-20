// Levelbau: erzeugt aus der Zahl der Schranken eine Strecke mit Gräben, Kisten, Plattformen, Münzen und Gegnern.
export const W = 960, H = 540, GY = 440;

// nGates: Zahl der normalen Schranken. diff: 0 (leicht) bis 1 (schwer).
export function buildLevel(nGates, diff) {
  const solids = [], coins = [], enemies = [], gates = [];
  let x = 500, segStart = -400;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const flat = w => { x += w; };
  const pit = w => { solids.push({x: segStart, y: GY, w: x - segStart, h: 200, type: "ground"}); x += w; segStart = x; };
  const coin = (cx, cy) => coins.push({x: cx, y: cy, got: false});
  const arc = (x0, w, top) => { for (let i = 0; i < 5; i++) { const t = i / 4; coin(x0 + t * w, GY - 40 - top * 4 * t * (1 - t)); } };

  const features = {
    coins() { arc(x + 40, 220, 30); flat(300); },
    pit() { flat(110); const w = rnd(90, 110 + 60 * diff); arc(x - 30, w + 60, 110); pit(w); flat(110); },
    crate() {
      flat(150);
      const h = Math.random() < .4 + diff * .3 ? 84 : 48;
      solids.push({x, y: GY - h, w: 56, h, type: "crate"});
      coin(x + 28, GY - h - 60);
      flat(56 + 150);
    },
    platform() {
      flat(90);
      solids.push({x, y: GY - 105, w: 150, h: 18, type: "plat"});
      for (let i = 0; i < 3; i++) coin(x + 35 + i * 40, GY - 140);
      if (Math.random() < .5) {
        solids.push({x: x + 200, y: GY - 200, w: 130, h: 18, type: "plat"});
        for (let i = 0; i < 3; i++) coin(x + 225 + i * 40, GY - 235);
        flat(200);
      }
      flat(250);
    },
    enemy() {
      flat(60);
      enemies.push({x: x + 200, y: GY - 34, w: 44, h: 34, min: x + 40, max: x + 340, vx: -(50 + 50 * diff), alive: true});
      flat(400);
    },
    island() {
      flat(100);
      const g = 250;
      solids.push({x: x + g / 2 - 45, y: GY - 30, w: 90, h: 18, type: "plat"});
      coin(x + g / 2, GY - 80);
      pit(g); flat(110);
    }
  };
  const pool = ["coins", "pit", "crate", "platform", "enemy"];
  if (diff > .25) pool.push("pit", "enemy");
  if (diff > .4) pool.push("island");

  let lastF = "";
  for (let g = 0; g < nGates; g++) {
    for (let k = 0; k < (g % 2 ? 1 : 2); k++) {
      let f; do { f = pool[Math.floor(Math.random() * pool.length)]; } while (f === lastF);
      lastF = f; features[f]();
    }
    flat(200);
    gates.push({x, w: 22, open: false, anim: 0, final: false});
    flat(170);
  }
  // Ziel: letzte Kontrolle, dann das Ortsschild
  flat(260);
  gates.push({x, w: 22, open: false, anim: 0, final: true});
  flat(320);
  const finishX = x;
  flat(900);
  solids.push({x: segStart, y: GY, w: x - segStart, h: 200, type: "ground"});
  return {solids, coins, enemies, gates, finishX, length: x};
}
