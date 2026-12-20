// Zusammenbau: Reisekarte, Etappenablauf, Schranken, Spielstand.
import {UNITS, START, STOPS, ITEMS, BYID, STAGES} from "./content.js";
import {S, load, save, reset, exportCode, importCode, today} from "./save.js";
import * as game from "./game.js";
import {ask, h} from "./quiz.js";

const $ = s => document.querySelector(s);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const placeBefore = u => u === 1 ? START : STOPS[u - 2][0];

load();
game.setMuted(S.mute);

let run = null;   // laufende Etappe: {idx, st, replay, queue, review:Set, total, gateNo, mistakes}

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
}

$("#travel").addEventListener("click", () => { const i = nextIdx(); if (i >= 0) startStage(i, false); });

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
  } else if (importCode($("#code").value)) { game.setMuted(S.mute); renderMap(); $("#codeMsg").textContent = "Spielstand geladen."; }
  else $("#codeMsg").textContent = "Der Code ist nicht gültig. Bitte vollständig einfügen.";
});
let resetArmed = 0;
$("#resetBtn").addEventListener("click", e => {
  if (Date.now() - resetArmed > 4000) { resetArmed = Date.now(); e.target.textContent = "Wirklich alles löschen? Noch einmal tippen."; setTimeout(() => { e.target.textContent = "Neu beginnen"; }, 4000); return; }
  resetArmed = 0; reset(); e.target.textContent = "Neu beginnen"; $("#saveBox").hidden = true; renderMap();
});

/* ---------- Etappe ---------- */
function pickReview(idx) {
  const cur = new Set(STAGES[idx].items.map(i => i.id)), seen = new Set(), cand = [];
  for (let i = 0; i < idx; i++) for (const it of STAGES[i].items) if (!cur.has(it.id) && !seen.has(it.id)) { seen.add(it.id); cand.push(it); }
  const t = today();
  const score = it => { const a = S.items[it.id] || [0, 0, 0]; return (a[1] - a[0]) + Math.min(30, t - a[2]) * .1 + Math.random() * 1.5; };
  return cand.map(it => [score(it), it]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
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
  run = {idx, st, replay, queue: shuffle(items.slice()), review: new Set(items.filter(i => !own.has(i.id)).map(i => i.id)),
         total: items.length, gateNo: 0, mistakes: 0};
  $("#map").hidden = true; $("#play").hidden = false; $("#panel").hidden = true; $("#quiz").hidden = true;
  const last = st.s === st.n - 1;
  game.start({gates: run.queue.length, diff: Math.min(1, (st.u - 1) / 14 * .8 + st.s / st.n * .2), theme: STOPS[st.u - 1][1],
    dest: last ? STOPS[st.u - 1][0] : "Rast " + (st.s + 1), coins: S.coins});
  hudProg();
  toast(placeBefore(st.u) + " nach " + STOPS[st.u - 1][0] + ", Etappe " + (st.s + 1));
}

function hudProg() { $("#prog").textContent = run.queue.length ? "Noch " + run.queue.length + (run.queue.length === 1 ? " Aufgabe" : " Aufgaben") : "Alles gelöst"; }
let toastT = 0;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); }

function record(it, ok) {
  const a = S.items[it.id] || [0, 0, 0];
  a[ok ? 0 : 1]++; a[2] = today(); S.items[it.id] = a;
  if (ok && !run.replay && S.cur) S.cur.left = S.cur.left.filter(id => id !== it.id);
  S.coins = game.coins(); save();
}

// Eine Schranke: fragt, bis eine Antwort stimmt. Die letzte Kontrolle fragt, bis nichts mehr offen ist.
async function onGate(g) {
  if (!run.queue.length) { toast(g.final ? "Alles richtig beantwortet. Freie Fahrt!" : "Freie Fahrt!"); return; }
  if (!g.final) run.gateNo++;
  const quiz = $("#quiz"); quiz.hidden = false;
  while (run.queue.length) {
    const it = run.queue.shift();
    run.curItem = it;
    const title = g.final ? "Letzte Kontrolle, noch " + (run.queue.length + 1) + " offen" : "Schranke " + run.gateNo;
    const r = await ask(quiz, it, {title, review: run.review.has(it.id), onHint: () => {
      if (game.coins() < 2) { toast("Für einen Tipp brauchst du 2 Münzen."); return false; }
      game.addCoins(-2); return true;
    }});
    if (r.ok) { game.addCoins(3); record(it, true); hudProg(); if (!g.final) break; }
    else { game.sfx.no(); run.mistakes++; run.queue.push(it); if (!g.final) game.loseHeart(); record(it, false); hudProg(); }
  }
  quiz.hidden = true; quiz.replaceChildren();
}

function onFinish() {
  const r = run, st = r.st, last = st.s === st.n - 1, veryLast = r.idx === STAGES.length - 1;
  if (!r.replay) { S.done[st.id] = true; S.cur = null; game.addCoins(10); }
  S.coins = game.coins(); save();
  const ni = nextIdx();
  const head = veryLast ? "Welcome to London!" : last ? "Angekommen in " + STOPS[st.u - 1][0] : "Etappe geschafft";
  const kids = [h("h2", {}, head),
    h("div", {class: "big"}, h("span", {}, r.total + " Aufgaben gelöst"), h("span", {}, r.mistakes + (r.mistakes === 1 ? " Fehler" : " Fehler")), h("span", {}, S.coins + " Münzen")),
    h("p", {}, veryLast ? "Du bist von Innsbruck bis London gereist und hast alle 15 Units geschafft."
      : last ? "Unit " + st.u + " ist abgeschlossen. Weiter geht es nach " + STOPS[st.u][0] + "."
      : r.replay ? "Diese Etappe hattest du schon geschafft. Übung zählt trotzdem." : "Alle Aufgaben dieser Etappe waren mindestens einmal richtig. Die nächste Etappe ist frei.")];
  const row = h("div", {class: "row"});
  if (ni >= 0) row.append(h("button", {class: "btn", onclick: () => startStage(ni, false)}, "Weiterreisen"));
  row.append(h("button", {class: "btn ghost", onclick: toMap}, "Zur Karte"));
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
  onHud: G => { $("#hearts").textContent = "♥".repeat(G.hearts) + "♡".repeat(3 - G.hearts); $("#coins").textContent = G.coins + " Münzen"; },
  onGate, onFinish, onToast: toast
});
document.querySelectorAll(".touch button").forEach(b => {
  const k = b.dataset.k, on = e => { e.preventDefault(); game.press(k, true); }, off = e => { e.preventDefault(); game.press(k, false); };
  b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off); b.addEventListener("pointerleave", off);
  b.addEventListener("contextmenu", e => e.preventDefault());
});

renderMap();
if (new URLSearchParams(location.search).has("debug")) window.__game = {game, S, get run() { return run; }};
