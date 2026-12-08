// Spur der letzten Schritte (für die Fehlersuche auf dem iPhone).
// Stürzt das Spiel ab, steht beim nächsten Start hier, was zuletzt passiert ist.
const KEY = 'cl-trail';
let list = [];
let t0 = Date.now();
let lastWrite = 0;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* egal */ }
  lastWrite = Date.now();
}

// Neuen Schritt merken (wird sofort gespeichert)
export function crumb(msg) {
  const s = ((Date.now() - t0) / 1000).toFixed(1);
  list.push(`${s}s ${msg}`);
  if (list.length > 14) list.shift();
  save();
}

// Laufender Zustand (z. B. „Bild 120“) – ersetzt den letzten Eintrag gleicher Art, höchstens 2× pro Sekunde speichern
export function status(tag, msg) {
  const s = ((Date.now() - t0) / 1000).toFixed(1);
  const line = `${s}s ${tag}: ${msg}`;
  const i = list.length - 1;
  if (i >= 0 && list[i].includes(` ${tag}: `)) list[i] = line; else { list.push(line); if (list.length > 14) list.shift(); }
  if (Date.now() - lastWrite > 500) save();
}

export function currentTrail() { return list.slice(); }

// Spur der letzten Sitzung lesen (und für diese Sitzung neu beginnen)
export function takeLastTrail() {
  let old = null;
  try { old = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* egal */ }
  list = []; t0 = Date.now();
  save();
  return Array.isArray(old) ? old : null;
}
