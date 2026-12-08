// Langzeit-Ziele (Stand 19.11.2026): Rangliste mit Auf- und Abstieg, Meisterschaft pro Kreatur,
// tägliche/wöchentliche Aufgaben und der Kristall-Shop (Farbvarianten, Rahmen). Alles nur Optik oder Kristalle –
// außer der Rangliste, die die KI stärker macht.
import { save, persist } from './progress.js';
import { CREATURES, KADER_IDS } from './creatures.js';
import { recordMatch } from './achievements.js';

// ---------------- Rangliste ----------------
export const LEAGUES = [
  { name: 'Bronze', icon: '🥉', color: '#c98a52', diff: 0.35, bonus: 0, reward: 50 },
  { name: 'Silber', icon: '🥈', color: '#c9d2dc', diff: 0.5, bonus: 0, reward: 100 },
  { name: 'Gold', icon: '🥇', color: '#ffd23a', diff: 0.65, bonus: 0, reward: 200 },
  { name: 'Platin', icon: '💠', color: '#7fe0d0', diff: 0.78, bonus: 0.05, reward: 300 },
  { name: 'Diamant', icon: '💎', color: '#8fd0ff', diff: 0.9, bonus: 0.1, reward: 450 },
  { name: 'Legende', icon: '👑', color: '#ff9cf0', diff: 1, bonus: 0.15, reward: 600 },
];
const DIV = ['I', 'II', 'III'];
export const LP_WIN = 25, LP_LOSS = 20, LP_UP = 100;
export const rankLabel = (tier = save.rank.tier, div = save.rank.div) => `${LEAGUES[tier].icon} ${LEAGUES[tier].name}${tier < 5 ? ' ' + DIV[div] : ''}`;
const rankValue = (tier, div) => tier * 3 + (2 - div); // zum Vergleichen (höher = besser)
// KI-Stärke in der Rangliste: Schwierigkeit + Bonus auf Gold/Erfahrung der Gegner
export const rankedAI = () => ({ difficulty: LEAGUES[save.rank.tier].diff + (save.rank.tier < 5 ? (2 - save.rank.div) * 0.03 : 0), bonus: LEAGUES[save.rank.tier].bonus });

// Ergebnis eines Ranglisten-Matches eintragen → { delta, text, promo, demo }
export function rankResult(win) {
  const r = save.rank;
  const before = rankLabel();
  r.games += 1; if (win) r.wins += 1;
  let delta = win ? LP_WIN : -LP_LOSS, promo = false, demo = false;
  if (r.tier === 5) { // Legende: Punkte zählen weiter; bei 0 Punkten und Niederlage zurück nach Diamant I
    if (r.lp + delta >= 0) r.lp += delta; else if (r.protect > 0) { r.lp = 0; r.protect = 0; } else { demo = true; r.tier = 4; r.div = 0; r.lp = 75; }
  }
  else if (win) {
    r.lp += delta;
    if (r.lp >= LP_UP) {
      r.lp -= LP_UP; promo = true;
      if (r.div > 0) r.div -= 1; else { r.tier += 1; r.div = 2; }
      if (r.tier === 5) r.div = 0;
      r.protect = 1; // nach einem Aufstieg schützt das nächste verlorene Match vor dem direkten Abstieg
    }
  } else {
    if (r.lp + delta >= 0) r.lp += delta;
    else if (r.protect > 0) { r.lp = 0; r.protect = 0; }
    else if (r.tier === 0 && r.div === 2) r.lp = 0; // tiefer als Bronze III geht es nicht
    else { demo = true; if (r.div < 2) r.div += 1; else { r.tier -= 1; r.div = 0; } r.lp = 75; }
  }
  if (win && r.protect && !promo) r.protect = 0;
  if (rankValue(r.tier, r.div) > rankValue(r.best, r.bestDiv)) { r.best = r.tier; r.bestDiv = r.div; }
  if (rankValue(r.tier, r.div) > rankValue(r.seasonBest, r.seasonBestDiv)) { r.seasonBest = r.tier; r.seasonBestDiv = r.div; }
  persist();
  const after = rankLabel();
  return { delta, promo, demo, before, after, lp: r.lp, text: promo ? `Aufstieg! ${after}` : demo ? `Abstieg: ${after}` : `${after} · ${r.tier === 5 ? r.lp + ' Punkte' : r.lp + ' / ' + LP_UP + ' LP'}` };
}

