// Spielfigur: Aussehen, Auswahl am Anfang (mit englischen Begriffen), Waren im Reiseladen, Zeichnen.

export const DEFAULT_LOOK = {
  skin: "#f3c9a5", hair: "#6b4226", style: "ponytail", eyes: "#3b6fb5", size: "mid", glasses: "", freckles: "",
  jacket: "#e9603f", trousers: "#2c4a7c", shoes: "white", hat: "", pack: "#1f8a8a", extra: "", pet: ""
};

// Figur erstellen: [Wert, englisch, deutsch]. Alles gratis.
export const CREATOR = [
  {slot: "size", en: "I'm …", opts: [["tall", "tall", "groß"], ["mid", "medium", "mittel"], ["small", "small", "klein"]]},
  {slot: "style", en: "My hair is …", opts: [["long", "long", "lang"], ["short", "short", "kurz"], ["curly", "curly", "lockig"], ["ponytail", "in a ponytail", "im Pferdeschwanz"]]},
  {slot: "hair", en: "I've got … hair", swatch: true, opts: [["#e8c15a", "blonde", "blond"], ["#6b4226", "brown", "braun"], ["#22201f", "black", "schwarz"], ["#c1502a", "red", "rot"]]},
  {slot: "eyes", en: "I've got … eyes", swatch: true, opts: [["#3b6fb5", "blue", "blau"], ["#6a4423", "brown", "braun"], ["#3f8f55", "green", "grün"], ["#7b8794", "grey", "grau"]]},
  {slot: "skin", en: "My skin is …", swatch: true, opts: [["#f7d9c0", "light", "hell"], ["#f3c9a5", "fair", "hell-mittel"], ["#d9a577", "tan", "mittel"], ["#a8713f", "brown", "braun"], ["#6f4526", "dark", "dunkel"]]},
  {slot: "glasses", en: "Glasses?", opts: [["", "no glasses", "keine Brille"], ["yes", "glasses", "Brille"]]},
  {slot: "freckles", en: "Freckles?", opts: [["", "no freckles", "keine Sommersprossen"], ["yes", "freckles", "Sommersprossen"]]}
];

// Englische Selbstbeschreibung aus dem Aussehen (Stoff aus Unit 3: have got).
export function describe(l) {
  const o = (slot, v) => CREATOR.find(g => g.slot === slot).opts.find(x => x[0] === v);
  const size = l.size === "mid" ? "" : "I'm " + o("size", l.size)[1] + ". ";
  const hc = (o("hair", l.hair) || [0, "brown"])[1], ec = (o("eyes", l.eyes) || [0, "blue"])[1];
  const st = l.style === "ponytail" ? "long " + hc + " hair in a ponytail" : l.style + " " + hc + " hair";
  return size + "I've got " + st + " and " + ec + " eyes. " + (l.glasses ? "I've got glasses." : "I haven't got glasses.")
    + (l.freckles ? " I've got freckles." : "");
}

