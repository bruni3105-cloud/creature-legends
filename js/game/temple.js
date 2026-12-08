// Dschungeltempel (Skizze des Nutzers 23.11.2026):
// - Tempel-Altar in der Mitte: ab Minute 3 alle 3 Minuten aktiv. Steht nur ein Team 5 s lang darauf,
//   bekommt das ganze Team den Tempelsegen (60 s: 8 % schneller, 1 % Leben pro Sekunde zurück)
// - Monsun: ab Minute 5 alle 5 Minuten 30 s Regen – alle gelten als „nass“ (Wasser-Kombos), Feuer macht 15 % weniger
//   Schaden, Pflanzen- und Wasser-Kreaturen sind 6 % schneller
import { ARENA } from '../data/config.js';
import { emit } from './state.js';

export const TEMPLE = {
  altar: { first: 180, every: 180, capture: 5, buff: 60, speed: 1.08, regen: 0.01 },
  monsoon: { first: 300, every: 300, dur: 30, announce: 10, fire: 0.85, speed: 1.06 },
};

export function setupTemple(state) {
  if (ARENA.altar) state.altar = { x: ARENA.altar.x, z: ARENA.altar.z, r: ARENA.altar.r, active: false, nextT: TEMPLE.altar.first, prog: { blue: 0, red: 0 }, told: false };
  if (ARENA.monsoon) state.monsoon = { nextT: TEMPLE.monsoon.first, endT: 0, on: false, told: false };
}

export const onAltar = (state, e) => !!state.altar && Math.hypot(e.x - state.altar.x, e.z - state.altar.z) < state.altar.r;

export function templeTick(state, dt) {
  const A = state.altar;
  if (A) {
    const C = TEMPLE.altar;
    if (!A.active) {
      if (!A.told && state.time >= A.nextT - 10) { A.told = true; emit(state, 'altarSoon', { in: 10 }); }
      if (state.time >= A.nextT) { A.active = true; A.prog.blue = A.prog.red = 0; emit(state, 'altarReady', { x: A.x, z: A.z }); }
    } else {
      const on = { blue: 0, red: 0 };
      for (const e of state.entities) if (e.kind === 'creature' && !e.dead && onAltar(state, e)) on[e.team]++;
      for (const t of ['blue', 'red']) {
        const o = t === 'blue' ? 'red' : 'blue';
        if (on[t] && !on[o]) A.prog[t] = Math.min(C.capture, A.prog[t] + dt);
        else if (!on[t]) A.prog[t] = Math.max(0, A.prog[t] - dt * 0.5); // niemand drauf: langsam zurück
        // umkämpft (beide drauf): Fortschritt bleibt stehen
        if (A.prog[t] >= C.capture) {
          A.active = false; A.told = false; A.nextT = state.time + C.every; A.owner = t; A.prog.blue = A.prog.red = 0;
          for (const e of state.entities) if (e.kind === 'creature' && e.team === t) e.templeT = state.time + C.buff;
          emit(state, 'altarTaken', { team: t, x: A.x, z: A.z });
          break;
        }
      }
    }
    // Tempelsegen: Leben zurück
    for (const e of state.entities) if (e.kind === 'creature' && !e.dead && e.templeT > state.time && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * C.regen * dt);
  }
  const W = state.monsoon;
  if (W) {
    const C = TEMPLE.monsoon;
    if (!W.on) {
      if (!W.told && state.time >= W.nextT - C.announce) { W.told = true; emit(state, 'monsoonSoon', { in: C.announce }); }
      if (state.time >= W.nextT) { W.on = true; W.endT = state.time + C.dur; emit(state, 'monsoonStart', { dur: C.dur }); }
    } else if (state.time >= W.endT) { W.on = false; W.told = false; W.nextT = state.time + C.every - C.dur; emit(state, 'monsoonEnd', {}); }
  }
}

// Tempo-Faktor (für sim.speedOf)
export function templeSpeed(state, e) {
  let f = 1;
  if (e.templeT > state.time) f *= TEMPLE.altar.speed;
  if (state.monsoon?.on && (e.def?.element === 'P' || e.def?.element === 'W')) f *= TEMPLE.monsoon.speed;
  return f;
}
