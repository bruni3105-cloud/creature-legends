// Online-Speicher mit eigenem Konto (09.12.2026, Wunsch des Nutzers: „auf beiden Handys den Spielstand gleich halten“).
// Dienst: Supabase (kostenlos). Anmelden mit E-Mail + Passwort; der Spielstand liegt in der Tabelle „saves“
// (eine Zeile je Konto, nur der Besitzer darf sie lesen und schreiben – siehe Regeln in der Datenbank).
// Beim Start, beim Anmelden und beim Zurückkehren in die App wird abgeglichen: der weiter fortgeschrittene Stand gewinnt.
// Nach jedem Speichern wird der Stand hochgeladen. Funktioniert überall (Home-Bildschirm, Safari, Claude).
import { saveScore } from './cloud.js';

// Zugangsdaten des Projekts (öffentlicher Schlüssel – darf im Spiel stehen, die Datenbank-Regeln schützen die Daten)
export const ONLINE = { url: '', key: '' };

const KEY = 'cl-online';
export const online = { status: 'off', email: '', lastSync: 0, msg: '' }; // off | out | busy | on | error
let sess = null, hooks = null, timer = null, latest = null, busy = false, again = false, lastJson = '';
try { sess = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { sess = null; }

export const onlineReady = () => !!(ONLINE.url && ONLINE.key);
const keep = () => { try { if (sess) localStorage.setItem(KEY, JSON.stringify(sess)); else localStorage.removeItem(KEY); } catch (e) { /* egal */ } };
const changed = () => { try { hooks?.onChange?.(); } catch (e) { /* egal */ } };

async function call(path, { method = 'GET', body = null, auth = true, prefer = '' } = {}) {
  const h = { apikey: ONLINE.key, 'Content-Type': 'application/json' };
  if (auth && sess?.access_token) h.Authorization = 'Bearer ' + sess.access_token;
  else h.Authorization = 'Bearer ' + ONLINE.key;
  if (prefer) h.Prefer = prefer;
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(ONLINE.url.replace(/\/$/, '') + path, { method, headers: h, body: body ? JSON.stringify(body) : null, signal: ctl.signal });
    const txt = await r.text();
    let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
    if (!r.ok) { const err = new Error(j?.msg || j?.error_description || j?.message || j?.error || ('Fehler ' + r.status)); err.status = r.status; err.code = j?.error_code || j?.code; throw err; }
    return j;
  } finally { clearTimeout(to); }
}

// Anmeldung frisch halten (der Zugang läuft nach einer Stunde ab und wird mit dem Erneuerungs-Schlüssel verlängert)
async function fresh() {
  if (!sess) return false;
  if (sess.expires_at && Date.now() / 1000 < sess.expires_at - 60) return true;
  try {
    const j = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: sess.refresh_token }, auth: false });
    setSession(j); return true;
  } catch (e) {
    if (e.status === 400 || e.status === 401) { sess = null; keep(); online.status = 'out'; online.msg = 'Bitte neu anmelden.'; changed(); }
    return false;
  }
}
function setSession(j) {
  sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), uid: j.user?.id || sess?.uid, email: j.user?.email || sess?.email };
  keep();
  online.email = sess.email || '';
}

const deMsg = (e) => {
  const m = String(e?.message || e || '');
  if (/invalid login|invalid_credentials/i.test(m)) return 'E-Mail oder Passwort stimmt nicht.';
  if (/not confirmed|email_not_confirmed/i.test(m)) return 'Bitte zuerst den Link in der Bestätigungs-E-Mail antippen, dann hier anmelden.';
  if (/already registered|user_already_exists/i.test(m)) return 'Für diese E-Mail gibt es schon ein Konto – bitte „Anmelden“ benutzen.';
  if (/password.*(6|short|weak)/i.test(m)) return 'Das Passwort muss mindestens 6 Zeichen haben.';
  if (/rate limit|too many/i.test(m)) return 'Zu viele Versuche – bitte kurz warten.';
  if (/abort|network|fetch/i.test(m)) return 'Keine Verbindung zum Online-Speicher.';
  return m;
};