// Reiseladen: [Wert, englisch, deutsch, Preis]. Preis 0 gehört von Anfang an dazu.
export const SHOP = [
  {slot: "jacket", en: "jacket", de: "Jacke", swatch: true, items: [
    ["#e9603f", "red", "rot", 0], ["#2f6fd0", "blue", "blau", 25], ["#2ea05a", "green", "grün", 25], ["#f2b632", "yellow", "gelb", 30],
    ["#8e44ad", "purple", "lila", 35], ["#ef7fb0", "pink", "rosa", 35], ["#17323a", "dark blue", "dunkelblau", 40], ["#f4f4f0", "white", "weiß", 40],
    ["stripe:#2f6fd0", "striped", "gestreift", 70], ["star:#17323a", "with a star", "mit Stern", 90], ["rain:#f2d230", "raincoat", "Regenmantel", 110]]},
  {slot: "trousers", en: "trousers", de: "Hose", swatch: true, items: [
    ["#2c4a7c", "blue jeans", "blaue Jeans", 0], ["#22201f", "black", "schwarz", 20], ["#7a5a3c", "brown", "braun", 20], ["#3f8f55", "green", "grün", 25],
    ["#c0392b", "red", "rot", 25], ["#f4f4f0", "white", "weiß", 30], ["shorts:#2c4a7c", "shorts", "kurze Hose", 45], ["skirt:#8e44ad", "skirt", "Rock", 45]]},
  {slot: "shoes", en: "shoes", de: "Schuhe", items: [
    ["white", "white trainers", "weiße Sportschuhe", 0], ["red", "red trainers", "rote Sportschuhe", 20], ["black", "black shoes", "schwarze Schuhe", 20],
    ["boots", "brown boots", "braune Stiefel", 45], ["wellies", "yellow wellies", "gelbe Gummistiefel", 60], ["gold", "golden trainers", "goldene Sportschuhe", 150]]},
  {slot: "hat", en: "hat", de: "Hut", items: [
    ["", "no hat", "ohne Hut", 0], ["cap", "cap", "Kappe", 40], ["beanie", "beanie", "Mütze", 45], ["bobble", "bobble hat", "Bommelmütze", 60],
    ["sun", "sun hat", "Sonnenhut", 60], ["party", "party hat", "Partyhut", 70], ["flowers", "flower crown", "Blumenkranz", 80],
    ["headphones", "headphones", "Kopfhörer", 90], ["cowboy", "cowboy hat", "Cowboyhut", 100], ["pirate", "pirate hat", "Piratenhut", 120],
    ["bowler", "bowler hat", "Melone", 120], ["tophat", "top hat", "Zylinder", 160], ["crown", "crown", "Krone", 300]]},
  {slot: "pack", en: "schoolbag", de: "Rucksack", swatch: true, items: [
    ["#1f8a8a", "turquoise", "türkis", 0], ["#c0392b", "red", "rot", 20], ["#f2b632", "yellow", "gelb", 20], ["#8e44ad", "purple", "lila", 25],
    ["#22201f", "black", "schwarz", 25], ["#ef7fb0", "pink", "rosa", 25]]},
  {slot: "extra", en: "extras", de: "Extras", items: [
    ["", "nothing", "nichts", 0], ["scarf", "scarf", "Schal", 50], ["bowtie", "bow tie", "Fliege", 60], ["sunglasses", "sunglasses", "Sonnenbrille", 80],
    ["cape", "cape", "Umhang", 140], ["wings", "butterfly wings", "Schmetterlingsflügel", 200]]},
  // Begleiter laufen oder fliegen im Spiel mit (Tiere aus Unit 9).
  {slot: "pet", en: "pet", de: "Begleiter", items: [
    ["", "no pet", "kein Tier", 0], ["hamster", "hamster", "Hamster", 200], ["tortoise", "tortoise", "Schildkröte", 250], ["rabbit", "rabbit", "Kaninchen", 300],
    ["cat", "cat", "Katze", 350], ["dog", "dog", "Hund", 350], ["budgie", "budgie", "Wellensittich", 400], ["bat", "bat", "Fledermaus", 450],
    ["owl", "owl", "Eule", 500], ["parrot", "parrot", "Papagei", 600], ["capybara", "capybara", "Wasserschwein", 700], ["dragon", "baby dragon", "Drachenbaby", 900]]}
];

