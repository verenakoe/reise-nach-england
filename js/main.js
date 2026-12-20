// Zusammenbau: Reisekarte, Reiseladen, Etappenablauf, Schranken, Spielstand.
import {UNITS, START, STOPS, ITEMS, BYID, STAGES} from "./content.js";
import {S, load, save, reset, exportCode, importCode, today} from "./save.js";
import * as game from "./game.js";
import {ask, h} from "./quiz.js";

const $ = s => document.querySelector(s);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const placeBefore = u => u === 1 ? START : STOPS[u - 2][0];

load();
game.setMuted(S.mute);
game.setLook(S.look);

// laufende Etappe: {idx, st, replay, plan: [{kind, items}], retry: [], review:Set, total, open, mistakes}
let run = null;

/* ---------- Reisekarte ---------- */
const nextIdx = () => STAGES.findIndex(st => !S.done[st.id]);

function renderMap() {
  const ni = nextIdx(), doneN = STAGES.filter(st => S.done[st.id]).length;
  $("#mCoins").textContent = S.coins;
  $("#mStages").textContent = doneN + " von " + STAGES.length;
  $("#mItems").textContent = ITEMS.filter(i => (S.items[i.id] || [0])[0] > 0).length + " von " + ITEMS.length;

  const tb = $("#travel");
  if (ni < 0) { $("#travelT").textContent = "Welcome to London!"; $("#travelS").textContent = "Du hast die ganze Reise geschafft. Jede Etappe lässt sich noch einmal spielen."; tb.disabled = true; }
  else {
    const st = STAGES[ni], resume = S.cur && S.cur.id === st.id && S.cur.left.length;
    tb.disabled = false;
    $("#travelT").textContent = doneN === 0 && !resume ? "Reise starten" : resume ? "Etappe fortsetzen" : "Weiterreisen";
    $("#travelS").textContent = placeBefore(st.u) + " nach " + STOPS[st.u - 1][0] + ", Etappe " + (st.s + 1) + " von " + st.n
      + (resume ? ", noch " + S.cur.left.length + " Aufgaben" : "") + " · Unit " + st.u + ": " + UNITS[st.u - 1].t;
  }

  const nowU = ni < 0 ? 99 : STAGES[ni].u, lis = [];
  lis.push(h("li", {class: "done"}, h("div", {class: "place"}, START), h("div", {class: "unit"}, "Start der Reise")));
  for (let u = 1; u <= UNITS.length; u++) {
    const sts = STAGES.filter(st => st.u === u), cls = u < nowU ? "done" : u === nowU ? "now" : "locked";
    lis.push(h("li", {class: cls + (u === UNITS.length ? " end" : "")},
      h("div", {class: "place"}, STOPS[u - 1][0]),
      h("div", {class: "unit"}, "Unit " + u + ": " + UNITS[u - 1].t),
      h("div", {class: "pips"}, sts.map(st => {
        const i = STAGES.indexOf(st), done = !!S.done[st.id], now = i === ni;
        return h("button", {class: "pip" + (done ? " done" : now ? " now" : ""), disabled: !done && !now,
          "aria-label": "Etappe " + (st.s + 1) + (done ? ", geschafft, noch einmal spielen" : now ? ", jetzt spielen" : ", noch gesperrt"),
          onclick: () => startStage(i, done)}, st.s + 1);
      }))));
  }
  $("#route").replaceChildren(...lis);
  renderShop();
}

$("#travel").addEventListener("click", () => { const i = nextIdx(); if (i >= 0) startStage(i, false); });

/* ---------- Reiseladen ---------- */
const JACKETS = [["#e9603f", "Rot", 0], ["#2f6fd0", "Blau", 30], ["#2ea05a", "Grün", 30], ["#8e44ad", "Lila", 45], ["#f2b632", "Gelb", 45], ["#17323a", "Nachtblau", 60]];
const HATS = [["", "ohne Hut", 0], ["cap", "Kappe", 40], ["bobble", "Bommelmütze", 60], ["sun", "Sonnenhut", 60], ["bowler", "Melone", 120], ["crown", "Krone", 250]];
function renderShop() {
  const mk = (list, slot) => list.map(([id, name, price]) => {
    const key = slot + ":" + id, owned = price === 0 || S.own[key], on = S.look[slot] === id;
    return h("button", {class: "good" + (on ? " on" : ""), disabled: !owned && S.coins < price,
      "aria-label": name + (on ? ", angezogen" : owned ? ", anziehen" : ", kaufen für " + price + " Münzen"),
      onclick: () => {
        if (!owned) { S.coins -= price; S.own[key] = 1; }
        S.look[slot] = id; save(); game.setLook(S.look); renderMap();
      }},
      slot === "jacket" ? h("i", {style: "background:" + id}) : null, name, owned ? null : h("small", {}, price + " Münzen"));
  });
  $("#jackets").replaceChildren(...mk(JACKETS, "jacket"));
  $("#hats").replaceChildren(...mk(HATS, "hat"));
  const c = $("#avatar").getContext("2d");
  c.clearRect(0, 0, 120, 130);
  game.drawFigure(c, 60, 118, 1, .9, true, S.look, 1.9);
}

