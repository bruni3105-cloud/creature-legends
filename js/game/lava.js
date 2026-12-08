// Vulkan-Krater: Lava-Becken (Entscheidung des Nutzers 23.11.: „Ausbrüche“ statt 6 % pro Sekunde)
// - Durchlaufen kostet nur wenig (leichtes Brennen)
// - Alle ~20 s bricht ein Becken aus: erst Warnkreis, dann großer Treffer + Wegschleudern
import { ARENA } from '../data/config.js';
import { emit } from './state.js';
import { applyDamage, knockback, setStatus } from './combat.js';

export const LAVA = {
  burn: 0.015,      // im Becken: 1,5 % der Leben pro Sekunde …
  tick: 0.5,        // … in Schritten von 0,5 s (eine Zahl statt Zahlenregen)
  first: 25,        // erste Ausbrüche ab Sekunde 25
  every: [17, 25],  // danach je Becken alle 17–25 s
  warn: 1.6,        // so lange leuchtet der Warnkreis vorher
  extra: 2.4,       // Ausbruch reicht so weit über den Beckenrand hinaus
  dmg: 0.16,        // Treffer: 16 % der Leben …
  dmgFlat: 40,      // … plus 40
  push: 7,          // Wegschleudern
};

// Glutkrater: Lava-Regen (Wunsch des Nutzers 23.11.) – alle 5 Minuten 30 Sekunden lang fallen Lavabrocken auf die Karte
export const RAIN = {
  first: 300,       // erster Regen ab Minute 5 …
  every: 300,       // … danach alle 5 Minuten
  dur: 30,          // 30 Sekunden lang
  announce: 10,     // 10 s vorher Warnung
  gap: [0.35, 0.6], // alle 0,35–0,6 s ein neuer Brocken
  warn: 1.5,        // Warnkreis am Boden, solange der Brocken fällt
  r: 2.2,           // Einschlag-Radius
  dmg: 0.08,        // Treffer: 8 % der Leben …
  dmgFlat: 30,      // … plus 30
  near: 0.45,       // so oft zielt ein Brocken in die Nähe einer Kreatur (sonst irgendwo auf der Karte)
};

// Liegt der Punkt im Becken (Ellipse)?
export const inPool = (p, x, z, pad = 0) => ((x - p.x) / (p.rx + pad)) ** 2 + ((z - p.z) / (p.rz + pad)) ** 2 < 1;

export function setupLava(state) {
  if (!ARENA.lava) return;
  // versetzt starten, damit nicht alle gleichzeitig ausbrechen
  if (ARENA.lavaRain) state.lavaRain = { nextT: RAIN.first, endT: 0, on: false, spawnT: 0, told: false, rocks: [] };
  state.lavaPools = ARENA.ponds.filter((p) => p.lava).map((p, i) => ({ i, x: p.x, z: p.z, rx: p.rx, rz: p.rz, nextT: LAVA.first + ((i * 7.3) % 20), warnT: 0 }));
}

// Freier Punkt auf der Karte (nicht im Krater, nicht in einer Wand, nicht in der Basis)
function rainSpot(state) {
  const R = (lo, hi) => lo + Math.random() * (hi - lo);
  const cs = state.entities.filter((e) => e.kind === 'creature' && !e.dead);
  for (let k = 0; k < 12; k++) {
    let x, z;
    if (cs.length && Math.random() < RAIN.near) { const c = cs[Math.floor(Math.random() * cs.length)]; x = c.x + R(-5, 5); z = c.z + R(-5, 5); }
    else { x = R(-ARENA.hx + 3, ARENA.hx - 3); z = R(-ARENA.hz + 3, ARENA.hz - 3); }
    if (Math.abs(x) > ARENA.hx - 2 || Math.abs(z) > ARENA.hz - 2) continue;
    if ((ARENA.obstacles || []).some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.5)) continue;
    if (Object.values(ARENA.spawns).some((sp) => Math.hypot(sp.x - x, sp.z - z) < 11)) continue; // Basis bleibt sicher
    return { x, z };
  }
  return null;
}

