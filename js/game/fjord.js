// Frostfjord (Skizze des Nutzers 23.11.2026):
// - Glatteis auf dem vereisten Fjord: 20 % schneller, aber Wegstoßen wirkt 1,8× so weit (Eis-Kreaturen: noch schneller)
// - Lawinen: ab Minute 4 alle 4 Minuten donnern 4 Lawinen nacheinander über Top- und Bot-Lane (Schneekamm).
//   2,5 s Warnstreifen, dann Schaden, Wegschleudern und kurz betäubt – trifft Kreaturen und Minions
import { ARENA } from '../data/config.js';
import { emit } from './state.js';
import { inPool } from './lava.js';
import { applyDamage, knockback, setStatus } from './combat.js';

export const FJORD = {
  iceSpeed: 1.2, iceKb: 1.8,
  aval: { first: 240, every: 240, count: 4, gap: 5, warn: 2.5, len: 11, wide: 4.2, dmg: 0.12, dmgFlat: 40, push: 6, stun: 0.6 },
};

export function setupFjord(state) {
  if (ARENA.avalanche) state.aval = { nextT: FJORD.aval.first, left: 0, nextOne: 0, told: false, zones: [] };
}

// Lawinen-Streifen quer über eine Lane (zwischen den Außentürmen)
function avalSpot(state) {
  const laneName = Math.random() < 0.5 ? 'top' : 'bot';
  const path = ARENA.lanes[laneName];
  let total = 0; const seg = [];
  for (let i = 0; i < path.length - 1; i++) { const l = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); seg.push(l); total += l; }
  let d = (0.3 + Math.random() * 0.4) * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i]) {
      const a = path[i], b = path[i + 1], k = d / seg[i];
      const x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k;
      const dx = (b[0] - a[0]) / seg[i], dz = (b[1] - a[1]) / seg[i];
      // quer zur Lane, vom Kartenrand (Hang) zur Mitte hin
      let nx = -dz, nz = dx;
      if (nx * x + nz * z > 0) { nx = -nx; nz = -nz; }
      return { x, z, nx, nz, lane: laneName };
    }
    d -= seg[i];
  }
  return null;
}

// Liegt (x, z) im Lawinen-Streifen?
export const inAval = (a, x, z, pad = 0) => {
  const rx = x - a.x, rz = z - a.z;
  const across = rx * a.nx + rz * a.nz, along = rx * -a.nz + rz * a.nx;
  return Math.abs(across) < FJORD.aval.len / 2 + pad && Math.abs(along) < FJORD.aval.wide / 2 + pad;
};

export function fjordTick(state, dt) {
  // Glatteis
  const ice = (ARENA.ponds || []).filter((p) => p.ice);
  if (ice.length) for (const e of state.entities) {
    if (e.dead || e.structure || e.immobile) continue;
    const on = !(e.ghostT > 0) && ice.some((p) => inPool(p, e.x, e.z));
    if (on && !e.onIce && e.kind === 'creature') emit(state, 'ice', { id: e.id });
    e.onIce = on;
  }
  const A = state.aval;
  if (!A) return;
  const C = FJORD.aval;
  if (!A.left) {
    if (!A.told && state.time >= A.nextT - 10) { A.told = true; emit(state, 'avalSoon', { in: 10 }); }
    if (state.time >= A.nextT) { A.left = C.count; A.nextOne = state.time; emit(state, 'avalStart', {}); }
  } else if (state.time >= A.nextOne) {
    const p = avalSpot(state);
    if (p) { A.zones.push({ ...p, hitT: state.time + C.warn }); emit(state, 'avalWarn', { ...p, len: C.len, wide: C.wide, dur: C.warn }); }
    A.left--; A.nextOne = state.time + C.gap;
    if (!A.left) { A.told = false; A.nextT = state.time + C.every; }
  }
  for (let i = A.zones.length - 1; i >= 0; i--) {
    const z = A.zones[i];
    if (state.time < z.hitT) continue;
    A.zones.splice(i, 1);
    emit(state, 'avalHit', { x: z.x, z: z.z, nx: z.nx, nz: z.nz, len: C.len, wide: C.wide });
    for (const e of state.entities) {
      if (e.dead || e.structure || e.boss || e.invulT > 0 || e.ghostT > 0) continue;
      if (!(e.kind === 'creature' || e.minion)) continue;
      if (!inAval(z, e.x, e.z, e.stats?.radius || 0.4)) continue;
      applyDamage(state, null, e, Math.round(e.maxHp * C.dmg + C.dmgFlat), {});
      if (e.dead) continue;
      knockback(e, { x: e.x - z.nx, z: e.z - z.nz }, C.push); // in Rollrichtung (vom Hang weg)
      if (e.kind === 'creature') setStatus(state, e, null, 'stun', C.stun);
    }
  }
}

// Für die KI: gleich kommt eine Lawine → weg da (als Kreis genähert)
export function avalAt(state, x, z) {
  for (const a of state.aval?.zones || []) if (inAval(a, x, z, 1.2)) return { x: a.x, z: a.z, rx: 2, rz: 2 };
  return null;
}

export function fjordSpeed(state, e) {
  if (!e.onIce) return 1;
  return FJORD.iceSpeed * (ARENA.home?.[e.def?.element]?.ice ? 1.1 : 1); // Eis-Kreaturen gleiten noch besser
}
