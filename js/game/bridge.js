// Brücken-Arena: Heilpakete auf der Brücke (an der Basis heilt man hier nicht).
import { ARENA } from '../data/config.js';
import { emit } from './state.js';

export const PACK = {
  first: 20,      // ab Sekunde 20 liegen die Pakete aus
  respawn: 40,    // nach dem Aufsammeln 40 s später wieder da
  heal: 0.2,      // heilt 20 % der maximalen Leben …
  healFlat: 25,   // … plus 25
  radius: 1.3,    // so nah muss man drüberlaufen
};

export function setupBridge(state) {
  state.packs = (ARENA.healPacks || []).map((p, i) => ({ id: i, x: p.x, z: p.z, nextT: PACK.first }));
}

export const packReady = (state, p) => state.time >= p.nextT;

export function bridgeTick(state) {
  if (!state.packs) return;
  for (const p of state.packs) {
    if (!packReady(state, p)) continue;
    for (const e of state.entities) {
      if (e.kind !== 'creature' || e.dead || e.hp >= e.maxHp) continue; // mit vollem Leben läuft man einfach drüber
      if (Math.hypot(e.x - p.x, e.z - p.z) > PACK.radius + (e.stats?.radius || 0.5)) continue;
      const before = e.hp;
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * PACK.heal + PACK.healFlat);
      p.nextT = state.time + PACK.respawn;
      emit(state, 'heal', { id: e.id, amount: Math.round(e.hp - before) });
      emit(state, 'packTaken', { pack: p.id, id: e.id, x: p.x, z: p.z });
      break;
    }
  }
}