/* ---------- Spielstand sichern, laden, löschen ---------- */
let boxMode = "";
function openBox(mode) {
  boxMode = mode; $("#saveBox").hidden = false; $("#codeMsg").textContent = "";
  if (mode === "exp") {
    $("#codeLab").textContent = "Diesen Code kopieren und aufbewahren. Auf einem anderen Gerät lässt er sich laden.";
    $("#code").value = exportCode(); $("#code").readOnly = true; $("#codeGo").textContent = "Code kopieren";
  } else {
    $("#codeLab").textContent = "Gesicherten Code hier einfügen. Der jetzige Spielstand wird ersetzt.";
    $("#code").value = ""; $("#code").readOnly = false; $("#codeGo").textContent = "Spielstand laden"; $("#code").focus();
  }
}
$("#expBtn").addEventListener("click", () => openBox("exp"));
$("#impBtn").addEventListener("click", () => openBox("imp"));
$("#codeGo").addEventListener("click", async () => {
  if (boxMode === "exp") {
    try { await navigator.clipboard.writeText($("#code").value); $("#codeMsg").textContent = "Kopiert."; }
    catch (e) { $("#code").select(); $("#codeMsg").textContent = "Bitte den markierten Code selbst kopieren."; }
  } else if (importCode($("#code").value)) { game.setMuted(S.mute); game.setLook(S.look); renderMap(); $("#codeMsg").textContent = "Spielstand geladen."; }
  else $("#codeMsg").textContent = "Der Code ist nicht gültig. Bitte vollständig einfügen.";
});
let resetArmed = 0;
$("#resetBtn").addEventListener("click", e => {
  if (Date.now() - resetArmed > 4000) { resetArmed = Date.now(); e.target.textContent = "Wirklich alles löschen? Noch einmal tippen."; setTimeout(() => { e.target.textContent = "Neu beginnen"; }, 4000); return; }
  resetArmed = 0; reset(); game.setLook(S.look); e.target.textContent = "Neu beginnen"; $("#saveBox").hidden = true; renderMap();
});

/* ---------- Etappe ---------- */
function pickReview(idx) {
  const cur = new Set(STAGES[idx].items.map(i => i.id)), seen = new Set(), cand = [];
  for (let i = 0; i < idx; i++) for (const it of STAGES[i].items) if (!cur.has(it.id) && !seen.has(it.id)) { seen.add(it.id); cand.push(it); }
  const t = today();
  const score = it => { const a = S.items[it.id] || [0, 0, 0]; return (a[1] - a[0]) + Math.min(30, t - a[2]) * .1 + Math.random() * 1.5; };
  return cand.map(it => [score(it), it]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
}

// Schranken planen: drei Wörter pro Wort-Schranke, zwei Aufgaben pro Grammatik-Schranke, gut gemischt.
function planGates(items) {
  const v = shuffle(items.filter(i => i.kind === "v")), g = shuffle(items.filter(i => i.kind === "g"));
  const vg = [], gg = [];
  for (let i = 0; i < v.length; i += 3) vg.push({kind: "v", items: v.slice(i, i + 3)});
  for (let i = 0; i < g.length; i += 2) gg.push({kind: "g", items: g.slice(i, i + 2)});
  const plan = [], every = gg.length ? Math.max(1, Math.round(vg.length / gg.length)) : 0;
  vg.forEach((x, i) => { plan.push(x); if (every && (i + 1) % every === 0 && gg.length) plan.push(gg.shift()); });
  return plan.concat(gg);
}

function startStage(idx, replay) {
  const st = STAGES[idx];
  let items;
  if (!replay && S.cur && S.cur.id === st.id && S.cur.left.length) items = S.cur.left.map(id => BYID[id]).filter(Boolean);
  else {
    items = st.items.concat(replay ? [] : pickReview(idx));
    if (!replay) { S.cur = {id: st.id, left: items.map(i => i.id)}; save(); }
  }
  const own = new Set(st.items.map(i => i.id));
  run = {idx, st, replay, plan: planGates(items), retry: [], review: new Set(items.filter(i => !own.has(i.id)).map(i => i.id)),
         total: items.length, open: items.length, mistakes: 0};
  $("#map").hidden = true; $("#play").hidden = false; $("#panel").hidden = true; $("#quiz").hidden = true;
  const last = st.s === st.n - 1;
  game.start({gates: run.plan.map(p => p.kind), diff: Math.min(1, (st.u - 1) / 14 * .8 + st.s / st.n * .2), theme: STOPS[st.u - 1][1],
    dest: last ? STOPS[st.u - 1][0] : "Rast " + (st.s + 1), coins: S.coins});
  hudProg();
  toast(placeBefore(st.u) + " nach " + STOPS[st.u - 1][0] + ", Etappe " + (st.s + 1));
}

function hudProg() { $("#prog").textContent = run.open ? "Noch " + run.open + (run.open === 1 ? " Aufgabe" : " Aufgaben") : "Alles gelöst"; }
let toastT = 0;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3000); }

