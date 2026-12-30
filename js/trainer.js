// Vokabeltrainer: Units frei wählen, Wörter üben. Eigener Speicher, der Spielstand der Reise bleibt unberührt.
import { UNITS, ITEMS } from "./content.js?v=1798628729";
import { h, judge, speak } from "./quiz.js?v=1798628729";
import { pull, touch, mount } from "./cloud.js?v=1798628729";

const KEY = "reise-nach-england-trainer-v1";
const SURE = 2;   // so oft hintereinander richtig getippt, dann gilt ein Wort als sicher
const canSpeak = "speechSynthesis" in window;

const MODES = [
  ["type", "Deutsch → Englisch", "Wort tippen"],
  ["pick", "Englisch → Deutsch", "Bedeutung auswählen"],
  ...(canSpeak ? [["hear", "Hören", "Wort anhören und schreiben"]] : [])
];
const WHICH = [["all", "Alle Wörter", ""], ["open", "Nur unsichere", "noch nicht sicher gekonnt"], ["miss", "Nur Fehlerwörter", "beim letzten Mal falsch"]];
const LENS = [["10", "10 Wörter", ""], ["20", "20 Wörter", ""], ["all", "Alle", ""]];

await pull();   // Stand aus dem Konto holen, falls angemeldet
let T = {units: [1], mode: "type", which: "all", len: "10", w: {}};   // w: Wort-ID -> [richtig in Folge, zuletzt falsch 0/1]
try { const raw = localStorage.getItem(KEY); if (raw) T = Object.assign(T, JSON.parse(raw)); } catch (e) {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(T)); } catch (e) {} touch(); };

const WORDS = ITEMS.filter(i => i.kind === "v");
const ofUnit = u => WORDS.filter(i => i.u === u);
const streak = it => (T.w[it.id] || [0, 0])[0];
const missed = it => (T.w[it.id] || [0, 0])[1] === 1;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const $ = id => document.getElementById(id);

function pool() {
  const seen = new Set(), out = [];
  for (const it of WORDS) {
    if (!T.units.includes(it.u) || seen.has(it.en[0])) continue;   // manche Wörter stehen in zwei Units
    if (T.which === "open" && streak(it) >= SURE) continue;
    if (T.which === "miss" && !missed(it)) continue;
    seen.add(it.en[0]); out.push(it);
  }
  return out;
}

function seg(el, list, key) {
  el.replaceChildren(...list.map(([val, label, sub]) => h("button", {
    type: "button", role: "radio", "aria-checked": String(T[key] === val),
    onclick: () => { T[key] = val; store(); drawSetup(); }
  }, label, sub ? h("small", {}, sub) : null)));
}

function drawSetup() {
  $("units").replaceChildren(...UNITS.map((un, i) => {
    const u = i + 1, list = ofUnit(u), sure = list.filter(it => streak(it) >= SURE).length;
    const box = h("input", {type: "checkbox", checked: T.units.includes(u) ? "" : null, onchange: e => {
      T.units = e.target.checked ? [...T.units, u].sort((a, b) => a - b) : T.units.filter(x => x !== u);
      store(); drawSetup();
    }});
    return h("label", {class: "unit"}, box, h("span", {}, h("b", {}, "Unit " + u), un.t, h("small", {}, sure + " von " + list.length + " sicher")));
  }));
  seg($("mode"), MODES, "mode"); seg($("which"), WHICH, "which"); seg($("len"), LENS, "len");
  const n = pool().length, take = T.len === "all" ? n : Math.min(n, +T.len);
  $("go").disabled = n === 0;
  $("goS").textContent = !T.units.length ? "Wähl zuerst mindestens eine Unit." :
    n === 0 ? (T.which === "all" ? "Keine Wörter gefunden." : "In dieser Auswahl ist nichts mehr offen. Wähl „Alle Wörter“.") :
    take + (take === 1 ? " Wort" : " Wörter") + " aus " + T.units.length + (T.units.length === 1 ? " Unit" : " Units") + (take < n ? " (von " + n + ")" : "");
}

$("selAll").onclick = () => { T.units = UNITS.map((_, i) => i + 1); store(); drawSetup(); };
$("selNone").onclick = () => { T.units = []; store(); drawSetup(); };
$("go").onclick = () => start(pool());

function start(list) {
  // Unsichere Wörter zuerst, damit eine kurze Runde nicht nur Bekanntes zeigt.
  const sorted = shuffle(list.slice()).sort((a, b) => streak(a) - streak(b));
  const queue = shuffle(T.len === "all" ? sorted : sorted.slice(0, +T.len));
  const R = {queue, total: queue.length, done: 0, first: 0, wrong: new Map(), mode: T.mode};
  $("setup").hidden = true; $("round").hidden = false; document.body.classList.add("inround"); scrollTo(0, 0);
  next(R);
}

// repeat: das Wort war in dieser Runde schon falsch. Dann zählt die richtige Antwort nicht, es bleibt ein Fehlerwort.
function record(it, ok, counts, repeat) {
  const s = T.w[it.id] || [0, 0];
  if (!ok) { s[0] = 0; s[1] = 1; } else if (!repeat) { if (counts) s[0]++; s[1] = 0; }
  T.w[it.id] = s; store();
}