// Konto anlegen / anmelden / abmelden
export async function signUp(email, pw) {
  online.status = 'busy'; online.msg = ''; changed();
  try {
    const j = await call('/auth/v1/signup', { method: 'POST', body: { email, password: pw }, auth: false });
    if (j?.access_token) { setSession(j); await sync(); return { ok: true, msg: 'Konto erstellt und angemeldet ✓' }; }
    online.status = 'out'; changed();
    return { ok: true, msg: '📧 Fast fertig: Öffne die E-Mail und tippe auf den Bestätigungs-Link. Danach hier mit derselben E-Mail und demselben Passwort anmelden.' };
  } catch (e) { online.status = 'out'; changed(); return { ok: false, msg: deMsg(e) }; }
}
export async function signIn(email, pw) {
  online.status = 'busy'; online.msg = ''; changed();
  try {
    const j = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: pw }, auth: false });
    setSession(j);
    const r = await sync();
    return { ok: true, msg: r === 'down' ? 'Angemeldet – dein Online-Spielstand wurde geladen ✓' : 'Angemeldet – dein Spielstand ist jetzt online gesichert ✓' };
  } catch (e) { online.status = 'out'; changed(); return { ok: false, msg: deMsg(e) }; }
}
export function signOut() {
  const rt = sess?.access_token;
  if (rt) call('/auth/v1/logout', { method: 'POST' }).catch(() => {});
  sess = null; keep(); online.status = 'out'; online.email = ''; online.msg = ''; lastJson = ''; changed();
}

// Abgleich: weiter fortgeschrittener Stand gewinnt. Rückgabe 'down' (online übernommen), 'up' (hochgeladen) oder null
export async function sync() {
  if (!onlineReady() || !sess) return null;
  if (!(await fresh())) return null;
  online.status = 'busy'; changed();
  try {
    const rows = await call(`/rest/v1/saves?select=data,updated_at&user_id=eq.${sess.uid}`);
    const remote = rows?.[0]?.data || null;
    const local = hooks.getSave();
    let res;
    if (remote && saveScore(remote) > saveScore(local)) { hooks.adopt(remote); lastJson = JSON.stringify(strip(remote)); res = 'down'; }
    else { await upload(local); res = 'up'; }
    online.status = 'on'; online.lastSync = Date.now(); online.msg = ''; changed();
    return res;
  } catch (e) {
    online.status = 'error'; online.msg = deMsg(e); changed();
    return null;
  }
}
const strip = (s) => { const { log, ...rest } = s || {}; return rest; };
async function upload(s) {
  const data = strip(s), json = JSON.stringify(data);
  if (json === lastJson) return;
  await call('/rest/v1/saves?on_conflict=user_id', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { user_id: sess.uid, data, updated_at: new Date().toISOString() } });
  lastJson = json; online.lastSync = Date.now();
}

// Nach jedem Speichern (aus progress.js): kurz warten, dann hochladen
export function onlinePush(s) {
  if (!onlineReady() || !sess) return;
  latest = s; clearTimeout(timer); timer = setTimeout(flush, 1200);
}
async function flush() {
  if (!latest || !sess) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    if (await fresh()) {
      // Sicherheitsprüfung: ist online schon ein weiterer Stand (z. B. vom anderen Handy)? Dann den übernehmen statt überschreiben
      const rows = await call(`/rest/v1/saves?select=data&user_id=eq.${sess.uid}`);
      const remote = rows?.[0]?.data || null;
      if (remote && saveScore(remote) > saveScore(latest)) { hooks.adopt(remote); lastJson = JSON.stringify(strip(remote)); online.msg = 'Neuerer Spielstand vom anderen Gerät übernommen.'; }
      else await upload(latest);
      online.status = 'on';
    }
  }
  catch (e) { online.status = 'error'; online.msg = deMsg(e); }
  finally { busy = false; changed(); if (again) { again = false; flush(); } }
}

// Beim Start: angemeldet? → abgleichen. Beim Zurückkehren in die App (anderes Handy benutzt) → erneut abgleichen
export function initOnline(getSave, adopt, onChange) {
  hooks = { getSave, adopt, onChange };
  if (!onlineReady()) { online.status = 'off'; return; }
  online.status = sess ? 'busy' : 'out'; online.email = sess?.email || '';
  if (sess) sync();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && sess && document.querySelector('.in-menu')) sync(); }); // nur im Menü, nicht mitten im Match
}
