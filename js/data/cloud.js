// Online-Speicherstand (23.11.2026): Der Nutzer meldete „mein Fortschritt wird nicht gespeichert“.
// Der Browser-Speicher in der Claude-App ist nicht verlässlich (kann leer zurückkommen). Darum liegt der
// Spielstand zusätzlich in der Datenbank des Spiels bei Claude (gehört zum Konto des Besitzers, nur er
// kann lesen und schreiben). Beim Start wird der weiter fortgeschrittene Stand genommen (online oder Gerät).
const DOC = 'saves/main';
let ref = null, ready = false, busy = false, again = false, lastJson = '';
export const cloud = { status: 'off' }; // off | loading | on | error

// Wie weit ist ein Spielstand? (mehr Matches / Kristalle insgesamt / Kreaturen = weiter)
export const saveScore = (s) => (s ? (s.matches || 0) * 1000 + (s.crystalsTotal || 0) + (s.unlocked?.length || 0) * 10 : -1);

// getSave: () => aktueller Spielstand · adopt(obj): fremden Stand übernehmen (gibt true zurück, wenn ok)
export async function initCloud(getSave, adopt, onChange) {
  try {
    const c = window.claude;
    if (!c?.use) { cloud.status = 'off'; return; }
    cloud.status = 'loading'; onChange?.();
    const db = await c.use('db');
    if (!db) { cloud.status = 'off'; onChange?.(); return; }
    ref = db.doc(DOC);
    const snap = await Promise.race([ref.get(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))]);
    let remote = null;
    if (snap.exists) { try { remote = JSON.parse(snap.data().json || 'null'); } catch (e) { remote = null; } }
    ready = true; cloud.status = 'on';
    if (remote && saveScore(remote) > saveScore(getSave())) {
      adopt(remote); // online ist weiter → übernehmen
      lastJson = JSON.stringify(remote);
    } else push(getSave()); // Gerät ist weiter (oder online leer) → hochladen
    onChange?.();
  } catch (e) {
    cloud.status = 'error'; ready = false; onChange?.();
    try { console.warn('Online-Speicher nicht erreichbar', e?.code || e?.message || e); } catch (e2) { /* egal */ }
  }
}

// Nach jedem Speichern: auch online ablegen (eine Schreibung zur Zeit, nur wenn sich etwas geändert hat)
let timer = null, latest = null;
export function push(save) {
  if (!ready || !ref) return;
  latest = save;
  clearTimeout(timer);
  timer = setTimeout(flush, 800);
}
async function flush() {
  if (!latest) return;
  if (busy) { again = true; return; }
  const { log, ...rest } = latest;
  const json = JSON.stringify(rest);
  if (json === lastJson) return;
  busy = true;
  try {
    await ref.set({ json, savedAt: new Date().toISOString(), matches: rest.matches || 0, crystals: rest.crystals || 0 });
    lastJson = json; cloud.status = 'on';
  } catch (e) {
    if (e?.code === 'unavailable') { setTimeout(flush, 1500 + Math.random() * 1500); }
    else cloud.status = 'error';
  } finally {
    busy = false;
    if (again) { again = false; flush(); }
  }
}