/* ---------- Begleiter ---------- */
const PETS = {
  hamster: {c: "#e9b56a", b: "#fff3dc"}, tortoise: {c: "#4fae5a", b: "#b8d98a"}, rabbit: {c: "#f7f4ee", b: "#f5b8c8"}, cat: {c: "#f08a3c", b: "#fff3dc"},
  dog: {c: "#9a6a3f", b: "#f3d9b5"}, capybara: {c: "#b07a45", b: "#8a5a30"}, budgie: {c: "#3fb0e6", b: "#ffe04a", fly: 1}, bat: {c: "#7b5bd6", b: "#b9a6f2", fly: 1},
  owl: {c: "#a0703f", b: "#f3e2c0", fly: 1}, parrot: {c: "#ef4b3f", b: "#ffc928", fly: 1}, dragon: {c: "#2fbd73", b: "#ffd84a", fly: 1}
};
export const petFlies = id => !!(PETS[id] && PETS[id].fly);
// (x, y) ist bei Lauftieren der Fußpunkt, bei Flugtieren die Mitte.
export function drawPet(c, x, y, f, t, id, s = 1) {
  const p = PETS[id]; if (!p) return;
  const INK = "#2a2150", el = (ex, ey, rx, ry, col, line = 2) => { c.fillStyle = col; c.beginPath(); c.ellipse(ex, ey, rx, ry, 0, 0, 7); c.fill(); if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); } };
  const tri = (a, b, d, e, g, k, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.lineTo(g, k); c.closePath(); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.lineJoin = "round"; c.stroke(); };
  const eye = (ex, ey, r = 2) => { c.fillStyle = INK; c.beginPath(); c.arc(ex, ey, r, 0, 7); c.fill(); };
  c.save(); c.translate(x, y); c.scale(f * s, s);
  const step = Math.sin(t * 2) * 2, flap = Math.sin(t * 3);
  if (id === "hamster") {
    el(-4, -8, 3, 3, p.c); el(0, -8, 11, 8, p.c); el(4, -5, 6, 4, p.b, 0); el(6, -15, 3, 3, p.c); eye(6, -10); eye(11, -7, 1.3);
  } else if (id === "tortoise") {
    el(-9 + step * .5, -2, 3, 3, p.b); el(7 - step * .5, -2, 3, 3, p.b); el(14, -8, 5, 4, p.b); eye(16, -9, 1.5);
    c.fillStyle = p.c; c.beginPath(); c.ellipse(0, -5, 13, 11, 0, Math.PI, 0); c.closePath(); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    c.beginPath(); c.moveTo(-5, -14); c.lineTo(-3, -6); c.moveTo(5, -14); c.lineTo(3, -6); c.stroke();
  } else if (id === "rabbit") {
    const hop = Math.abs(Math.sin(t)) * -5; c.translate(0, hop);
    el(-10, -8, 4, 4, "#fff"); el(0, -9, 10, 9, p.c); el(4, -28, 3, 9, p.c); el(9, -27, 3, 9, p.c); el(4, -27, 1.2, 6, p.b, 0); el(8, -17, 7, 6, p.c); eye(10, -18); el(14, -15, 1.5, 1.2, p.b, 0);
  } else if (id === "cat" || id === "dog") {
    c.strokeStyle = INK; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(-11, -10);
    if (id === "cat") c.quadraticCurveTo(-20, -14, -17, -26 + step); else c.lineTo(-18, -18 + Math.sin(t * 5) * 4);
    c.stroke(); c.strokeStyle = p.c; c.lineWidth = 3; c.stroke();
    el(-7 + step, -2, 3, 3, p.c); el(6 - step, -2, 3, 3, p.c); el(0, -10, 12, 8, p.c);
    if (id === "cat") { tri(5, -22, 7, -31, 11, -24, p.c); tri(12, -24, 16, -31, 17, -22, p.c); }
    el(11, -19, 8, 7, p.c);
    if (id === "dog") { el(5, -18, 3.5, 6, "#6b4226"); el(17, -16, 4.5, 3.5, p.b); eye(19.5, -17, 1.6); } else el(15, -16, 3, 2.2, p.b, 0);
    eye(12, -21);
  } else if (id === "capybara") {   // gemütlich, mit Orange auf dem Kopf
    for (const lx of [-10 + step, -3 - step, 6 + step, 12 - step]) el(lx, -2, 2.8, 3.5, p.b);
    c.fillStyle = p.c; c.beginPath(); c.roundRect(-16, -19, 30, 16, 8); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    el(8, -25, 2.5, 3, p.b);
    c.fillStyle = p.c; c.beginPath(); c.roundRect(6, -25, 17, 13, 5); c.fill(); c.stroke();
    eye(14, -20, 1.8); el(21.5, -19, 1.4, 2, INK, 0);
    el(13, -29, 4.5, 4.5, "#ff9a1f"); c.fillStyle = "#2fbd73"; c.fillRect(12.5, -35, 2, 3);
  } else if (id === "bat") {
    tri(-4, -2, -22, -10 - flap * 8, -12, 6, p.c); tri(4, -2, 22, -10 - flap * 8, 12, 6, p.c);
    tri(-5, -8, -4, -15, -1, -9, p.c); tri(5, -8, 4, -15, 1, -9, p.c); el(0, 0, 8, 9, p.c); eye(-3, -2); eye(3, -2);
    c.fillStyle = "#fff"; c.fillRect(-2, 3, 1.6, 3); c.fillRect(.5, 3, 1.6, 3);
  } else if (id === "dragon") {
    tri(-4, -4, -20, -16 - flap * 7, -12, 2, p.b); tri(-10, 2, -22, 8, -10, 7, p.c);
    el(-2, 2, 11, 9, p.c); el(0, 5, 6, 5, p.b, 0); el(10, -8, 8, 7, p.c); tri(6, -13, 8, -20, 11, -14, p.b); el(16, -6, 4, 3, p.c); eye(11, -10); eye(18, -7, 1);
  } else {   // Vögel
    const owl = id === "owl";
    tri(-6, 2, -18, 6, -8, 8, p.c);
    el(0, 0, owl ? 11 : 9, owl ? 12 : 9, p.c); el(2, 3, owl ? 6 : 5, owl ? 7 : 5, p.b, 0);
    tri(-2, -2, -14, -8 - flap * 9, -6, 5, id === "parrot" ? "#3f7cf5" : p.c);
    if (owl) { tri(-8, -9, -7, -16, -3, -11, p.c); tri(8, -9, 7, -16, 3, -11, p.c); el(-4, -4, 4.5, 4.5, "#fff"); el(4, -4, 4.5, 4.5, "#fff"); eye(-3, -4); eye(5, -4); tri(-1, -1, 3, -1, 1, 3, "#ffac14"); }
    else { el(7, -8, 6, 6, p.c); eye(9, -9); tri(12, -9, 18, -6, 12, -4, id === "parrot" ? "#2a2150" : "#ffac14"); }
  }
  c.restore();
}

