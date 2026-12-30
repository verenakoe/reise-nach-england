// Zusammenbau: Reisekarte, Reiseladen, Etappenablauf, Schranken, Spielstand.
import {UNITS, START, STOPS, ITEMS, BYID, STAGES} from "./content.js?v=1798628729";
import {S, load, save, reset, exportCode, importCode, today} from "./save.js?v=1798628729";
import * as game from "./game.js?v=1798628729";
import {pull, mount} from "./cloud.js?v=1798628729";
import {ask, h} from "./quiz.js?v=1798628729";
import {drawFigure, drawPet, petFlies, DEFAULT_LOOK, CREATOR, SHOP, describe} from "./figure.js?v=1798628729";

const $ = s => document.querySelector(s);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const placeBefore = u => u === 1 ? START : STOPS[u - 2][0];

const fixLook = () => { S.look = Object.assign({}, DEFAULT_LOOK, S.look); game.setLook(S.look); syncContent(); };
// Inhalt der Units 1 bis 15 wurde an das Buch angepasst: Etappen mit neuen, noch nie richtig beantworteten Aufgaben gelten wieder als offen.
function syncContent() {
  if (S.cv === 5) return;
  for (const st of STAGES) if (st.u <= 15 && S.done[st.id] && st.items.some(i => !(S.items[i.id] || [0])[0])) delete S.done[st.id];
  if (S.cur && +S.cur.id.split(".")[0] <= 15) S.cur = null;
  S.cv = 5; save();
}
await pull();   // Stand aus dem Konto holen, falls angemeldet
load();
game.setMuted(S.mute);
fixLook();

// laufende Etappe: {idx, st, replay, plan: [{kind, items}], retry: [], review:Set, total, open, mistakes}
let run = null;

/* ---------- Reisekarte ---------- */
// Quereinstieg: Bei jeder Unit kann man einsteigen. Innerhalb einer Unit geht es der Reihe nach.
const openAt = i => !S.done[STAGES[i].id] && (STAGES[i].s === 0 || !!S.done[STAGES[i - 1].id]);
// Nächste Etappe: die angefangene, sonst die nächste offene ab der zuletzt gespielten, sonst die erste offene.
function nextIdx() {
  const at = id => STAGES.findIndex(st => st.id === id);
  if (S.cur && S.cur.left.length && at(S.cur.id) >= 0 && !S.done[S.cur.id]) return at(S.cur.id);
  const from = S.last ? Math.max(0, at(S.last)) : 0;
  const i = STAGES.findIndex((st, k) => k >= from && !S.done[st.id]);
  return i >= 0 ? i : STAGES.findIndex(st => !S.done[st.id]);
}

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
  const allDone = u => STAGES.every(st => st.u !== u || S.done[st.id]);
  lis.push(h("li", {class: "done"}, h("div", {class: "place"}, START), h("div", {class: "unit"}, "Start der Reise")));
  for (let u = 1; u <= UNITS.length; u++) {
    const sts = STAGES.filter(st => st.u === u), cls = allDone(u) ? "done" : u === nowU ? "now" : "open";
    lis.push(h("li", {class: cls + (u === UNITS.length ? " end" : "")},
      h("div", {class: "place"}, STOPS[u - 1][0]),
      h("div", {class: "unit"}, "Unit " + u + ": " + UNITS[u - 1].t),
      h("div", {class: "pips"}, sts.map(st => {
        const i = STAGES.indexOf(st), done = !!S.done[st.id], now = openAt(i);
        return h("button", {class: "pip" + (done ? " done" : i === ni ? " now" : now ? " open" : ""), disabled: !done && !now,
          "aria-label": "Etappe " + (st.s + 1) + (done ? ", geschafft, noch einmal spielen" : now ? ", jetzt spielen" : ", erst nach der Etappe davor"),
          onclick: () => startStage(i, done)}, st.s + 1);
      }))));
  }
  $("#route").replaceChildren(...lis);
  renderShop();
}

$("#travel").addEventListener("click", () => { const i = nextIdx(); if (i >= 0) startStage(i, false); });

/* ---------- Reiseladen: erst anprobieren, dann kaufen ---------- */
let tryOn = null;   // {slot, id, en, de, price}
let walkT = 0;
const owns = (slot, id, price) => price === 0 || !!S.own[slot + ":" + id];
const chip = (o, cls, onclick, swatch, tag) => h("button", {class: "good" + cls, onclick, "aria-label": o[1] + " (" + o[2] + ")"},
  swatch ? h("i", {style: "background:" + (o[0].includes(":") ? o[0].split(":")[1] : o[0])}) : null,
  h("span", {lang: "en"}, o[1], h("small", {lang: "de"}, o[2])), tag ? h("em", {}, tag) : null);

