// Sturmarchipel (Skizze des Nutzers 23.11.2026):
// - 4 Sturm-Schreine (je einer pro Dschungel): Wer ihn berührt, bekommt 30 s einen zufälligen Sturm-Bonus
//   (Sturmtempo +15 % schneller · Sturmschild 15 % der Leben als Schild · Sturmhaut −15 % Schaden). Danach 90 s Pause
// - Sturm-Monument in der Mitte: ab Minute 6 erscheint der Sturmwächter (alle 4 Min nach dem Sieg wieder).
//   Wer ihn besiegt, bekommt fürs ganze Team die Sturmmacht: 90 s lang +10 % Schaden und +10 % Tempo
import { ARENA } from '../data/config.js';
import { emit } from './state.js';

export const ARCHI = {
  shrine: { first: 45, every: 90, r: 1.5, dur: 30, speed: 1.15, shield: 0.15, armor: 0.85 },
  monument: { first: 360, every: 240, buff: 90, pow: 1.1, speed: 1.1 },
};
const KINDS = ['speed', 'shield', 'armor'];

export function setupArchipel(state) {
  if (ARENA.shrines) state.shrines = ARENA.shrines.map((p) => ({ ...p, readyT: ARCHI.shrine.first }));
  if (ARENA.monument) state.monument = { x: ARENA.monument.x, z: ARENA.monument.z, nextT: ARCHI.monument.first, entityId: null, told: false };
}

export const shrineReady = (state, s) => state.time >= s.readyT;

export function archipelTick(state, dt, makeWild, revive) {
  for (const s of state.shrines || []) {
    if (!shrineReady(state, s)) continue;
    const e = state.entities.find((o) => o.kind === 'creature' && !o.dead && Math.hypot(o.x - s.x, o.z - s.z) < ARCHI.shrine.r + (o.stats?.radius || 0.5));
    if (!e) continue;
    const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
    const C = ARCHI.shrine;
    if (kind === 'speed') e.shrineSpdT = state.time + C.dur;
    else if (kind === 'armor') e.shrineArmT = state.time + C.dur;
    else { e.shieldHp = Math.max(e.shieldHp || 0, Math.round(e.maxHp * C.shield)); e.shieldT = Math.max(e.shieldT || 0, C.dur); emit(state, 'shield', { id: e.id, amount: Math.round(e.maxHp * C.shield) }); }
    s.readyT = state.time + C.every;
    emit(state, 'shrine', { id: e.id, kind, x: s.x, z: s.z, shrine: s.id });
  }
  const M = state.monument;
  if (M) {
    const C = ARCHI.monument;
    const alive = M.entityId && state.entities.some((o) => o.id === M.entityId && !o.dead);
    if (!alive && M.nextT >= 0) {
      if (!M.told && state.time >= M.nextT - 15) { M.told = true; emit(state, 'monumentSoon', { in: 15 }); }
      if (state.time >= M.nextT) {
        const old = M.entityId && state.entities.find((o) => o.id === M.entityId);
        if (old) { revive(state, old); old.x = old.px = M.x; old.z = old.pz = M.z; } // wiederbeleben (gleiche Figur)
        else M.entityId = makeWild(state, 'monument', M.x, M.z, 'neutral', { immobile: true }).id;
        M.nextT = -1; M.told = false;
        emit(state, 'monumentSpawn', { x: M.x, z: M.z });
      }
    }
  }
}

// Sturmwächter besiegt (aus jungle.onJungleDeath)
export function onMonumentDeath(state, e, team) {
  const M = state.monument, C = ARCHI.monument;
  if (M) M.nextT = state.time + C.every;
  if (team) for (const c of state.entities) if (c.kind === 'creature' && c.team === team) c.stormT = state.time + C.buff;
  emit(state, 'monumentTaken', { team, x: e.x, z: e.z });
}

export function archipelSpeed(state, e) {
  let f = 1;
  if (e.shrineSpdT > state.time) f *= ARCHI.shrine.speed;
  if (e.stormT > state.time) f *= ARCHI.monument.speed;
  return f;
}
