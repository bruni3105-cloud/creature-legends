// Speicherstand (auf dem Gerät) + Sicherungscode, Kristalle und Freischalten (Stand 19.11.2026).
// Alles liegt im Browser-Speicher des Geräts. Safari kann diesen Speicher löschen, wenn die Seite lange
// nicht geöffnet wurde – deshalb gibt es den Sicherungscode zum Aufschreiben/Kopieren.
import { KADER_IDS } from './creatures.js';
import { ROSTER } from './roster.js';
import { W1_IDS, RARITY_PRICE } from './wave1.js';
import { W2_IDS } from './wave2.js';
import { W3_IDS } from './wave3.js';
import { push as cloudPush } from './cloud.js';
import { onlinePush } from './online.js';

const KEY = 'cl-save-v1';
export const START_IDS = [1, 24, 31]; // Flammfuchs, Wurzelgolem, Sturmfalke
// Preise der übrigen 7 (zusammen 790 Kristalle ≈ 15–20 Matches)
export const PRICES = { 94: 90, 12: 100, 42: 100, 51: 110, 64: 120, 71: 130, 83: 140 };
// Welle 1: Preise nach Seltenheit (Häufig 100, Selten 140, Episch 190)
for (const r of ROSTER) if (W1_IDS.includes(r.id) || W2_IDS.includes(r.id) || W3_IDS.includes(r.id)) PRICES[r.id] = RARITY_PRICE[r.rarity] || 100;

const fresh = () => ({
  v: 2, crystals: 0, unlocked: [...START_IDS], matches: 0, wins: 0, kills: 0, crystalsTotal: 0, tutorial: false,
  // Rangliste: Liga (0 Bronze … 5 Legende), Stufe (2 = III, 1 = II, 0 = I), Punkte, Saison (Monat), beste Liga
  rank: { tier: 0, div: 2, lp: 0, best: 0, bestDiv: 2, season: '', seasonBest: 0, seasonBestDiv: 2, protect: 0, games: 0, wins: 0 },
  mastery: {},            // Meisterschafts-Punkte je Kreatur-ID
  masteryClaimed: {},     // bis zu welcher Stufe die Belohnung schon ausgezahlt wurde
  quests: { day: '', daily: [], rerolled: false, week: '', weekly: [] },
  cosm: { variants: {}, equipped: {}, frames: [], frame: '' }, // Farbvarianten und Rahmen
  log: [],                // letzte Saison-Belohnung u. Ä. (Meldungen fürs Menü)
  ach: null,              // Erfolge (Zähler, geschafft, neu) – wird in achievements.js angelegt
});
export const save = load();

function valid(s) {
  return s && typeof s === 'object' && Number.isFinite(s.crystals) && s.crystals >= 0 && Array.isArray(s.unlocked);
}
function clean(s) {
  const f = fresh();
  const out = { ...f, ...s };
  for (const k of ['rank', 'quests', 'cosm']) out[k] = { ...f[k], ...(s[k] && typeof s[k] === 'object' ? s[k] : {}) };
  for (const k of ['mastery', 'masteryClaimed']) out[k] = s[k] && typeof s[k] === 'object' ? { ...s[k] } : {};
  if (!Array.isArray(out.log)) out.log = [];
  out.unlocked = [...new Set([...START_IDS, ...s.unlocked.filter((id) => KADER_IDS.includes(id))])];
  for (const k of ['crystals', 'matches', 'wins', 'kills', 'crystalsTotal']) out[k] = Math.max(0, Math.floor(+out[k] || 0));
  out.tutorial = !!out.tutorial;
  return out;
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (valid(s)) return clean(s); } catch (e) { /* kein Speicher */ }
  return fresh();
}
export function persist() {
  cloudPush(save); // zusätzlich online (falls verfügbar)
  onlinePush(save); // eigenes Online-Konto (beide Handys gleich halten)
  try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch (e) { return false; }
}
// Online-Stand übernehmen (beim Start, wenn er weiter ist als der auf dem Gerät)
export function adoptSave(obj) {
  if (!valid(obj)) return false;
  Object.assign(save, clean(obj));
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* egal */ }
  return true;
}

