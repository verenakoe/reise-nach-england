// Spielstand: liegt im Browser (localStorage). Export und Import als Code für den Gerätewechsel.
import { touch } from "./cloud.js?v=1798628729";
const KEY = "reise-nach-england-v1";

const fresh = () => ({
  v: 1,
  coins: 0,
  done: {},      // Etappen-ID -> true
  last: null,    // zuletzt gestartete Etappe, von dort geht die Reise weiter
  cur: null,     // laufende Etappe: {id, left: [Item-IDs, die noch richtig beantwortet werden müssen]}
  items: {},     // Item-ID -> [richtig, falsch, letzter Tag]
  own: {},      // gekaufte Sachen aus dem Reiseladen
  look: {},     // Aussehen der Figur, siehe figure.js
  made: false,  // Figur am Anfang ausgewählt oder übersprungen
  mute: false,
  at: 0
});

export let S = fresh();

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) S = Object.assign(fresh(), JSON.parse(raw));
  } catch (e) { /* ohne Speicher läuft das Spiel trotzdem */ }
  return S;
}

export function save() {
  S.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  touch();
}

export function reset() { S = fresh(); save(); }

export function exportCode() {
  return btoa(unescape(encodeURIComponent(JSON.stringify(S))));
}

export function importCode(code) {
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
    if (!o || o.v !== 1 || typeof o.done !== "object" || typeof o.items !== "object") return false;
    S = Object.assign(fresh(), o);
    save();
    return true;
  } catch (e) { return false; }
}

export const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
