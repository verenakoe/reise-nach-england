// Konto: Spielstand und Trainer-Fortschritt in Firebase speichern, damit sie auf jedem Gerät gleich sind.
// Ohne Eintrag in CONFIG bleibt alles wie bisher im Browser, die Anmeldung wird nicht angezeigt.
// apiKey und projectId sind keine Geheimnisse: den Zugriff regeln die Firestore-Regeln (siehe README).
export const CONFIG = {apiKey: "", projectId: ""};

const KEYS = {game: "reise-nach-england-v1", trainer: "reise-nach-england-trainer-v1"};
const SESSION = "reise-nach-england-konto";   // {name, uid, refresh, token, exp, at (Stand dieses Geräts), synced}
const MAIL = "@spiel.example.com";            // Firebase verlangt eine E-Mail-Form. Es wird nie eine Mail verschickt.
const AUTH = "https://identitytoolkit.googleapis.com/v1/accounts:";
export const enabled = () => !!(CONFIG.apiKey && CONFIG.projectId);

let ses = null;
try { ses = JSON.parse(localStorage.getItem(SESSION)); } catch (e) {}
const keep = () => { try { ses ? localStorage.setItem(SESSION, JSON.stringify(ses)) : localStorage.removeItem(SESSION); } catch (e) {} };
const get = k => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };
export const user = () => ses && ses.name;

const ERR = {
  EMAIL_EXISTS: "Diesen Spielnamen gibt es schon. Nimm einen anderen oder melde dich an.",
  EMAIL_NOT_FOUND: "Spielname oder Passwort stimmt nicht.", INVALID_PASSWORD: "Spielname oder Passwort stimmt nicht.",
  INVALID_LOGIN_CREDENTIALS: "Spielname oder Passwort stimmt nicht.", USER_DISABLED: "Dieses Konto ist gesperrt.",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Zu viele Versuche. Probier es in ein paar Minuten noch einmal.",
  OPERATION_NOT_ALLOWED: "Die Anmeldung ist in Firebase noch nicht eingeschaltet.",
  WEAK_PASSWORD: "Das Passwort braucht mindestens 6 Zeichen."
};
const fail = msg => Object.assign(new Error(msg), {shown: true});

async function call(url, body, opts = {}) {
  let r;
  try { r = await fetch(url, Object.assign({method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)}, opts)); }
  catch (e) { throw fail("Keine Verbindung zum Internet."); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const code = String((j.error && j.error.message) || "").split(" ")[0];
    throw Object.assign(fail(ERR[code] || "Das hat nicht geklappt (" + (code || r.status) + ")."), {status: r.status});
  }
  return j;
}

async function token() {
  if (ses.token && ses.exp > Date.now() + 60000) return ses.token;
  const j = await call("https://securetoken.googleapis.com/v1/token?key=" + CONFIG.apiKey, {grant_type: "refresh_token", refresh_token: ses.refresh});
  ses.token = j.id_token; ses.refresh = j.refresh_token; ses.exp = Date.now() + j.expires_in * 1000; keep();
  return ses.token;
}

const doc = () => "https://firestore.googleapis.com/v1/projects/" + CONFIG.projectId + "/databases/(default)/documents/saves/" + ses.uid;

async function fetchRemote() {
  const r = await fetch(doc(), {headers: {Authorization: "Bearer " + await token()}});
  if (r.status === 404) return null;
  if (!r.ok) throw fail("Der Spielstand konnte nicht geladen werden (" + r.status + ").");
  const f = (await r.json()).fields || {};
  return {game: (f.game || {}).stringValue || "", trainer: (f.trainer || {}).stringValue || "", at: +((f.at || {}).integerValue || 0)};
}

function body() {
  return JSON.stringify({fields: {name: {stringValue: ses.name}, game: {stringValue: get(KEYS.game)}, trainer: {stringValue: get(KEYS.trainer)}, at: {integerValue: String(ses.at || 0)}}});
}

async function upload(keepalive) {
  const r = await fetch(doc(), {method: "PATCH", keepalive: !!keepalive, headers: {"Content-Type": "application/json", Authorization: "Bearer " + await token()}, body: body()});
  if (!r.ok) throw fail("Der Spielstand konnte nicht gesichert werden (" + r.status + ").");
  ses.synced = ses.at; keep(); note();
}

function apply(remote) {
  put(KEYS.game, remote.game); put(KEYS.trainer, remote.trainer);
  ses.at = ses.synced = remote.at; keep();
}