function rainTick(state, dt) {
  const L = state.lavaRain;
  if (!L) return;
  if (!L.on) {
    if (!L.told && state.time >= L.nextT - RAIN.announce) { L.told = true; emit(state, 'lavaRainSoon', { in: RAIN.announce }); }
    if (state.time >= L.nextT) { L.on = true; L.endT = state.time + RAIN.dur; L.spawnT = 0; emit(state, 'lavaRainStart', { dur: RAIN.dur }); }
  } else {
    L.spawnT -= dt;
    if (L.spawnT <= 0 && state.time < L.endT) {
      L.spawnT = RAIN.gap[0] + Math.random() * (RAIN.gap[1] - RAIN.gap[0]);
      const p = rainSpot(state);
      if (p) { L.rocks.push({ x: p.x, z: p.z, hitT: state.time + RAIN.warn }); emit(state, 'rockWarn', { x: p.x, z: p.z, r: RAIN.r, dur: RAIN.warn }); }
    }
    if (state.time >= L.endT && !L.rocks.length) { L.on = false; L.told = false; L.nextT = state.time + RAIN.every - RAIN.dur; emit(state, 'lavaRainEnd', {}); }
  }
  // Einschläge
  for (let i = L.rocks.length - 1; i >= 0; i--) {
    const k = L.rocks[i];
    if (state.time < k.hitT) continue;
    L.rocks.splice(i, 1);
    emit(state, 'rockHit', { x: k.x, z: k.z, r: RAIN.r });
    for (const e of state.entities) {
      if (e.dead || e.structure || e.boss || e.invulT > 0 || e.ghostT > 0) continue;
      if (!(e.kind === 'creature' || e.minion || e.kind === 'monster')) continue;
      if (Math.hypot(e.x - k.x, e.z - k.z) > RAIN.r + (e.stats?.radius || 0.5)) continue;
      applyDamage(state, null, e, Math.round(e.maxHp * RAIN.dmg + RAIN.dmgFlat) * homeLava(e), { lava: true });
      if (e.dead) continue;
      knockback(e, k, 3);
      if (e.kind === 'creature') setStatus(state, e, null, 'burn', 1.5);
    }
  }
}

// Heimvorteil (Wunsch des Nutzers 23.11.): Feuer-Kreaturen nehmen auf dem Glutkrater nur halben Lava-Schaden
export const homeLava = (e) => (ARENA.home?.[e.def?.element]?.lava ?? 1);

export function lavaTick(state, dt) {
  rainTick(state, dt);
  const pools = state.lavaPools;
  if (!pools) return;
  const R = (lo, hi) => lo + Math.random() * (hi - lo);
  for (const p of pools) {
    if (p.warnT > 0) {
      p.warnT -= dt;
      if (p.warnT <= 0) erupt(state, p);
    } else if (state.time >= p.nextT) {
      p.warnT = LAVA.warn;
      p.nextT = state.time + LAVA.warn + R(LAVA.every[0], LAVA.every[1]);
      emit(state, 'lavaWarn', { pool: p.i, x: p.x, z: p.z, r: Math.max(p.rx, p.rz) + LAVA.extra, dur: LAVA.warn });
    }
  }
  // leichtes Brennen beim Durchlaufen
  for (const e of state.entities) {
    if (e.kind !== 'creature' || e.dead) continue;
    const inside = !(e.ghostT > 0) && !(e.invulT > 0) && pools.some((p) => inPool(p, e.x, e.z));
    if (!inside) { e.lavaT = LAVA.tick; continue; } // beim Betreten gleich ein Hinweis
    e.lavaT = (e.lavaT ?? LAVA.tick) + dt;
    if (e.lavaT >= LAVA.tick) {
      e.lavaT = 0;
      emit(state, 'lava', { id: e.id, x: e.x, z: e.z });
      applyDamage(state, null, e, Math.max(1, Math.round(e.maxHp * LAVA.burn * LAVA.tick * homeLava(e))), { dot: true, lava: true });
    }
  }
}

function erupt(state, p) {
  const r = Math.max(p.rx, p.rz) + LAVA.extra;
  emit(state, 'lavaErupt', { pool: p.i, x: p.x, z: p.z, r });
  for (const e of state.entities) {
    if (e.kind !== 'creature' || e.dead || e.ghostT > 0 || e.invulT > 0) continue;
    if (Math.hypot(e.x - p.x, e.z - p.z) > r + (e.stats?.radius || 0.5)) continue;
    applyDamage(state, null, e, Math.round((e.maxHp * LAVA.dmg + LAVA.dmgFlat) * homeLava(e)), { lava: true });
    if (e.dead) continue;
    knockback(e, p, LAVA.push);
    setStatus(state, e, null, 'burn', 2);
  }
}

// Für die KI: Steht der Punkt in einem gleich ausbrechenden Becken? (dann weg da)
export function eruptingAt(state, x, z, pad = 1) {
  for (const p of state.lavaPools || []) {
    if (p.warnT > 0 && Math.hypot(x - p.x, z - p.z) < Math.max(p.rx, p.rz) + LAVA.extra + pad) return p;
  }
  for (const k of state.lavaRain?.rocks || []) { // fallender Lavabrocken
    if (Math.hypot(x - k.x, z - k.z) < RAIN.r + pad) return { x: k.x, z: k.z, rx: RAIN.r - LAVA.extra + 0.5, rz: RAIN.r - LAVA.extra + 0.5 };
  }
  return null;
}