// Saison = Kalendermonat. Beim ersten Start im neuen Monat: Belohnung für die beste Liga, dann eine Liga tiefer anfangen
const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export function checkSeason() {
  const r = save.rank, now = monthKey();
  if (!r.season) { r.season = now; persist(); return null; }
  if (r.season === now) return null;
  const played = r.games > 0;
  const reward = played ? LEAGUES[r.seasonBest].reward : 0;
  const txt = played ? `Saison ${r.season} beendet: beste Liga ${rankLabel(r.seasonBest, r.seasonBestDiv)} → +${reward} 💎` : null;
  save.crystals += reward;
  r.tier = Math.max(0, r.tier - 1); r.div = r.tier === 5 ? 0 : Math.min(2, r.div); r.lp = 0; r.protect = 0;
  r.season = now; r.seasonBest = r.tier; r.seasonBestDiv = r.div; r.games = 0; r.wins = 0;
  if (txt) save.log.unshift(txt);
  persist();
  return txt;
}
export const seasonEnd = () => { const d = new Date(); const end = new Date(d.getFullYear(), d.getMonth() + 1, 1); return Math.ceil((end - d) / 86400000); };

// ---------------- Meisterschaft ----------------
// Punkte pro Match mit einer Kreatur; Stufen 1–7 mit Belohnungen
export const MASTERY_AT = [0, 300, 800, 1600, 2800, 4400, 6500];
export const MASTERY_REWARD = [null,
  { crystals: 20 }, { crystals: 30 }, { crystals: 50, frame: 'bronze' }, { crystals: 75, variant: 'schatten' }, { crystals: 100, frame: 'gold' }, { crystals: 150, variant: 'meister' }];
export const masteryPts = (id) => save.mastery[id] || 0;
export function masteryLevel(id) { const p = masteryPts(id); let l = 1; for (let i = 0; i < MASTERY_AT.length; i++) if (p >= MASTERY_AT[i]) l = i + 1; return l; }
export function masteryProgress(id) {
  const l = masteryLevel(id), p = masteryPts(id);
  if (l >= 7) return { level: 7, frac: 1, need: 0 };
  return { level: l, frac: (p - MASTERY_AT[l - 1]) / (MASTERY_AT[l] - MASTERY_AT[l - 1]), need: MASTERY_AT[l] - p };
}
export function addMastery(id, m) {
  const pts = 100 + (m.win ? 100 : 0) + m.kills * 12 + m.assists * 6 + m.towers * 8 + (m.ranked ? 40 : 0);
  const before = masteryLevel(id);
  save.mastery[id] = masteryPts(id) + pts;
  const after = masteryLevel(id);
  const rewards = [];
  const claimed = save.masteryClaimed[id] || 1;
  for (let l = claimed + 1; l <= after; l++) {
    const rw = MASTERY_REWARD[l - 1];
    if (!rw) continue;
    if (rw.crystals) save.crystals += rw.crystals;
    if (rw.frame && !save.cosm.frames.includes(rw.frame)) save.cosm.frames.push(rw.frame);
    if (rw.variant) ownVariant(id, rw.variant);
    rewards.push(`Meisterschaft ${l}: ${[rw.crystals ? `+${rw.crystals} 💎` : '', rw.frame ? `Rahmen „${FRAMES[rw.frame].name}“` : '', rw.variant ? `Farbe „${VARIANTS[rw.variant].name}“` : ''].filter(Boolean).join(', ')}`);
  }
  save.masteryClaimed[id] = Math.max(claimed, after);
  persist();
  return { pts, before, after, rewards };
}