// Beim Laden der Seite, vor dem Lesen des Spielstands: Ist der Stand im Konto neuer, ersetzt er den Stand im Browser.
let pulled = false;
export async function pull(ms = 4000) {
  if (!enabled() || !ses) return;
  try {
    const remote = await Promise.race([fetchRemote(), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
    pulled = true;
    if (remote && remote.at > (ses.at || 0)) apply(remote);
    else if ((ses.at || 0) > (ses.synced || 0) || !remote) upload().catch(() => {});
  } catch (e) { /* offline: mit dem Stand im Browser weiterspielen */ }
}

// Nach jedem Speichern im Browser: Zeit merken und kurz darauf ins Konto schreiben.
let timer = 0;
export function touch() {
  if (!enabled() || !ses) return;
  ses.at = Date.now(); keep();
  clearTimeout(timer); timer = setTimeout(push, 2500);
}

async function push(keepalive) {
  clearTimeout(timer); timer = 0;
  if (!enabled() || !ses || (ses.at || 0) <= (ses.synced || 0)) return;
  try {
    if (!pulled) {   // beim Start war das Konto nicht erreichbar: erst nachsehen, ob dort etwas Neueres liegt
      const remote = await fetchRemote(); pulled = true;
      if (remote && remote.at > (ses.synced || 0) && remote.at > (ses.at || 0)) { apply(remote); location.reload(); return; }
    }
    await upload(keepalive);
  } catch (e) { note(e.shown ? e.message : "Nicht gesichert."); }
}
if (typeof addEventListener === "function") addEventListener("pagehide", () => { if (timer) push(true); });

const mailOf = name => name.toLowerCase() + MAIL;
function check(name, pw) {
  if (!/^[A-Za-z0-9_-]{3,20}$/.test(name)) throw fail("Der Spielname braucht 3 bis 20 Zeichen: Buchstaben ohne Umlaute, Ziffern, - oder _.");
  if (pw.length < 6) throw fail(ERR.WEAK_PASSWORD);
}

async function enter(kind, name, pw) {
  check(name, pw);
  const j = await call(AUTH + kind + "?key=" + CONFIG.apiKey, {email: mailOf(name), password: pw, returnSecureToken: true});
  ses = {name, uid: j.localId, refresh: j.refreshToken, token: j.idToken, exp: Date.now() + j.expiresIn * 1000, at: 0, synced: 0};
  keep(); pulled = true;
}

// Neues Konto: der Stand dieses Geräts wandert ins Konto.
export async function register(name, pw) {
  await enter("signUp", name, pw);
  ses.at = Date.now(); keep(); await upload();
}

// Anmelden: Gibt es im Konto schon einen Stand, ersetzt er den Stand dieses Geräts. confirmReplace fragt vorher nach.
export async function login(name, pw, confirmReplace) {
  const before = ses;
  await enter("signInWithPassword", name, pw);
  try {
    const remote = await fetchRemote();
    if (remote && (remote.game || remote.trainer)) {
      if ((get(KEYS.game) || get(KEYS.trainer)) && confirmReplace && !confirmReplace()) { ses = before; keep(); return false; }
      apply(remote);
    } else { ses.at = Date.now(); keep(); await upload(); }
  } catch (e) { ses = before; keep(); throw e; }
  return true;
}

export function logout() { clearTimeout(timer); ses = null; keep(); }

// ---------- Oberfläche ----------
let noteEl = null;
function note(msg) {
  if (!noteEl || !ses) return;
  noteEl.textContent = msg || (ses.synced ? "Zuletzt gesichert um " + new Date(ses.synced).toLocaleTimeString("de-AT", {hour: "2-digit", minute: "2-digit"}) + " Uhr." : "");
}

function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) { if (k.startsWith("on")) e.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] != null) e.setAttribute(k, attrs[k]); }
  e.append(...kids.filter(k => k != null)); return e;
}

// Zeichnet den Konto-Kasten in root. Nach An- oder Abmelden wird die Seite neu geladen, damit überall der richtige Stand gilt.
export function mount(root) {
  if (!root) return;
  if (!enabled()) { root.hidden = true; return; }
  root.hidden = false;
  if (ses) {
    noteEl = el("p", {class: "how", role: "status"});
    root.replaceChildren(el("h2", {}, "Konto"),
      el("p", {}, "Angemeldet als ", el("b", {}, ses.name), ". Dein Spielstand ist auf jedem Gerät gleich."), noteEl,
      el("div", {class: "row"}, el("button", {class: "btn ghost", type: "button", onclick: async () => { await push(); logout(); location.reload(); }}, "Abmelden")));
    note();
    return;
  }
  const name = el("input", {type: "text", id: "accName", autocomplete: "username", autocapitalize: "off", autocorrect: "off", spellcheck: "false", maxlength: "20"});
  const pw = el("input", {type: "password", id: "accPw", autocomplete: "current-password"});
  const msg = el("p", {class: "accmsg", role: "alert"});
  const go = kind => async e => {
    e.preventDefault(); msg.textContent = "";
    const btns = root.querySelectorAll("button"); btns.forEach(b => b.disabled = true);
    try {
      const ok = kind === "new" ? (await register(name.value.trim(), pw.value), true)
        : await login(name.value.trim(), pw.value, () => confirm("Auf diesem Gerät gibt es schon einen Spielstand. Der Spielstand aus dem Konto ersetzt ihn. Fortfahren?"));
      if (ok) { location.reload(); return; }
    } catch (err) { msg.textContent = err.shown ? err.message : "Das hat nicht geklappt."; }
    btns.forEach(b => b.disabled = false);
  };
  root.replaceChildren(el("h2", {}, "Konto"),
    el("p", {class: "how"}, "Mit einem Konto ist dein Spielstand auf jedem Gerät gleich. Nimm einen Fantasienamen, nicht deinen echten Namen. Merk dir das Passwort gut: Es gibt keine E-Mail zum Zurücksetzen."),
    el("form", {class: "acc", onsubmit: go("in")},
      el("label", {for: "accName"}, "Spielname"), name,
      el("label", {for: "accPw"}, "Passwort (mindestens 6 Zeichen)"), pw,
      el("div", {class: "row"}, el("button", {class: "btn", type: "submit"}, "Anmelden"),
        el("button", {class: "btn ghost", type: "button", onclick: go("new")}, "Neues Konto anlegen")),
      msg));
}