function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
const split = v => { const i = v.indexOf(":"); return v[0] === "#" || i < 0 ? ["", v] : [v.slice(0, i), v.slice(i + 1)]; };
const SHOES = {white: ["#f4f4f0", 0], red: ["#d93a2b", 0], black: ["#22201f", 0], boots: ["#7a4f28", 1], wellies: ["#f2d230", 1], gold: ["#f2b632", 0]};

// Zeichnet die Figur. (cx, footY) ist der Punkt zwischen den Füßen, f die Blickrichtung (1 oder -1),
// walk die Laufphase, ground ob sie am Boden steht, s die Größe im Spiel.
export function drawFigure(c, cx, footY, f, walk, ground, look, s) {
  const l = look, hs = l.size === "tall" ? 1.08 : l.size === "small" ? .92 : 1;
  c.save(); c.translate(cx, footY); c.scale(f * s * hs, s * hs);
  c.lineCap = "round"; c.lineJoin = "round";
  const sw = ground ? Math.sin(walk) : .75, bob = ground ? Math.abs(Math.cos(walk)) * 1.2 : 0;
  const [jk, jc] = split(l.jacket), [tk, tc] = split(l.trousers), [shoeC, tall] = SHOES[l.shoes] || SHOES.white;
  const dark = "rgba(0,0,0,.16)";

  // Umhang und Flügel liegen hinter allem
  if (l.extra === "cape") {
    c.fillStyle = "#c0392b"; c.beginPath(); c.moveTo(-6, -33 - bob); c.lineTo(-22 - sw * 3, -8); c.lineTo(-8 - sw * 2, -6); c.lineTo(2, -30 - bob); c.fill();
  } else if (l.extra === "wings") {
    const fl = Math.sin(walk * 1.5) * .25;
    for (const [col, rx, ry, oy] of [["#ef7fb0", 13, 9, -32], ["#8e44ad", 9, 7, -20]]) {
      c.fillStyle = col; c.save(); c.translate(-9, oy - bob); c.rotate(-.5 + fl); c.beginPath(); c.ellipse(-rx * .7, 0, rx, ry, 0, 0, 7); c.fill(); c.restore();
    }
  }

  // hinterer Arm
  c.strokeStyle = jc; c.lineWidth = 5.5;
  c.beginPath(); c.moveTo(-3, -30 - bob); c.lineTo(-3 + sw * 6, -19 - bob); c.stroke();
  c.fillStyle = l.skin; c.beginPath(); c.arc(-3 + sw * 6.6, -17.5 - bob, 2.8, 0, 7); c.fill();

  // Rucksack
  c.fillStyle = l.pack; rr(c, -17, -34 - bob, 11, 19, 4); c.fill();
  c.fillStyle = dark; rr(c, -17, -24 - bob, 11, 9, 3); c.fill();

  // Beine und Schuhe
  const leg = (hx, d, back) => {
    const fx = hx + d * 7, fy = ground ? -3 - Math.max(0, d * (back ? -1 : 1)) * 2.5 : (back ? -6 : -4);
    const kx = hx + d * 3.5 + 1.5, ky = -9;
    c.lineWidth = 6.5;
    if (tk === "shorts" || tk === "skirt") {
      c.strokeStyle = l.skin; c.beginPath(); c.moveTo(hx, -15); c.lineTo(kx, ky); c.lineTo(fx, fy); c.stroke();
      if (tk === "shorts") { c.strokeStyle = tc; c.lineWidth = 7.5; c.beginPath(); c.moveTo(hx, -15); c.lineTo((hx + kx) / 2, (ky - 15) / 2 - 1); c.stroke(); }
    } else { c.strokeStyle = tc; c.beginPath(); c.moveTo(hx, -15); c.lineTo(kx, ky); c.lineTo(fx, fy); c.stroke(); }
    if (back) { c.strokeStyle = dark; c.lineWidth = 6.5; c.beginPath(); c.moveTo(hx, -15); c.lineTo(kx, ky); c.lineTo(fx, fy); c.stroke(); }
    if (tall) { c.strokeStyle = shoeC; c.lineWidth = 7; c.beginPath(); c.moveTo((kx + fx) / 2, (ky + fy) / 2); c.lineTo(fx, fy); c.stroke(); }
    c.fillStyle = shoeC; c.beginPath(); c.ellipse(fx + 2.5, fy + 1.5, 6, 3.4, 0, 0, 7); c.fill();
    c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(fx - 3, fy + 3.4, 11, 1.4);
  };
  leg(-3, -sw, true); leg(3, sw, false);

  // Oberkörper
  c.fillStyle = jc; rr(c, -10, -35 - bob, 20, 23, 7); c.fill();
  if (tk === "skirt") { c.fillStyle = tc; c.beginPath(); c.moveTo(-10, -17 - bob); c.lineTo(10, -17 - bob); c.lineTo(13, -9); c.lineTo(-13, -9); c.fill(); }
  if (jk === "stripe") { c.fillStyle = "#fff"; for (let i = 0; i < 3; i++) c.fillRect(-9.5, -31 - bob + i * 6, 19, 2.4); }
  else if (jk === "star") { c.fillStyle = "#f2b632"; star(c, 2, -24 - bob, 5.5); }
  else if (jk === "rain") { c.fillStyle = dark; c.fillRect(-10, -15 - bob, 20, 2); c.fillStyle = "#17323a"; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(4, -30 - bob + i * 5, 1, 0, 7); c.fill(); } }
  else { c.strokeStyle = dark; c.lineWidth = 1.4; c.beginPath(); c.moveTo(3, -33 - bob); c.lineTo(3, -14 - bob); c.stroke(); }
  c.fillStyle = dark; rr(c, -10, -17 - bob, 20, 5, 2.5); c.fill();
  // Rucksackgurt
  c.strokeStyle = l.pack; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-6, -34 - bob); c.lineTo(-4, -20 - bob); c.stroke();

  // Hals, Schal, Fliege
  c.fillStyle = l.skin; c.fillRect(-2.5, -38 - bob, 6, 5);
  if (l.extra === "scarf") {
    c.fillStyle = "#d93a2b"; rr(c, -8, -38 - bob, 17, 6, 3); c.fill();
    c.beginPath(); c.moveTo(-6, -36 - bob); c.lineTo(-17 - sw * 2, -28 - bob); c.lineTo(-14 - sw * 2, -24 - bob); c.lineTo(-3, -33 - bob); c.fill();
    c.fillStyle = "#fff"; c.fillRect(-2, -38 - bob, 2, 6); c.fillRect(4, -38 - bob, 2, 6);
  } else if (l.extra === "bowtie") {
    c.fillStyle = "#c0392b"; c.beginPath(); c.moveTo(4, -34 - bob); c.lineTo(-1, -37.5 - bob); c.lineTo(-1, -30.5 - bob); c.fill();
    c.beginPath(); c.moveTo(4, -34 - bob); c.lineTo(9, -37.5 - bob); c.lineTo(9, -30.5 - bob); c.fill();
  }

  // Kopf: Haare hinten, Gesicht, Haare vorn
  const hy = -48 - bob, R = 12.5, hc = l.hair;
  c.fillStyle = hc;
  if (l.style === "long") { c.beginPath(); c.ellipse(-3, hy + 3, 14, 15, 0, 0, 7); c.fill(); rr(c, -16, hy + 2, 15, 19 + sw * 1.2, 6); c.fill(); }
  else if (l.style === "ponytail") { c.beginPath(); c.ellipse(-15, hy + 6 + sw * 1.5, 5, 11, .35, 0, 7); c.fill(); c.fillStyle = "#d93a2b"; c.beginPath(); c.arc(-11.5, hy - 2, 2.6, 0, 7); c.fill(); c.fillStyle = hc; }
  else if (l.style === "curly") { for (const [x, y, r] of [[-11, hy - 3, 7], [-13, hy + 5, 7], [-10, hy + 12, 6], [-4, hy - 10, 7], [5, hy - 12, 6.5], [11, hy - 8, 5]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }
  c.fillStyle = l.skin; c.beginPath(); c.arc(1, hy, R, 0, 7); c.fill();
  c.beginPath(); c.arc(-4, hy + 2, 3, 0, 7); c.fill();                                    // Ohr
  // Haare oben
  c.fillStyle = hc;
  c.beginPath(); c.arc(1, hy, R + .9, Math.PI * .93, Math.PI * 1.86); c.closePath(); c.fill();
  c.beginPath(); c.ellipse(5, hy - 9.5, 8.5, 4.6, .25, 0, 7); c.fill();                    // Stirnfransen
  if (l.style === "curly") { for (const [x, y, r] of [[-5, hy - 9, 5.5], [2, hy - 12, 5.5], [9, hy - 9, 4.5]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }
  // Gesicht
  const eye = (x, r) => {
    c.fillStyle = "#fff"; c.beginPath(); c.ellipse(x, hy, r, r * 1.2, 0, 0, 7); c.fill();
    c.fillStyle = l.eyes; c.beginPath(); c.arc(x + .7, hy + .3, r * .72, 0, 7); c.fill();
    c.fillStyle = "#17323a"; c.beginPath(); c.arc(x + .9, hy + .3, r * .38, 0, 7); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(x + 1.5, hy - .7, r * .22, 0, 7); c.fill();
  };
  eye(4, 2.6); eye(10, 2.3);
  c.strokeStyle = hc; c.lineWidth = 1.2; c.beginPath(); c.moveTo(1.5, hy - 4.6); c.lineTo(6, hy - 5.2); c.moveTo(8.5, hy - 5.2); c.lineTo(11.8, hy - 4.6); c.stroke();
  c.strokeStyle = "#8a3b2a"; c.lineWidth = 1.3; c.beginPath(); c.arc(7.5, hy + 4.2, 3, .15 * Math.PI, .8 * Math.PI); c.stroke();
  c.fillStyle = "rgba(233,96,63,.28)"; c.beginPath(); c.arc(2.5, hy + 4.5, 2.6, 0, 7); c.fill();
  if (l.freckles) { c.fillStyle = "rgba(140,80,40,.7)"; for (const [x, y] of [[1.5, hy + 3.5], [3.5, hy + 5], [5, hy + 3.2], [10.5, hy + 3.6]]) { c.beginPath(); c.arc(x, y, .6, 0, 7); c.fill(); } }
  if (l.glasses || l.extra === "sunglasses") {
    const sun = l.extra === "sunglasses";
    c.strokeStyle = "#17323a"; c.lineWidth = 1.2; c.fillStyle = sun ? "#17323a" : "rgba(255,255,255,.25)";
    for (const x of [4, 10]) { c.beginPath(); c.arc(x, hy + .2, 3.4, 0, 7); c.fill(); c.stroke(); }
    c.beginPath(); c.moveTo(.6, hy); c.lineTo(-5, hy + .5); c.stroke();
  }
  hat(c, l.hat, hy, R);

  // vorderer Arm
  c.strokeStyle = jc; c.lineWidth = 5.5;
  c.beginPath(); c.moveTo(2, -30 - bob); c.lineTo(2 - sw * 6, -19 - bob); c.stroke();
  c.strokeStyle = dark; c.lineWidth = 1; c.beginPath(); c.moveTo(2, -30 - bob); c.lineTo(2 - sw * 6, -19 - bob); c.stroke();
  c.fillStyle = l.skin; c.beginPath(); c.arc(2 - sw * 6.6, -17.5 - bob, 2.8, 0, 7); c.fill();
  c.restore();
}

function star(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.closePath(); c.fill();
}

function hat(c, id, hy, R) {
  const top = hy - R;   // Scheitel
  if (id === "cap") { c.fillStyle = "#2c4a7c"; c.beginPath(); c.arc(1, hy - 3, R + 1, Math.PI, 0); c.fill(); rr(c, 6, hy - 6, 15, 3.6, 1.8); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(1, top - 1.5, 1.6, 0, 7); c.fill(); }
  else if (id === "beanie" || id === "bobble") {
    c.fillStyle = id === "beanie" ? "#2ea05a" : "#d93a2b"; c.beginPath(); c.arc(1, hy - 3, R + 1.2, Math.PI, 0); c.fill();
    c.fillStyle = id === "beanie" ? "#237a45" : "#fff"; rr(c, -13, hy - 6.5, 28, 5, 2.5); c.fill();
    if (id === "bobble") { c.fillStyle = "#fff"; c.beginPath(); c.arc(1, top - 4.5, 4.5, 0, 7); c.fill(); }
  }
  else if (id === "sun") { c.fillStyle = "#f2d16b"; c.beginPath(); c.ellipse(1, hy - 6, 22, 4.5, 0, 0, 7); c.fill(); c.beginPath(); c.arc(1, hy - 6, R - 1, Math.PI, 0); c.fill(); c.fillStyle = "#d93a2b"; c.fillRect(-10.5, hy - 9.5, 23, 3); }
  else if (id === "party") { c.fillStyle = "#8e44ad"; c.beginPath(); c.moveTo(-8, hy - 8); c.lineTo(2, top - 17); c.lineTo(11, hy - 8); c.fill(); c.fillStyle = "#f2b632"; for (const [x, y] of [[-1, hy - 11], [5, hy - 12], [2, hy - 18]]) { c.beginPath(); c.arc(x, y, 1.5, 0, 7); c.fill(); } c.beginPath(); c.arc(2, top - 18, 3, 0, 7); c.fill(); }
  else if (id === "flowers") { const cols = ["#ef7fb0", "#f2b632", "#fff", "#8e44ad", "#ef7fb0", "#f2b632"]; for (let i = 0; i < 6; i++) { const a = Math.PI * (1.05 + i * .17); c.fillStyle = cols[i]; c.beginPath(); c.arc(1 + Math.cos(a) * (R + .5), hy + Math.sin(a) * (R + .5), 3.2, 0, 7); c.fill(); c.fillStyle = "#f2b632"; c.beginPath(); c.arc(1 + Math.cos(a) * (R + .5), hy + Math.sin(a) * (R + .5), 1.1, 0, 7); c.fill(); } }
  else if (id === "headphones") { c.strokeStyle = "#22201f"; c.lineWidth = 3; c.beginPath(); c.arc(0, hy, R + 2, Math.PI * 1.08, Math.PI * 1.75); c.stroke(); c.fillStyle = "#d93a2b"; rr(c, -8.5, hy - 2.5, 8, 11, 3.5); c.fill(); }
  else if (id === "cowboy") { c.fillStyle = "#9a6a3a"; c.beginPath(); c.ellipse(1, hy - 6, 23, 4.5, -.06, 0, 7); c.fill(); rr(c, -9, top - 9, 20, 15, 5); c.fill(); c.fillStyle = "#5c3d1e"; c.fillRect(-9, hy - 10, 20, 2.6); }
  else if (id === "pirate") { c.fillStyle = "#22201f"; c.beginPath(); c.moveTo(-17, hy - 5); c.quadraticCurveTo(1, top - 22, 19, hy - 5); c.quadraticCurveTo(1, hy - 10, -17, hy - 5); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(1, hy - 12, 3, 0, 7); c.fill(); c.fillRect(-3, hy - 9.5, 8, 1.4); }
  else if (id === "bowler") { c.fillStyle = "#1b1b1b"; c.beginPath(); c.ellipse(1, hy - 6, 18, 3.6, 0, 0, 7); c.fill(); c.beginPath(); c.arc(1, hy - 6, R - 1, Math.PI, 0); c.fill(); }
  else if (id === "tophat") { c.fillStyle = "#1b1b1b"; c.beginPath(); c.ellipse(1, hy - 7, 17, 3.4, 0, 0, 7); c.fill(); c.fillRect(-9, top - 16, 20, 21); c.fillStyle = "#c0392b"; c.fillRect(-9, hy - 12, 20, 3); }
  else if (id === "crown") { c.fillStyle = "#f2b632"; c.beginPath(); c.moveTo(-11, hy - 6); c.lineTo(-11, top - 9); c.lineTo(-5, top - 3); c.lineTo(1, top - 11); c.lineTo(7, top - 3); c.lineTo(13, top - 9); c.lineTo(13, hy - 6); c.fill(); c.fillStyle = "#d93a2b"; c.beginPath(); c.arc(1, hy - 9, 1.8, 0, 7); c.fill(); c.fillStyle = "#3b6fb5"; c.beginPath(); c.arc(-6, hy - 9, 1.4, 0, 7); c.arc(8, hy - 9, 1.4, 0, 7); c.fill(); }
}