// ---------------- Kristall-Shop: Farbvarianten und Rahmen ----------------
export const VARIANTS = {
  schatten: { name: 'Schatten', price: 80, desc: 'Dunkel mit violettem Schimmer' },
  gold: { name: 'Gold', price: 120, desc: 'Glänzend golden' },
  kristall: { name: 'Kristall', price: 150, desc: 'Eisblau und hell' },
  meister: { name: 'Meister', price: 0, desc: 'Nur durch Meisterschaft 7', mastery: 7 },
};
export const FRAMES = {
  bronze: { name: 'Bronze', price: 0, mastery: 4, desc: 'Meisterschaft 4 mit einer Kreatur' },
  silber: { name: 'Silber', price: 40 },
  flamme: { name: 'Flamme', price: 80 },
  gold: { name: 'Gold', price: 0, mastery: 6, desc: 'Meisterschaft 6 mit einer Kreatur' },
  regenbogen: { name: 'Regenbogen', price: 150 },
};
export const ownsVariant = (id, v) => (save.cosm.variants[id] || []).includes(v);
function ownVariant(id, v) { (save.cosm.variants[id] ||= []); if (!save.cosm.variants[id].includes(v)) save.cosm.variants[id].push(v); }
export function buyVariant(id, v) {
  const it = VARIANTS[v];
  if (!it || !it.price || ownsVariant(id, v) || save.crystals < it.price) return false;
  save.crystals -= it.price; ownVariant(id, v); save.cosm.equipped[id] = v; persist(); return true;
}
export function equipVariant(id, v) { if (v && !ownsVariant(id, v)) return false; if (v) save.cosm.equipped[id] = v; else delete save.cosm.equipped[id]; persist(); return true; }
export const equippedVariant = (id) => save.cosm.equipped[id] || '';
export function buyFrame(f) {
  const it = FRAMES[f];
  if (!it || !it.price || save.cosm.frames.includes(f) || save.crystals < it.price) return false;
  save.crystals -= it.price; save.cosm.frames.push(f); save.cosm.frame = f; persist(); return true;
}
export function equipFrame(f) { if (f && !save.cosm.frames.includes(f)) return false; save.cosm.frame = f || ''; persist(); return true; }

// ---------------- Aufgaben ----------------
const ROLE_NAMES = { T: 'Tank', S: 'Schütze', A: 'Assassine', K: 'Kontrolle', U: 'Unterstützer' };
const ELEMENT_NAMES = { F: 'Feuer', W: 'Wasser', P: 'Pflanze', L: 'Luft', G: 'Boden', S: 'Geist', E: 'Elektro', D: 'Drache', I: 'Eis', K: 'Kampf' };
// Vorlagen: key, Text, Ziel, Belohnung, wie viel ein Match beiträgt
const DAILY = [
  { key: 'play2', text: 'Spiele 2 Matches im Modus Klassisch', goal: 2, reward: 20, count: (m) => (m.rift ? 1 : 0) },
  { key: 'win1', text: 'Gewinne 1 Match', goal: 1, reward: 30, count: (m) => (m.win ? 1 : 0) },
  { key: 'kills5', text: 'Besiege 5 gegnerische Kreaturen', goal: 5, reward: 25, count: (m) => m.kills },
  { key: 'assist6', text: 'Hilf bei 6 Siegen deines Teams mit', goal: 6, reward: 25, count: (m) => m.assists },
  { key: 'towers3', text: 'Dein Team zerstört 3 Türme', goal: 3, reward: 25, count: (m) => m.towers },
  { key: 'bossA', text: 'Dein Team besiegt Boss A', goal: 1, reward: 25, count: (m) => m.bossA },
  { key: 'items2', text: 'Kaufe 2 große Ausrüstungsteile', goal: 2, reward: 20, count: (m) => m.bigItems },
  { key: 'lvl15', text: 'Erreiche in einem Match Level 15', goal: 1, reward: 25, count: (m) => (m.level >= 15 ? 1 : 0) },
  { key: 'ranked1', text: 'Spiele 1 Ranglisten-Match', goal: 1, reward: 30, count: (m) => (m.ranked ? 1 : 0) },
  ...Object.entries(ROLE_NAMES).map(([r, n]) => ({ key: 'role' + r, text: `Gewinne mit einer Kreatur der Rolle ${n}`, goal: 1, reward: 35, count: (m) => (m.win && m.role === r ? 1 : 0) })),
  ...Object.entries(ELEMENT_NAMES).map(([e, n]) => ({ key: 'el' + e, text: `Spiele 1 Match mit einer ${n}-Kreatur`, goal: 1, reward: 20, count: (m) => (m.element === e ? 1 : 0) })),
];
const WEEKLY = [
  { key: 'w_win5', text: 'Gewinne 5 Matches', goal: 5, reward: 150, count: (m) => (m.win ? 1 : 0) },
  { key: 'w_play10', text: 'Spiele 10 Matches', goal: 10, reward: 120, count: () => 1 },
  { key: 'w_kills30', text: 'Besiege 30 gegnerische Kreaturen', goal: 30, reward: 150, count: (m) => m.kills },
];
const TPL = Object.fromEntries([...DAILY, ...WEEKLY].map((q) => [q.key, q]));
export const questInfo = (q) => ({ ...TPL[q.key], ...q });

