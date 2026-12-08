// Kristallwüste (Skizze des Nutzers 23.11.2026):
// - Treibsand im trockenen Fluss: macht langsam (Boden-Kreaturen nicht – Heimvorteil)
// - Kristallhöhlen: kurz im Höhleneingang stehen bleiben → am anderen Ende wieder heraus (wie ein Tunnel)
// - Sandsturm: ab Minute 4 alle 5 Minuten 30 s lang – man sieht nur noch ganz nah (Nebel), Gegner verschwinden von der Minikarte
import { ARENA } from '../data/config.js';
import { emit } from './state.js';
import { inPool } from './lava.js';
import { setSightCap } from './vision.js';

export const DESERT = {
  sandSlow: 0.72,   // im Treibsand 28 % langsamer
  caveR: 1.3,       // Höhleneingang (Radius)
  caveTime: 0.8,    // so lange still stehen, dann geht es durch die Höhle
  caveCd: 8,        // danach 8 s keine Höhle (kein Hin-und-her)
  storm: { first: 240, every: 300, dur: 30, announce: 10, sight: 6 },
};

export function setupDesert(state) {
  setSightCap(Infinity);
  if (ARENA.caves) state.caves = ARENA.caves.map((c) => ({ ...c }));
  if (ARENA.sandstorm) state.storm = { nextT: DESERT.storm.first, endT: 0, on: false, told: false };
}

// Welcher Höhleneingang liegt hier? → { cave, from, to }
export function caveAt(state, x, z, pad = 0) {
  for (const c of state.caves || []) {
    if (Math.hypot(x - c.a.x, z - c.a.z) < DESERT.caveR + pad) return { cave: c, from: c.a, to: c.b };
    if (Math.hypot(x - c.b.x, z - c.b.z) < DESERT.caveR + pad) return { cave: c, from: c.b, to: c.a };
  }
  return null;
}

export function desertTick(state, dt) {
  // Treibsand
  const sand = (ARENA.ponds || []).filter((p) => p.sand);
  if (sand.length) for (const e of state.entities) {
    if (e.kind !== 'creature' || e.dead) continue;
    const immune = ARENA.home?.[e.def.element]?.sand === 0;
    const inside = !immune && !(e.ghostT > 0) && sand.some((p) => inPool(p, e.x, e.z));
    if (inside && !e.inSand) emit(state, 'sand', { id: e.id });
    e.inSand = inside;
    e.sandT = inside ? 0.15 : 0;
  }
  // Kristallhöhlen
  if (state.caves) for (const e of state.entities) {
    if (e.kind !== 'creature' || e.dead || (e.controller === 'ai' && !e.wantCave)) continue; // KI nur, wenn sie die Höhle als Abkürzung gewählt hat (08.12.) – sonst würde sie mitten im Kampf verschwinden
    const moved = Math.hypot(e.x - (e.caveX ?? e.x), e.z - (e.caveZ ?? e.z)) > 0.03;
    e.caveX = e.x; e.caveZ = e.z;
    const here = state.time >= (e.caveCdT || 0) ? caveAt(state, e.x, e.z) : null;
    const busy = e.status.stun > 0 || e.status.root > 0 || e.recallT > 0 || e.dash || e.revealT > 0 || e.castLockT > 0; // wer gerade angreift, geht nicht in die Höhle
    if (!here || moved || busy || (e.lastHitT || -9) > (e.caveStart ?? 1e9)) {
      if (e.caveT > 0) emit(state, 'caveCancel', { id: e.id });
      e.caveT = 0; e.caveStart = undefined; continue;
    }
    if (!e.caveT) { e.caveStart = state.time; emit(state, 'caveStart', { id: e.id, x: here.from.x, z: here.from.z, dur: DESERT.caveTime }); }
    e.caveT = (e.caveT || 0) + dt;
    if (e.caveT >= DESERT.caveTime) {
      // am anderen Ende heraus, ein Stück aus dem Eingang heraus (Richtung Kartenmitte)
      const t = here.to, l = Math.hypot(t.x, t.z) || 1;
      const ox = -t.x / l * 1.6, oz = -t.z / l * 1.6;
      emit(state, 'caveJump', { id: e.id, fx: here.from.x, fz: here.from.z, tx: t.x + ox, tz: t.z + oz });
      e.x = e.px = t.x + ox; e.z = e.pz = t.z + oz; e.kx = e.kz = 0;
      e.move = { mode: null, x: 0, z: 0, target: null };
      e.caveT = 0; e.caveStart = undefined; e.caveCdT = state.time + DESERT.caveCd; e.caveX = e.x; e.caveZ = e.z; e.wantCave = false;
    }
  }
  // Sandsturm
  const S = state.storm;
  if (S) {
    const C = DESERT.storm;
    if (!S.on) {
      if (!S.told && state.time >= S.nextT - C.announce) { S.told = true; emit(state, 'stormSoon', { in: C.announce }); }
      if (state.time >= S.nextT) { S.on = true; S.endT = state.time + C.dur; setSightCap(C.sight); emit(state, 'stormStart', { dur: C.dur }); }
    } else if (state.time >= S.endT) {
      S.on = false; S.told = false; S.nextT = state.time + C.every - C.dur; setSightCap(Infinity); emit(state, 'stormEnd', {});
    }
  }
}