export const isUnlocked = (id) => save.unlocked.includes(id);
export const priceOf = (id) => PRICES[id] || 0;
export function unlock(id) {
  if (isUnlocked(id) || save.crystals < priceOf(id)) return false;
  save.crystals -= priceOf(id);
  save.unlocked.push(id);
  persist();
  return true;
}
// Nächste (günstigste) noch gesperrte Kreatur
export function nextUnlock() {
  const left = KADER_IDS.filter((id) => !isUnlocked(id)).sort((a, b) => priceOf(a) - priceOf(b));
  return left[0] ?? null;
}

// Kristalle für ein Match. mode: 'rift' (Klassisch) oder 'lane' (Lane-Training, halb so viel)
export function matchReward({ win, mode, kills = 0, assists = 0, towers = 0, ranked = false }) {
  const parts = [
    ['Teilnahme', 20],
    win ? ['Sieg', 30] : null,
    ranked && win ? ['Rangliste', 10] : null,
    kills ? ['Siege', Math.min(20, kills * 2)] : null,
    assists ? ['Mithilfe', Math.min(10, assists)] : null,
    towers ? ['Türme', Math.min(12, towers * 2)] : null,
  ].filter(Boolean);
  const mul = mode === 'rift' ? 1 : 0.5;
  for (const p of parts) p[1] = Math.round(p[1] * mul);
  const total = parts.reduce((s, p) => s + p[1], 0);
  return { parts, total };
}
export function finishMatch({ win, kills, reward }) {
  save.crystals += reward.total;
  save.crystalsTotal += reward.total;
  save.matches += 1;
  if (win) save.wins += 1;
  save.kills += kills;
  persist();
}

// ---------- Sicherungscode ----------
// Aufbau: CL1-<Daten in Base64>-<Prüfsumme>. Die Prüfsumme erkennt Tippfehler.
function sum(str) { let h = 7; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 1679616; return h.toString(36).toUpperCase().padStart(4, '0'); }
// CL2: kompletter Spielstand (auch Rangliste, Meisterschaft, Aufgaben, Farbvarianten); CL1-Codes werden weiter gelesen
const b64e = (str) => btoa(unescape(encodeURIComponent(str))).replace(/=+$/, '');
const b64d = (b) => decodeURIComponent(escape(atob(b)));
export function exportCode() {
  const { log, ...rest } = save;
  const b = b64e(JSON.stringify(rest));
  return `CL2-${b}-${sum(b)}`;
}
export function importCode(code) {
  const m = String(code || '').trim().replace(/\s+/g, '').match(/^(CL[12])-([A-Za-z0-9+/]+)-([0-9A-Z]{4})$/);
  if (!m) return { ok: false, msg: 'Das ist kein gültiger Code (er beginnt mit CL2- oder CL1-).' };
  if (sum(m[2]) !== m[3]) return { ok: false, msg: 'Der Code ist nicht vollständig oder hat einen Tippfehler.' };
  try {
    let s;
    if (m[1] === 'CL2') { const o = JSON.parse(b64d(m[2])); if (!valid(o)) throw new Error('bad'); s = clean(o); }
    else {
      const [c, u, ma, w, k, ct, t] = atob(m[2]).split('|');
      s = clean({ crystals: +c, unlocked: u ? u.split('.').map(Number) : [], matches: +ma, wins: +w, kills: +k, crystalsTotal: +ct, tutorial: t === '1' });
    }
    Object.assign(save, s);
    persist();
    return { ok: true, msg: `Geladen: ${save.crystals} 💎, ${save.unlocked.length} von ${KADER_IDS.length} Kreaturen.` };
  } catch (e) { return { ok: false, msg: 'Der Code konnte nicht gelesen werden.' }; }
}
export function resetSave() { Object.assign(save, fresh()); persist(); }
