// Erfahrung, Levelaufstieg und Entwicklung.
import { CONFIG } from '../data/config.js';
import { emit, recalcStats } from './state.js';

// Klassisch (Smaragd-Riss): langsameres Leveln (Wunsch des Nutzers 19.11.: „nach 1:30 schon Level 5“).
// Ziel: Level 2 nach ~1:30, Level 4 (1. Entwicklung) nach ~4 Min, Level 9 nach ~10 Min, Level 15 nach ~20 Min.
const riftNeed = (L) => 300 + 45 * (L - 1);
const need = (e, L) => (e.riftXp ? riftNeed(L) : CONFIG.xpForLevel(L));

export function addXp(state, e, amount) {
  if (!e || amount <= 0 || (e.kind && e.kind !== 'creature')) return;
  amount *= (state.xpMul || 1) * (e.bonusMul || 1); // 3v3-Karte: schneller leveln; Rangliste: Gegner-KI bekommt ab Platin etwas mehr
  if (e.level >= CONFIG.maxLevel) { e.xp = 0; return; }
  e.riftXp = !!state.rift && !state.bridge; // Brücken-Arena: schnelles Leveln (kurze Matches)
  e.xp += amount;
  while (e.level < CONFIG.maxLevel && e.xp >= need(e, e.level)) {
    e.xp -= need(e, e.level);
    levelUp(state, e);
  }
  if (e.level >= CONFIG.maxLevel) e.xp = 0;
}

export function levelUp(state, e) {
  e.level++;
  recalcStats(e);
  emit(state, 'levelUp', { id: e.id, level: e.level });
  if (CONFIG.evolveLevels.includes(e.level) && e.stage < e.def.stages.length - 1) {
    evolve(state, e);
  }
}

export function evolve(state, e) {
  const hpFrac = e.hp / e.maxHp;
  e.stage++;
  if (e.def.kits) e.kit = e.def.kits[e.stage]; // neue Attacken-Varianten der Entwicklungsstufe
  recalcStats(e);
  e.hp = Math.min(e.maxHp, e.hp + e.maxHp * (0.25 + (1 - hpFrac) * 0.1)); // Heilung als Belohnung (25–35 % der Lebenspunkte)
  e.invulT = Math.max(e.invulT, 1.0);                       // kurz unverwundbar während der Verwandlung
  e.castLockT = Math.max(e.castLockT, 0.9);
  emit(state, 'evolve', { id: e.id, stage: e.stage });
}

export function xpProgress(e) {
  if (e.level >= CONFIG.maxLevel) return 1;
  return e.xp / need(e, e.level);
}
