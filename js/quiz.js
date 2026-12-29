// Aufgaben an den Schranken: anzeigen, prüfen, Rückmeldung geben.

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    if (k === "class") e.className = attrs[k];
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), attrs[k]);
    else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k]);
  }
  kids.flat().forEach(c => c != null && e.append(c));
  return e;
}
export { h };

// Satzanfänge, die im Wortsalat klein geschrieben werden (Namen und "I" bleiben groß)
const LOWER = new Set("the a an there this that these those he she it we they you my your his her our their its is are am was were do does did can have has what where when who why how whose which don't in on at please let's look open close sit stand come go put take give listen read write some".split(" "));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Vereinheitlicht Schreibweisen, damit "isn't" und "is not" beide gelten.
export function norm(s) {
  s = s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[.,!?;:]/g, " ").replace(/\s+/g, " ").trim();
  return s.replace(/\bcan't\b/g, "cannot").replace(/\bcan not\b/g, "cannot").replace(/\bi'm\b/g, "i am")
    .replace(/(\w)n't\b/g, "$1 not").replace(/'re\b/g, " are").replace(/'ve\b/g, " have").replace(/\bi'd\b/g, "i would")
    .replace(/'s got\b/g, " has got").replace(/\b(he|she|it|that|there|what|where|who|here)'s\b/g, "$1 is");
}

