// Lane-Kampf: Türme, Nexus und Minion-Wellen (wie in LoL, vereinfacht).
// Läuft wie alles andere ohne Grafik in der Spiellogik.
import { ARENA, CONFIG } from '../data/config.js';
import { canSee } from './vision.js';
import { emit, newId, freshStatus } from './state.js';
import { hit } from './combat.js';
import { addXp } from './progression.js';
import { jungleTick, onJungleDeath } from './jungle.js';

// Werte der Lane-Einheiten (NEU). Leben hier auf 100er-Basis; im Spiel × CONFIG.hpScale (wie Schaden)
// Turm-Reichweite der aktuellen Karte (Smaragd-Riss: 9,5 m, damit zwischen den Türmen freie Zonen bleiben)
export const towerRange = () => ARENA.towerRange || UNITS.tower.range;
export const UNITS = {
  melee: { name: 'Wächterling', hp: 42, speed: 3.4, radius: 0.42, range: 1.5, dmg: 5, cd: 1.05, windup: 0.28, aggro: 6, xp: 18 },
  ranged: { name: 'Funkling', hp: 30, speed: 3.4, radius: 0.38, range: 6.0, dmg: 5, cd: 1.5, windup: 0.32, aggro: 7, xp: 16, projSpeed: 10 },
  tower: { name: 'Turm', hp: 560, radius: 1.15, range: 11.8, minionRange: 8, dmg: 13, minionDmg: 22, cd: 1.15, xp: 70 }, // Reichweite je Karte: towerRange() (Smaragd-Riss 9,5 m seit 19.11.). Türme nehmen nur Schaden von Angreifern IN ihrer Reichweite (combat.js)
  nexus: { name: 'Nexus', hp: 650, radius: 1.8, range: 0, xp: 0 },
  // 23.11.: Inhibitoren (Wunsch des Nutzers) und Super-Minions, die nach einem gefallenen Inhibitor kommen
  inhib: { name: 'Inhibitor', hp: 440, radius: 1.35, range: 0, xp: 50, respawn: 240 },
  super: { name: 'Riesenwächter', hp: 170, speed: 3.1, radius: 0.62, range: 1.9, dmg: 15, cd: 1.15, windup: 0.32, aggro: 7, xp: 45 },
};
export const LANE = {
  firstWave: 3,        // Sekunden bis zur ersten Welle
  waveEvery: 26,       // Sekunden zwischen den Wellen
  wave: ['melee', 'melee', 'melee', 'ranged', 'ranged'],
  maxMinions: 34,
  riftWave: ['melee', 'melee', 'ranged'], // 3v3-Karte: 3 Minions pro Lane und Welle (weniger Einheiten fürs Handy)
  riftWave5: ['melee', 'melee', 'ranged', 'ranged'], // 5v5: 4 Minions pro Welle
  riftMax: 72, // (23.11.: Glutkrater hat 4 Lanes)
  growEvery: 240,      // alle 4 Minuten werden neue Minions stärker …
  growBy: 0.12,        // … um 12 % (Leben und Schaden)
  shareXp: 8,          // Erfahrung für Kreaturen in der Nähe, wenn ein Minion fällt
  shareRange: 9,
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const enemyTeam = (t) => (t === 'blue' ? 'red' : 'blue');

function makeUnit(state, kind, team, x, z, extra = {}, mul = 1) {
  const u = UNITS[kind];
  const structure = kind === 'tower' || kind === 'nexus' || kind === 'inhib';
  const e = {
    id: newId(state), kind, team, controller: 'lane', creatureId: null,
    def: {
      id: kind, key: kind, name: u.name, element: 'N', role: structure ? 'STRUCT' : 'MINION', talent: { id: 'none' },
      kit: { A: { range: kind === 'tower' ? towerRange() : u.range, speed: u.projSpeed || 99, cd: u.cd } }, look: { plan: kind },
      stages: [{ scale: 1, power: 1, tough: 1, speed: 1, area: 1, ability: 1, finisher: 1, label: u.name }],
    },
    x, z, px: x, pz: z, facing: team === 'blue' ? 0 : Math.PI, kx: 0, kz: 0,
    hp: u.hp * CONFIG.hpScale * mul, maxHp: u.hp * CONFIG.hpScale * mul, level: 1, xp: 0, stage: 0, dead: false, respawnT: 0,
    cds: { A: 0, Q: 0, W: 0, E: 0, R: 0 }, status: freshStatus(), dotBy: {}, buffs: { speed: 0, speedMul: 1 },
    blockT: 0, parryT: 0, invulT: 0, castLockT: 0, noclipT: 0, dash: null,
    move: { mode: null, x: 0, z: 0, target: null }, nextHitMul: 1, lastHitT: -99, moving: false, tl: {}, kills: 0, deaths: 0,
    stats: { power: mul, tough: 1, speed: u.speed || 0, radius: u.radius },
    immobile: structure, structure, minion: !structure,
    siege: !structure && state.rift ? 1.8 : 0, // große Karte: Minions machen 1,8-fachen Schaden an Türmen (sonst fällt lange kein Turm)
    atkT: 0, windT: 0, thinkT: 0, targetId: null, heat: 0,
    ...extra,
  };
  e.kit = e.def.kit;
  state.entities.push(e);
  emit(state, 'spawn', { id: e.id });
  return e;
}

// Bauwerk erst angreifbar, wenn das davorliegende zerstört ist.
// needs: ein Schlüssel oder eine Liste; needMode 'any' = eines davon zerstört reicht, 'all' = alle müssen zerstört sein
export function isProtected(state, e) {
  if (!e.needs) return false;
  const alive = (k) => state.entities.some((o) => o.key === k && !o.dead);
  if (!Array.isArray(e.needs)) return alive(e.needs);
  return e.needMode === 'all' ? e.needs.some(alive) : e.needs.every(alive);
}

export function setupLane(state) {
  state.lane = { waveT: ARENA.firstWave ?? LANE.firstWave, wave: 0 };
  state.bolts = [];
  for (const s of ARENA.structures || []) {
    const u = makeUnit(state, s.kind, s.team, s.x, s.z, { key: s.key, needs: s.needs, needMode: s.needMode, laneName: s.lane }, s.kind === 'tower' ? ARENA.towerMul || 1 : 1);
    if (u) u.stats.power = 0.8; // deutlich weniger Leben, Schaden nur etwas weniger
  }
}

// Minions der 3v3-Karte: laufen ihre Lane über Wegpunkte entlang
function spawnRiftWave(state) {
  const count = state.entities.filter((e) => e.minion && !e.dead).length;
  if (count > LANE.riftMax) return;
  for (const team of ['blue', 'red']) {
    const nx = state.entities.find((e) => e.kind === 'nexus' && e.team === team);
    if (!nx || nx.dead) continue;
    const buffed = (state.buffs?.[team] || 0) > state.time; // Boss-B-Bonus: stärkere Minions
    const mul = (1 + LANE.growBy * Math.floor(state.time / LANE.growEvery)) * (buffed ? 1.4 : 1);
    for (const [laneName, lane] of Object.entries(ARENA.lanes)) {
      const path = team === 'blue' ? lane : [...lane].reverse();
      const a = path[0], b = path[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
      // gegnerischer Inhibitor auf dieser Lane gefallen → ein Super-Minion vorneweg
      const enemyInhib = state.entities.find((o) => o.kind === 'inhib' && o.team !== team && o.laneName === (laneName === 'mid2' ? 'mid' : laneName)); // Glutkrater: Mid-Inhibitor gilt für Nord und Süd
      const wave = [...(enemyInhib?.dead ? ['super'] : []), ...(state.teamSize === 5 ? LANE.riftWave5 : LANE.riftWave)];
      wave.forEach((kind, i) => {
        const back = kind === 'super' ? 4.4 : kind === 'melee' ? 3.2 : 1.8, side = kind === 'super' ? 0 : (i - 1) * 0.9;
        const x = a[0] + dx * back - dz * side, z = a[1] + dz * back + dx * side;
        makeUnit(state, kind, team, x, z, { path, wp: 1, laneOff: side * 0.6, laneName, spawnT: state.time, buffed }, mul);
      });
    }
  }
}

function spawnWave(state) {
  state.lane.wave++;
  if (ARENA.lanes) { spawnRiftWave(state); emit(state, 'wave', { n: state.lane.wave }); return; }
  const count = state.entities.filter((e) => e.minion && !e.dead).length;
  if (count > LANE.maxMinions) return;
  for (const team of ['blue', 'red']) {
    const nx = state.entities.find((e) => e.kind === 'nexus' && e.team === team);
    if (!nx || nx.dead) continue;
    const dir = team === 'blue' ? 1 : -1;
    LANE.wave.forEach((kind, i) => {
      const row = kind === 'melee' ? 0 : 1;
      const x = nx.x + dir * (3 - row * 1.4), z = (i % 3 - 1) * 1.1 + (row ? 0.55 : 0);
      makeUnit(state, kind, team, x, z, { laneZ: z * 0.8, spawnT: state.time });
    });
  }
  emit(state, 'wave', { n: state.lane.wave });
}

// Wer hat kürzlich eine verbündete Kreatur angegriffen? (Türme und Minions nehmen ihn dann ins Visier)
const champAggro = (state, o) => o.kind === 'creature' && state.time - (o.hurtChampT ?? -99) < 2.5;

function validTarget(state, me, t, range) {
  return t && !t.dead && t.team !== me.team && t.team !== 'neutral' && canSee(me, t) && dist(me, t) <= range + t.stats.radius && !(t.structure && isProtected(state, t));
}

function pickTarget(state, me, range) {
  let best = null, bestScore = -Infinity;
  for (const o of state.entities) {
    if (o.dead || o.team === me.team || o.team === 'neutral' || !canSee(me, o)) continue; // Dschungel-Monster lassen Minions und Türme in Ruhe
    if (o.structure && isProtected(state, o)) continue;
    const d = dist(me, o);
    if (d > range + o.stats.radius) continue;
    let prio;
    if (o.kind === 'creature' && champAggro(state, o)) prio = 400;
    else if (o.kind === 'companion') prio = 350; // Boss-Begleiter: Türme schießen zuerst auf ihn (Wunsch 23.11.)
    else if (o.minion) prio = 300;
    else if (o.structure) prio = 200;
    else prio = 100;
    const score = prio - d;
    if (score > bestScore) { bestScore = score; best = o; }
  }
  return best;
}

function updateMinion(state, m, dt) {
  const u = UNITS[m.kind];
  m.atkT -= dt; m.thinkT -= dt;
  const t0 = m.targetId ? state.entities.find((o) => o.id === m.targetId) : null;
  // Schlag ausführen (nach kurzem Ausholen)
  if (m.windT > 0) {
    m.windT -= dt;
    if (m.windT <= 0 && validTarget(state, m, t0, u.range + 0.6)) {
      if (m.kind === 'ranged') {
        const d = dist(m, t0) || 1, dx = (t0.x - m.x) / d, dz = (t0.z - m.z) / d;
        state.projectiles.push({ id: newId(state), owner: m.id, team: m.team, element: 'N', x: m.x + dx * 0.4, z: m.z + dz * 0.4, dx, dz,
          speed: u.projSpeed, range: u.range + 2, traveled: 0, radius: 0.22, damage: u.dmg, statusChance: 0, fx: 'minion', minor: true });
      } else {
        hit(state, m, t0, u.dmg, { statusChance: 0, from: m });
      }
    }
    return;
  }
  if (m.status.stun > 0 || m.status.freeze > 0) return;
  if (m.thinkT <= 0) {
    m.thinkT = 0.25;
    const keep = validTarget(state, m, t0, u.aggro + 1.5) && !(t0.kind === 'creature' && !champAggro(state, t0) && pickTarget(state, m, u.aggro)?.minion);
    if (!keep) m.targetId = pickTarget(state, m, u.aggro)?.id ?? null;
  }
  const t = m.targetId ? state.entities.find((o) => o.id === m.targetId) : null;
  if (t && !t.dead) {
    const reach = u.range + t.stats.radius + m.stats.radius * 0.5;
    const d = dist(m, t);
    if (d <= reach) {
      m.move.mode = null;
      m.facing = Math.atan2(t.z - m.z, t.x - m.x);
      if (m.atkT <= 0) { m.atkT = u.cd; m.windT = u.windup; emit(state, 'cast', { id: m.id, slot: 'A', kind: 'projectile', dx: Math.cos(m.facing), dz: Math.sin(m.facing) }); }
    } else {
      m.move = { mode: 'to', x: t.x, z: t.z, target: null };
    }
    return;
  }
  // Keine Gegner in der Nähe: die Lane entlang zum gegnerischen Nexus laufen
  if (m.path) { followPath(m); return; }
  const dir = m.team === 'blue' ? 1 : -1;
  m.move = { mode: 'to', x: Math.max(-ARENA.hx + 1, Math.min(ARENA.hx - 1, m.x + dir * 4)), z: m.laneZ ?? 0, target: null };
}

// Wegpunkten folgen (Minions und Boss-Begleiter)
export function followPath(m) {
  const p = m.path;
  if (m.wp >= p.length) m.wp = p.length - 1;
  let [tx, tz] = p[m.wp];
  // nächster Wegpunkt, sobald dieser erreicht ist (oder wir schon daran vorbei sind)
  if (Math.hypot(tx - m.x, tz - m.z) < 2 && m.wp < p.length - 1) { m.wp++; [tx, tz] = p[m.wp]; }
  const a = p[Math.max(0, m.wp - 1)], l = Math.hypot(tx - a[0], tz - a[1]) || 1;
  const off = m.laneOff || 0;
  m.move = { mode: 'to', x: tx - ((tz - a[1]) / l) * off, z: tz + ((tx - a[0]) / l) * off, target: null };
}

function updateTower(state, tw, dt) {
  const u = UNITS.tower;
  tw.atkT -= dt;
  const cur = tw.targetId ? state.entities.find((o) => o.id === tw.targetId) : null;
  let t = cur;
  // Kreatur, die unter dem Turm eine verbündete Kreatur angreift, wird sofort zum Ziel
  const agg = state.entities.find((o) => o.kind === 'creature' && !o.dead && o.team !== tw.team && champAggro(state, o) && dist(tw, o) <= tw.def.kit.A.range);
  if (agg) t = agg;
  else if (!validTarget(state, tw, cur, cur?.minion ? Math.min(u.minionRange, tw.def.kit.A.range) : tw.def.kit.A.range)) {
    // Minions nimmt der Turm erst näher ins Visier (sonst kommen Wellen nie an), Kreaturen auf volle Reichweite
    t = pickTarget(state, tw, u.minionRange);
    if (!t || !t.minion) { const c = pickTarget(state, tw, tw.def.kit.A.range); if (c && !c.minion) t = c; }
  }
  if (!t || t.dead) { tw.targetId = null; tw.heat = 0; return; }
  if (t.id !== tw.targetId) tw.heat = 0;
  tw.targetId = t.id;
  if (tw.atkT <= 0) {
    tw.atkT = u.cd;
    // gegen Kreaturen: jeder weitere Schuss auf dasselbe Ziel trifft härter (bis ×2,5), und Türme werden mit der Zeit stärker
    const big = t.kind === 'creature' || t.kind === 'companion';
    const dmg = big ? u.dmg * (1 + 0.3 * Math.min(tw.heat, 5)) * (1 + 0.03 * state.time / 60) * (t.kind === 'companion' ? 1.5 : 1) : u.minionDmg;
    if (big) tw.heat++;
    state.bolts.push({ id: newId(state), from: tw.id, target: t.id, team: tw.team, x: tw.x, y: 4.3, z: tw.z, speed: 15, dmg });
    emit(state, 'towerShot', { id: tw.id, target: t.id });
  }
}

function updateBolts(state, dt) {
  const keep = [];
  for (const b of state.bolts) {
    const t = state.entities.find((o) => o.id === b.target);
    if (!t || t.dead) continue;
    const ty = 1.0, dx = t.x - b.x, dy = ty - b.y, dz = t.z - b.z, d = Math.hypot(dx, dy, dz);
    const s = b.speed * dt;
    if (d <= s + 0.3) {
      const tw = state.entities.find((o) => o.id === b.from);
      if (tw) hit(state, tw, t, b.dmg, { noBlock: true, statusChance: 0, from: tw });
      emit(state, 'impact', { x: t.x, z: t.z, element: 'N', onUnit: true, tower: true });
      continue;
    }
    b.px = b.x; b.py = b.y; b.pz = b.z;
    b.x += (dx / d) * s; b.y += (dy / d) * s; b.z += (dz / d) * s;
    keep.push(b);
  }
  state.bolts = keep;
}

// Wird bei jedem Tod aufgerufen (aus combat.kill)
export function onUnitDeath(state, target, attacker) {
  if (target.jungle) { onJungleDeath(state, target, attacker); return; }
  if (target.minion) {
    target.deadAt = state.time;
    if (attacker && attacker.kind === 'creature') addXp(state, attacker, UNITS[target.kind].xp);
    for (const c of state.entities) {
      if (c.kind !== 'creature' || c.dead || c.team === target.team || c === attacker) continue;
      if (dist(c, target) <= LANE.shareRange) addXp(state, c, LANE.shareXp);
    }
  } else if (target.kind === 'tower') {
    for (const c of state.entities) if (c.kind === 'creature' && c.team !== target.team) addXp(state, c, UNITS.tower.xp);
    emit(state, 'towerDown', { id: target.id, team: target.team, x: target.x, z: target.z });
  } else if (target.kind === 'inhib') {
    for (const c of state.entities) if (c.kind === 'creature' && c.team !== target.team) addXp(state, c, UNITS.inhib.xp);
    target.reviveAt = state.time < 1200 ? state.time + UNITS.inhib.respawn : 0; // ab Minute 20 bleiben Inhibitoren zerstört → Matches enden
    emit(state, 'inhibDown', { id: target.id, team: target.team, lane: target.laneName, x: target.x, z: target.z });
  } else if (target.kind === 'nexus' && !state.over) {
    state.over = { winner: enemyTeam(target.team), t: state.time };
    emit(state, 'gameOver', { winner: state.over.winner, x: target.x, z: target.z });
  }
}

export function laneTick(state, dt) {
  if (!state.lane || state.over) return;
  if (state.rift && !state.bridge && !state.latePhase && state.time > CONFIG.lateStart) { state.latePhase = true; emit(state, 'latePhase', {}); } // Minute 20
  state.lane.waveT -= dt;
  if (state.lane.waveT <= 0) { state.lane.waveT = ARENA.waveEvery ?? LANE.waveEvery; spawnWave(state); }
  if (state.jungle) jungleTick(state, dt);
  for (const e of state.entities) {
    if (e.dead) continue;
    if (e.minion) updateMinion(state, e, dt);
    else if (e.kind === 'tower') updateTower(state, e, dt);
    // Heilung an der eigenen Basis: siehe sim.js (gilt jetzt auf allen Karten)
  }
  // gefallene Inhibitoren bauen sich nach 4 Minuten wieder auf
  for (const e of state.entities) {
    if (e.kind === 'inhib' && e.dead && e.reviveAt && state.time >= e.reviveAt) {
      e.dead = false; e.hp = e.maxHp; e.reviveAt = 0;
      emit(state, 'inhibUp', { id: e.id, team: e.team, lane: e.laneName, x: e.x, z: e.z });
    }
  }
  updateBolts(state, dt);
  // gefallene Minions nach kurzer Zeit entfernen
  state.entities = state.entities.filter((e) => !(e.minion && e.dead && state.time - (e.deadAt ?? state.time) > 1.3));
}

// Zählt stehende Türme je Team (für die Anzeige)
export { makeUnit };

export function towersLeft(state, team) {
  return state.entities.filter((e) => e.kind === 'tower' && e.team === team && !e.dead).length;
}