function next(R) {
  if (!R.queue.length) return finish(R);
  const it = R.queue.shift(), root = $("round");
  const again = R.wrong.has(it.id);
  let answered = false;
  const fb = h("div", {class: "fbwrap"});
  const head = h("div", {class: "rtop"}, h("span", {}, R.done + " von " + R.total + " geschafft" + (again ? " · noch einmal" : "")),
    h("button", {type: "button", onclick: () => finish(R, true)}, "Runde beenden"));
  const bar = h("div", {class: "bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(R.total), "aria-valuenow": String(R.done)},
    h("i", {style: "width:" + (100 * R.done / R.total) + "%"}));

  const settle = (ok, note) => {
    if (answered) return; answered = true;
    // Auswählen zählt nicht für "sicher": nur getippte Wörter sind wirklich gekonnt.
    record(it, ok, R.mode !== "pick", again);
    if (ok) { R.done++; if (!again) R.first++; }
    else { R.wrong.set(it.id, it); R.queue.splice(Math.min(R.queue.length, 3), 0, it); }
    const el = h("div", {class: "fb " + (ok ? "ok" : "no"), role: "status"},
      h("b", {class: "fbh"}, ok ? "Richtig." : (note || "Falsch.")),
      h("span", {}, ok ? "" : "Richtig ist: ", h("span", {class: "sol"}, it.en[0]), " = " + it.de),
      ok ? null : h("span", {class: "rule"}, "Das Wort kommt in dieser Runde noch einmal."));
    if (ok && R.mode !== "hear") { fb.replaceChildren(el); setTimeout(() => next(R), 700); return; }
    const go = h("button", {class: "btn", onclick: () => next(R)}, "Weiter");
    fb.replaceChildren(el, h("div", {class: "row"}, go, canSpeak ? h("button", {class: "btn ghost", onclick: () => speak(it.en[0])}, "Anhören") : null));
    go.focus(); go.scrollIntoView({block: "nearest"});
  };

  const kids = [h("div", {class: "qhead"}, h("b", {}, "Unit " + it.u), h("span", {}, UNITS[it.u - 1].t))];
  if (R.mode === "pick") {
    const others = shuffle(WORDS.filter(o => o.u === it.u && o.de !== it.de)).slice(0, 3);
    const opts = shuffle([it, ...others]);
    const btns = opts.map(o => h("button", {type: "button", onclick: e => {
      if (answered) return;
      btns.forEach((b, i) => { if (opts[i] === it) b.classList.add("right"); b.disabled = true; });
      if (o !== it) e.currentTarget.classList.add("wrong");
      settle(o === it, "");
    }}, o.de));
    kids.push(h("div", {class: "qask"}, "Was heißt das auf Deutsch?"), h("div", {class: "q"}, it.en[0]), h("div", {class: "opts"}, btns));
  } else {
    const hear = R.mode === "hear";
    const inp = h("input", {type: "text", id: "ans", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false",
      placeholder: "auf Englisch", "aria-label": "Deine Antwort"});
    const hintEl = h("div", {class: "hint"});
    const hintBtn = hear ? null : h("button", {class: "btn ghost", type: "button", onclick: () => {
      const w = it.en[0];
      hintEl.textContent = "Tipp: " + w[0] + w.slice(1).replace(/[A-Za-z]/g, " _") + "  (" + w.replace(/[^A-Za-z]/g, "").length + " Buchstaben)";
      hintBtn.disabled = true; inp.focus();
    }}, "Tipp");
    const form = h("form", {class: "row", onsubmit: e => {
      e.preventDefault(); if (answered) return;
      if (!inp.value.trim()) { inp.focus(); return; }
      inp.readOnly = true; if (hintBtn) hintBtn.disabled = true;
      const j = judge(it, inp.value); settle(j.ok, j.note);
    }}, inp, h("button", {class: "btn", type: "submit"}, "Prüfen"), hintBtn);
    if (hear) {
      kids.push(h("div", {class: "qask"}, "Hör zu und schreib das Wort auf Englisch."),
        h("div", {class: "row"}, h("button", {class: "btn ghost", type: "button", onclick: () => { speak(it.en[0]); inp.focus(); }}, "Noch einmal anhören")));
      setTimeout(() => speak(it.en[0]), 200);
    } else kids.push(h("div", {class: "qask"}, "Schreib es auf Englisch."), h("div", {class: "q"}, it.de));
    kids.push(form, hintEl);
    setTimeout(() => inp.focus(), 40);
  }
  kids.push(fb);
  root.replaceChildren(head, bar, h("div", {class: "qcard"}, kids));
}

function finish(R, early) {
  const root = $("round"), miss = [...R.wrong.values()];
  const back = () => { document.body.classList.remove("inround"); $("round").hidden = true; $("setup").hidden = false; drawSetup(); scrollTo(0, 0); };
  const card = h("div", {class: "pcard"},
    h("h2", {}, early ? "Runde beendet" : "Runde geschafft"),
    h("div", {class: "score"}, R.first + " von " + R.total),
    h("p", {}, "So viele Wörter waren beim ersten Versuch richtig."),
    miss.length ? h("h3", {}, "Diese Wörter waren falsch") : h("p", {}, R.done ? "Kein einziger Fehler." : ""),
    miss.length ? h("ul", {class: "miss"}, miss.map(it => h("li", {}, h("b", {}, it.en[0]), h("span", {}, it.de)))) : null,
    h("div", {class: "row"},
      miss.length ? h("button", {class: "btn", onclick: () => { const l = T.len; T.len = "all"; start(miss); T.len = l; }}, "Fehlerwörter noch einmal") : null,
      h("button", {class: miss.length ? "btn ghost" : "btn", onclick: () => { const p = pool(); p.length ? start(p) : back(); }}, "Neue Runde"),
      h("button", {class: "btn ghost", onclick: back}, "Andere Auswahl")));
  root.replaceChildren(card); scrollTo(0, 0);
  card.querySelector("button").focus();
}

drawSetup();
mount($("account"));