function lev(a, b) {
  const m = a.length, n = b.length; let p = Array.from({length: n + 1}, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const c = [i];
    for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[n];
}

export function judge(it, given) {
  const g = norm(given);
  if (!g) return {ok: false, note: ""};
  for (const a of it.en) if (norm(a) === g) {
    if (it.cap && given.trim()[0] !== it.en[0][0]) return {ok: false, note: "Das Wort stimmt, aber man schreibt es groß."};
    return {ok: true, note: ""};
  }
  const t = norm(it.en[0]), d = lev(g, t);
  if (t.length >= 5 && d <= (t.length >= 10 ? 2 : 1)) return {ok: false, note: "Fast. Achte auf die Schreibweise."};
  return {ok: false, note: ""};
}

export function speak(text) {
  try {
    const u = new SpeechSynthesisUtterance(text); u.lang = "en-GB"; u.rate = .9;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) {}
}

const ASK = {
  v: "Schreib es auf Englisch.", g: "Füll die Lücke.", f: "Im Satz steckt ein Fehler. Schreib ihn richtig.",
  b: "Bring die Wörter in die richtige Reihenfolge und schreib den Satz.", t: "Übersetze ins Englische."
};

// Zeigt eine Aufgabe im Element root. opts: {title, review, onHint() -> bool, final}
// Liefert {ok}, sobald das Kind nach der Rückmeldung auf "Weiter" drückt.
export function ask(root, it, opts = {}) {
  return new Promise(resolve => {
    const type = it.kind === "v" ? "v" : it.type;
    let answered = false;
    const fb = h("div", {class: "fbwrap"});
    const finish = (ok, note) => {
      if (answered) return; answered = true;
      const sol = it.en[0];
      const el = h("div", {class: "fb " + (ok ? "ok" : "no"), role: "status"});
      if (ok) el.append(h("b", {class: "fbh"}, "Richtig."), h("span", {class: "sol"}, sol));
      else {
        el.append(h("b", {class: "fbh"}, note || "Falsch."), h("span", {}, "Richtig ist: ", h("span", {class: "sol"}, sol)));
        if (it.rule) el.append(h("span", {class: "rule"}, "Regel: " + it.rule));
        if (opts.again !== false) el.append(h("span", {class: "rule"}, "Das kommt bei der letzten Kontrolle noch einmal."));
      }
      if (ok && opts.auto) { fb.replaceChildren(el); el.scrollIntoView({block: "nearest"}); setTimeout(() => resolve({ok}), 750); return; }
      const next = h("button", {class: "btn", onclick: () => resolve({ok})}, "Weiter");
      const say = "speechSynthesis" in window ? h("button", {class: "btn ghost", onclick: () => speak(sol)}, "Anhören") : null;
      fb.replaceChildren(el, h("div", {class: "row"}, next, say));
      next.focus(); next.scrollIntoView({block: "nearest"});
    };

    const kids = [
      h("div", {class: "qhead"}, h("b", {}, opts.title || "Schranke"),
        h("span", {}, "Unit " + it.u + (it.kind === "g" ? ", Grammatik" : ", Wortschatz") + (opts.review ? ", Wiederholung" : ""))),
      h("div", {class: "qask"}, ASK[type])
    ];

    if (type === "b" && opts.tiles) {
      const words = it.q.split(" ");
      let pool = shuffle(words.map(w => ({w})));
      if (pool.map(p => p.w).join(" ") === it.q) pool.reverse();
      const out = [], outEl = h("div", {class: "tiles out", "aria-label": "Dein Satz"}), poolEl = h("div", {class: "tiles", "aria-label": "Wörter"});
      const btn = h("button", {class: "btn", disabled: true, onclick: () => finish(out.map(p => p.w).join(" ") === it.q, "")}, "Prüfen");
      const draw = () => {
        outEl.replaceChildren(...out.map(p => h("button", {class: "tile", onclick: () => { if (answered) return; out.splice(out.indexOf(p), 1); pool.push(p); draw(); }}, p.w)));
        poolEl.replaceChildren(...pool.map(p => h("button", {class: "tile", onclick: () => { if (answered) return; pool.splice(pool.indexOf(p), 1); out.push(p); draw(); }}, p.w)));
        btn.disabled = pool.length > 0;
      };
      draw();
      kids.push(outEl, poolEl, h("div", {class: "row"}, btn));
    } else {
      if (type === "b") {
        const words = shuffle(it.q.replace(/[.?!]$/, "").split(" ").map((w, i) => !i && LOWER.has(w.toLowerCase()) ? w.toLowerCase() : w));
        if (words.join(" ") === it.q.replace(/[.?!]$/, "")) words.reverse();
        kids.push(h("div", {class: "tiles", "aria-label": "Wörter"}, words.map(w => h("span", {class: "tile flat"}, w))), h("div", {class: "qask"}, /\?$/.test(it.q) ? "Es ist eine Frage." : ""));
      } else kids.push(h("div", {class: "q"}, type === "v" ? it.de : it.q));
      const inp = h("input", {type: "text", id: "ans", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false",
        placeholder: type === "g" ? "fehlendes Wort" : type === "b" ? "ganzer Satz" : "auf Englisch", "aria-label": "Deine Antwort"});
      const hintEl = h("div", {class: "hint"});
      const hintBtn = type === "v" ? h("button", {class: "btn ghost", type: "button", onclick: () => {
        if (opts.onHint && !opts.onHint()) return;
        const w = it.en[0];
        hintEl.textContent = "Tipp: " + w[0] + w.slice(1).replace(/[A-Za-z]/g, " _") + "  (" + w.replace(/[^A-Za-z]/g, "").length + " Buchstaben)";
        hintBtn.disabled = true; inp.focus();
      }}, "Tipp (5 Münzen)") : null;
      const form = h("form", {class: "row", onsubmit: e => {
        e.preventDefault(); if (answered) return;
        if (!inp.value.trim()) { inp.focus(); return; }
        inp.readOnly = true; if (hintBtn) hintBtn.disabled = true;
        const j = judge(it, inp.value); finish(j.ok, j.note);
      }}, inp, h("button", {class: "btn", type: "submit"}, "Prüfen"), hintBtn);
      kids.push(form, hintEl);
      setTimeout(() => inp.focus(), 40);
    }
    kids.push(fb);
    root.replaceChildren(h("div", {class: "qcard"}, kids));
  });
}