function shownLook() { return tryOn ? Object.assign({}, S.look, {[tryOn.slot]: tryOn.id}) : S.look; }
function paintAvatar() {
  const cv = $("#avatar"); if (!cv || $("#map").hidden) return;
  const c = cv.getContext("2d"); c.clearRect(0, 0, 320, 360);
  const lk = shownLook();
  drawFigure(c, lk.pet ? 125 : 150, 325, 1, walkT, true, lk, 4.6);
  if (lk.pet) drawPet(c, 262, petFlies(lk.pet) ? 150 + Math.sin(walkT * .6) * 8 : 325, -1, walkT * .6, lk.pet, 3.2);
}
setInterval(() => { walkT += .22; paintAvatar(); if (!$("#creator").hidden) paintCreator(); }, 50);

function renderShop() {
  $("#goods").replaceChildren(...SHOP.map(g => h("div", {class: "grp"},
    h("h3", {}, h("span", {lang: "en"}, g.en), " ", h("small", {}, g.de)),
    h("div", {class: "goods"}, g.items.map(o => {
      const own = owns(g.slot, o[0], o[3]), on = S.look[g.slot] === o[0], tr = tryOn && tryOn.slot === g.slot && tryOn.id === o[0];
      return chip(o, (on ? " on" : "") + (tr ? " try" : ""), () => {
        if (own) { S.look[g.slot] = o[0]; tryOn = null; save(); game.setLook(S.look); }
        else tryOn = {slot: g.slot, id: o[0], en: o[1], de: o[2], price: o[3]};
        renderShop();
      }, g.swatch, on ? "an" : own ? "" : o[3] + " Münzen");
    })))));
  const buy = $("#buyBtn"), back = $("#tryBack"), info = $("#tryInfo");
  buy.hidden = back.hidden = !tryOn;
  if (tryOn) {
    const miss = tryOn.price - S.coins;
    info.textContent = "Anprobe: " + tryOn.en + " (" + tryOn.de + ")";
    buy.disabled = miss > 0;
    buy.textContent = miss > 0 ? "Dir fehlen " + miss + " Münzen" : "Kaufen für " + tryOn.price + " Münzen";
  } else info.textContent = "";
  $("#mCoins").textContent = S.coins;
  paintAvatar();
}
$("#buyBtn").addEventListener("click", () => {
  if (!tryOn || S.coins < tryOn.price) return;
  S.coins -= tryOn.price; S.own[tryOn.slot + ":" + tryOn.id] = 1; S.look[tryOn.slot] = tryOn.id; tryOn = null;
  save(); game.setLook(S.look); renderShop();
});
$("#tryBack").addEventListener("click", () => { tryOn = null; renderShop(); });

/* ---------- Figur auswählen, mit englischen Begriffen ---------- */
let draft = null;
function paintCreator() {
  const c = $("#cAvatar").getContext("2d"); c.clearRect(0, 0, 280, 320);
  drawFigure(c, 130, 290, 1, walkT, true, draft || S.look, 4.1);
}
function renderCreator() {
  $("#cGroups").replaceChildren(...CREATOR.map(g => h("div", {class: "grp"},
    h("h3", {lang: "en"}, g.en),
    h("div", {class: "goods"}, g.opts.map(o => chip(o, draft[g.slot] === o[0] ? " on" : "", () => { draft[g.slot] = o[0]; renderCreator(); }, g.swatch))))));
  $("#cText").textContent = describe(draft);
  paintCreator();
}
function openCreator() { draft = Object.assign({}, S.look); $("#creator").hidden = false; renderCreator(); $("#creator").scrollTop = 0; }
function closeCreator(keep) {
  if (keep) Object.assign(S.look, draft);
  S.made = true; draft = null; save(); game.setLook(S.look); $("#creator").hidden = true; renderMap();
}
$("#cDone").addEventListener("click", () => closeCreator(true));
$("#cSkip").addEventListener("click", () => closeCreator(false));
$("#editFig").addEventListener("click", openCreator);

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
  } else if (importCode($("#code").value)) { game.setMuted(S.mute); fixLook(); tryOn = null; renderMap(); $("#codeMsg").textContent = "Spielstand geladen."; }
  else $("#codeMsg").textContent = "Der Code ist nicht gültig. Bitte vollständig einfügen.";
});
let resetArmed = 0;
$("#resetBtn").addEventListener("click", e => {
  if (Date.now() - resetArmed > 4000) { resetArmed = Date.now(); e.target.textContent = "Wirklich alles löschen? Noch einmal tippen."; setTimeout(() => { e.target.textContent = "Neu beginnen"; }, 4000); return; }
  resetArmed = 0; reset(); fixLook(); tryOn = null; e.target.textContent = "Neu beginnen"; $("#saveBox").hidden = true; renderMap();
});