function record(it, ok) {
  const a = S.items[it.id] || [0, 0, 0];
  a[ok ? 0 : 1]++; a[2] = today(); S.items[it.id] = a;
  if (ok && !run.replay && S.cur) S.cur.left = S.cur.left.filter(id => id !== it.id);
  S.coins = game.coins(); save();
}
const hint = () => {
  if (game.coins() < 2) { toast("Für einen Tipp brauchst du 2 Münzen."); return false; }
  game.addCoins(-2); return true;
};

// Schranke: fragt ihre Aufgaben der Reihe nach ab. Falsche wandern zur letzten Kontrolle.
// Die letzte Kontrolle fragt, bis alles einmal richtig war.
async function onGate(g) {
  const quiz = $("#quiz");
  if (!g.final) {
    const spec = run.plan[g.idx]; if (!spec) return;
    quiz.hidden = false;
    for (let i = 0; i < spec.items.length; i++) {
      const it = spec.items[i]; run.curItem = it;
      const r = await ask(quiz, it, {title: (spec.kind === "g" ? "Grammatik" : "Wörter") + ", Aufgabe " + (i + 1) + " von " + spec.items.length,
        review: run.review.has(it.id), onHint: hint, auto: true});
      if (r.ok) { game.addCoins(4); run.open--; record(it, true); }
      else { game.sfx.no(); run.mistakes++; run.retry.push(it); record(it, false); }
      hudProg();
    }
  } else {
    if (!run.retry.length) { toast("Alles richtig beantwortet. Freie Fahrt!"); return; }
    quiz.hidden = false;
    while (run.retry.length) {
      const it = run.retry.shift(); run.curItem = it;
      const r = await ask(quiz, it, {title: "Letzte Kontrolle, noch " + (run.retry.length + 1) + " offen", review: run.review.has(it.id), onHint: hint, auto: true});
      if (r.ok) { game.addCoins(2); run.open--; record(it, true); }
      else { game.sfx.no(); run.mistakes++; run.retry.push(it); record(it, false); }
      hudProg();
    }
  }
  quiz.hidden = true; quiz.replaceChildren();
}

// Drei Strafpunkte: eine Extra-Aufgabe aus der Grammatik bis zur aktuellen Unit.
async function onPenalty() {
  const u = run.st.u, pool = ITEMS.filter(i => i.kind === "g" && i.u <= u);
  const score = it => { const a = S.items[it.id] || [0, 0, 0]; return (a[1] - a[0]) + (it.u === u ? 1 : 0) + Math.random() * 3; };
  const it = pool.map(i => [score(i), i]).sort((a, b) => b[0] - a[0])[0][1];
  run.curItem = it;
  const quiz = $("#quiz"); quiz.hidden = false;
  const inStage = !run.replay && S.cur && S.cur.left.includes(it.id);
  const r = await ask(quiz, it, {title: "Drei Strafpunkte: Extra-Aufgabe", again: false});
  if (r.ok) {
    game.addCoins(2);
    if (inStage) {   // zählt dann auch für die Etappe
      run.open--; run.retry = run.retry.filter(x => x !== it);
      run.plan.forEach(p => { p.items = p.items.filter(x => x !== it); });
    }
    record(it, true);
  } else { game.sfx.no(); record(it, false); }
  hudProg();
  quiz.hidden = true; quiz.replaceChildren();
}