const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
function weekKey(d = new Date()) { const m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return dayKey(m); }
// Nur Aufgaben für Kreaturen/Elemente, die man auch spielen kann
function possible(q) {
  const mine = save.unlocked.map((id) => CREATURES[id]).filter(Boolean);
  if (q.key.startsWith('role')) return mine.some((c) => c.role === q.key.slice(4));
  if (q.key.startsWith('el')) return mine.some((c) => c.element === q.key.slice(2));
  return true;
}
function pick(pool, n, avoid = []) {
  const list = pool.filter((q) => possible(q) && !avoid.includes(q.key));
  const out = [];
  while (out.length < n && list.length) out.push(list.splice(Math.floor(Math.random() * list.length), 1)[0]);
  return out.map((q) => ({ key: q.key, prog: 0, done: false }));
}
// Neue Aufgaben, wenn ein neuer Tag / eine neue Woche angefangen hat
export function refreshQuests() {
  const qs = save.quests;
  let changed = false;
  if (qs.day !== dayKey()) { qs.day = dayKey(); qs.daily = pick(DAILY, 3); qs.rerolled = false; changed = true; }
  if (qs.week !== weekKey()) { qs.week = weekKey(); qs.weekly = pick(WEEKLY, 1); changed = true; }
  if (changed) persist();
  return qs;
}
// Eine tägliche Aufgabe pro Tag austauschen
export function rerollQuest(i) {
  const qs = refreshQuests();
  if (qs.rerolled || !qs.daily[i] || qs.daily[i].done) return false;
  const [n] = pick(DAILY, 1, qs.daily.map((q) => q.key));
  if (!n) return false;
  qs.daily[i] = n; qs.rerolled = true; persist(); return true;
}
// Nach jedem Match: Fortschritt eintragen, fertige Aufgaben sofort belohnen → Liste der erledigten
export function progressQuests(m) {
  const qs = refreshQuests();
  const done = [];
  for (const q of [...qs.daily, ...qs.weekly]) {
    if (q.done) continue;
    const t = TPL[q.key];
    q.prog = Math.min(t.goal, q.prog + (t.count(m) || 0));
    if (q.prog >= t.goal) { q.done = true; save.crystals += t.reward; done.push({ text: t.text, reward: t.reward }); }
  }
  persist();
  return done;
}
export const questsOpen = () => { const qs = refreshQuests(); return [...qs.daily, ...qs.weekly].filter((q) => !q.done).length; };

// ---------------- Match-Ende: alles auf einmal ----------------
// m: { win, ranked, rift, creatureId, kills, assists, towers, bossA, bigItems, level }
export function finishMeta(m) {
  const c = CREATURES[m.creatureId];
  const full = { ...m, role: c?.role, element: c?.element };
  const rank = m.ranked ? rankResult(m.win) : null;
  const mastery = addMastery(m.creatureId, full);
  const quests = progressQuests(full);
  const ach = recordMatch(full); // Erfolge
  return { rank, mastery, quests, ach };
}

export const KADER = KADER_IDS;