/* ---------- Etappe ---------- */
function pickReview(idx) {
  const cur = new Set(STAGES[idx].items.map(i => i.id)), seen = new Set(), cand = [];
  for (let i = 0; i < idx; i++) for (const it of STAGES[i].items) if (!cur.has(it.id) && !seen.has(it.id)) { seen.add(it.id); cand.push(it); }
  const t = today();
  // Noch nie Gelöstes und ganze Sätze kommen zuerst dran.
  const score = it => { const a = S.items[it.id] || [0, 0, 0]; return (a[1] - a[0]) + (a[0] ? Math.min(30, t - a[2]) * .1 : 4) + (it.type === "t" ? 1.5 : 0) + Math.random() * 1.5; };
  return cand.map(it => [score(it), it]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(x => x[1]);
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
  let items = !replay && S.cur && S.cur.id === st.id ? S.cur.left.map(id => BYID[id]).filter(Boolean) : [];
  if (!items.length) {
    // Was in dieser Etappe schon einmal richtig war, muss nicht noch einmal sein (wichtig nach Änderungen am Inhalt).
    const todo = st.items.filter(i => !(S.items[i.id] || [0])[0]);
    items = (replay || !todo.length ? st.items : todo).concat(replay ? [] : pickReview(idx));
    if (!replay) { S.cur = {id: st.id, left: items.map(i => i.id)}; }
  }
  if (!replay) { S.last = st.id; save(); }
  const own = new Set(st.items.map(i => i.id));
  run = {idx, st, replay, plan: planGates(items), retry: [], review: new Set(items.filter(i => !own.has(i.id)).map(i => i.id)),
         total: items.length, open: items.length, mistakes: 0};
  $("#map").hidden = true; $("#play").hidden = false; $("#panel").hidden = true; $("#quiz").hidden = true;
  const last = st.s === st.n - 1;
  game.start({gates: run.plan.map(p => p.kind), diff: Math.min(1, .25 + .75 * ((st.u - 1) / 14 * .8 + st.s / st.n * .2)), theme: STOPS[st.u - 1][1], variant: st.s,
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
  if (game.coins() < 5) { toast("Für einen Tipp brauchst du 5 Münzen."); return false; }
  game.addCoins(-5); return true;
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
      if (r.ok) { game.addCoins(run.replay ? 1 : 2); run.open--; record(it, true); }
      else { game.sfx.no(); run.mistakes++; run.retry.push(it); record(it, false); }
      hudProg();
    }
  } else {
    if (!run.retry.length) { toast("Alles richtig beantwortet. Freie Fahrt!"); return; }
    quiz.hidden = false;
    while (run.retry.length) {
      const it = run.retry.shift(); run.curItem = it;
      const r = await ask(quiz, it, {title: "Letzte Kontrolle, noch " + (run.retry.length + 1) + " offen", review: run.review.has(it.id), onHint: hint, auto: true});
      if (r.ok) { game.addCoins(1); run.open--; record(it, true); }
      else { game.sfx.no(); run.mistakes++; run.retry.push(it); record(it, false); }
      hudProg();
    }
  }
  quiz.hidden = true; quiz.replaceChildren();
}

// Drei Strafpunkte: eine Extra-Aufgabe aus der Grammatik bis zur aktuellen Unit.
async function onPenalty() {
  const u = run.st.u, pool = ITEMS.filter(i => i.kind === "g" && i.u <= u);
  const score = it => { const a = S.items[it.id] || [0, 0, 0]; return (a[1] - a[0]) + (it.u === u ? 1 : 0) + (it.type === "t" || it.type === "f" ? 1.5 : 0) + Math.random() * 3; };
  const it = pool.map(i => [score(i), i]).sort((a, b) => b[0] - a[0])[0][1];
  run.curItem = it;
  const quiz = $("#quiz"); quiz.hidden = false;
  const inStage = !run.replay && S.cur && S.cur.left.includes(it.id);
  const r = await ask(quiz, it, {title: "Drei Strafpunkte: Extra-Aufgabe", again: false});
  if (r.ok) {
    game.addCoins(1);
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
mount($("#account"));
if (!S.made) openCreator();
if (new URLSearchParams(location.search).has("debug")) window.__game = {game, S, get run() { return run; }};