function onFinish() {
  const r = run, st = r.st, last = st.s === st.n - 1, veryLast = r.idx === STAGES.length - 1;
  if (!r.replay) { S.done[st.id] = true; S.cur = null; game.addCoins(10); }
  S.coins = game.coins(); save();
  const ni = nextIdx();
  const head = veryLast ? "Welcome to London!" : last ? "Angekommen in " + STOPS[st.u - 1][0] : "Etappe geschafft";
  const kids = [h("h2", {}, head),
    h("div", {class: "big"}, h("span", {}, r.total + " Aufgaben gelöst"), h("span", {}, r.mistakes + " Fehler"), h("span", {}, S.coins + " Münzen")),
    h("p", {}, veryLast ? "Du bist von Innsbruck bis London gereist und hast alle 15 Units geschafft."
      : last ? "Unit " + st.u + " ist abgeschlossen. Weiter geht es nach " + STOPS[st.u][0] + "."
      : r.replay ? "Diese Etappe hattest du schon geschafft. Übung zählt trotzdem." : "Alle Aufgaben dieser Etappe waren mindestens einmal richtig. Die nächste Etappe ist frei.")];
  const row = h("div", {class: "row"});
  if (ni >= 0) row.append(h("button", {class: "btn", onclick: () => startStage(ni, false)}, "Weiterreisen"));
  row.append(h("button", {class: "btn ghost", onclick: toMap}, "Zur Karte und zum Laden"));
  kids.push(row);
  showPanel(kids);
}

function showPanel(kids) { const p = $("#panel"); p.replaceChildren(h("div", {class: "pcard"}, kids)); p.hidden = false; const b = p.querySelector("button"); if (b) b.focus(); }
function toMap() { game.stop(); run = null; $("#play").hidden = true; $("#map").hidden = false; renderMap(); scrollTo(0, 0); }

function pauseMenu() {
  if (!$("#quiz").hidden || !$("#panel").hidden) return;
  game.setPaused(true);
  const resume = () => { $("#panel").hidden = true; game.setPaused(false); };
  const mute = h("button", {class: "btn ghost", onclick: () => { S.mute = !S.mute; game.setMuted(S.mute); save(); mute.textContent = S.mute ? "Ton einschalten" : "Ton ausschalten"; }}, S.mute ? "Ton einschalten" : "Ton ausschalten");
  showPanel([h("h2", {}, "Pause"),
    h("p", {}, "Dein Stand ist gespeichert. Gelöste Aufgaben dieser Etappe bleiben gelöst."),
    h("div", {class: "row"}, h("button", {class: "btn", onclick: resume}, "Weiterspielen"), mute, h("button", {class: "btn ghost", onclick: () => { S.coins = game.coins(); save(); toMap(); }}, "Zur Karte"))]);
}
$("#pauseBtn").addEventListener("click", pauseMenu);
addEventListener("keydown", e => { if (e.code === "Escape" && run) pauseMenu(); });

/* ---------- Engine anbinden ---------- */
game.init($("#cv"), {
  onHud: G => {
    $("#pen").replaceChildren("Strafpunkte ", h("b", {}, "●".repeat(Math.min(3, G.pen)) + "○".repeat(Math.max(0, 3 - G.pen))));
    $("#coins").textContent = G.coins + " Münzen";
  },
  onGate, onPenalty, onFinish, onToast: toast
});
document.querySelectorAll(".touch button").forEach(b => {
  const k = b.dataset.k, on = e => { e.preventDefault(); game.press(k, true); }, off = e => { e.preventDefault(); game.press(k, false); };
  b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("pointerleave", off);
  b.addEventListener("contextmenu", e => e.preventDefault());
});

// Am Handy verdeckt die Tastatur den unteren Teil: Aufgaben-Fenster auf den sichtbaren Bereich legen.
if (window.visualViewport) {
  const fit = () => { for (const id of ["#quiz", "#panel"]) { const e = $(id); e.style.height = visualViewport.height + "px"; e.style.top = visualViewport.offsetTop + "px"; } };
  visualViewport.addEventListener("resize", fit); visualViewport.addEventListener("scroll", fit); fit();
}

renderMap();
if (new URLSearchParams(location.search).has("debug")) window.__game = {game, S, get run() { return run; }};
