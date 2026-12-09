// Ein Takt der Spiellogik. Läuft ohne Grafik – genau so könnte er auf einem Server laufen.
import { CONFIG, ARENA } from '../data/config.js';
import { clampInside, edgeDist } from '../data/maps.js';
import { laneTick, towerRange } from './lane.js';
import { updateVision, canSee } from './vision.js';
import { STATUS } from '../data/elements.js';
import { emit, entityById, roleOf, kitOf } from './state.js';
import { cast, dashHits, dashEnded, TALENTS, onProjectileHit, onProjectileEnd, shieldEnded, w1Tick, inNoDash, linksTick, guardEnded, projDamageMul, zoneTick, zoneEnded, solidPush, w3Tick, w3SpeedMul, w3ZoneEnded } from './abilities.js';
import { hit, applyDamage, respawn, setStatus } from './combat.js';
import { addXp } from './progression.js';
import { goldTick, buy, sell, canShop, autoBuy } from './shop.js';
import { bridgeTick } from './bridge.js';
import { lavaTick } from './lava.js';
import { desertTick, DESERT } from './desert.js';
import { templeTick, templeSpeed } from './temple.js';
import { archipelSpeed } from './archipel.js';
import { fjordTick, fjordSpeed } from './fjord.js';
import { royaleTick } from './royale.js';

const talentOf = (e) => TALENTS[e.def.talent?.id];
export const RECALL_TIME = 4; // Sekunden stillhalten für den Rückruf

export function step(state, dt) {
  state.time += dt;
  state.tick++;
  for (const e of state.entities) { e.px = e.x; e.pz = e.z; }

  applyCommands(state);
  runScheduled(state);
  if (state.lane) { laneTick(state, dt); goldTick(state, dt); }
  if (state.packs) bridgeTick(state); // Brücken-Arena: Heilpakete
  if (state.lavaPools) lavaTick(state, dt); // Vulkan-Krater: Lava und Ausbrüche
  if (state.caves || state.storm || ARENA.ponds?.some?.((p) => p.sand)) desertTick(state, dt); // Kristallwüste
  if (state.altar || state.monsoon) templeTick(state, dt); // Dschungeltempel
  if (state.aval || state.royale) fjordTick(state, dt); // Frostfjord: Glatteis und Lawinen (Insel: Glatteis im Schnee-Gebiet)
  if (state.royale) royaleTick(state, dt); // Battle Royale: Sturmring, Truhen, Monster
  w3Tick(state, dt); // Welle 3: Starkstromband, Kopien, Zeitanker, Geysir
  // KI kauft in der Basis (oder wenn besiegt) automatisch nach Empfehlung ein
  if (state.lane && state.tick % 15 === 0) for (const e of state.entities) if (e.kind === 'creature' && e.controller === 'ai' && canShop(state, e)) autoBuy(state, e);
  for (const e of state.entities) updateEntity(state, e, dt);
  separate(state);
  updateProjectiles(state, dt);
  updateZones(state, dt);
  linksTick(state, dt);
  updateVision(state, dt);
}

function applyCommands(state) {
  const cmds = state.commands;
  state.commands = [];
  for (const c of cmds) {
    const e = entityById(state, c.id);
    if (e && c.t === 'buy') { buy(state, e, c.item); continue; }   // Einkaufen geht auch, wenn man besiegt ist
    if (e && c.t === 'sell') { sell(state, e, c.slot); continue; }
    if (!e || e.dead || e.jump) continue; // im Flug (Sprungplattform) keine Befehle
    // Bewegen, Angreifen oder Fähigkeiten brechen den Rückruf ab
    const acts = c.t === 'moveTo' || c.t === 'attack' || c.t === 'cast' || (c.t === 'moveDir' && Math.hypot(c.x, c.z) >= 0.08);
    if (e.recallT > 0 && acts) { e.recallT = 0; emit(state, 'recallCancel', { id: e.id }); }
    switch (c.t) {
      case 'recall':
        if (!(e.recallT > 0) && e.kind === 'creature' && !ARENA.bridge) { e.recallT = RECALL_TIME; e.recallStart = state.time; e.move = { mode: null, x: 0, z: 0, target: null }; emit(state, 'recallStart', { id: e.id }); }
        break;
      case 'moveDir': {
        const l = Math.hypot(c.x, c.z);
        if (l < 0.08) { if (e.move.mode === 'dir') e.move.mode = null; }
        else e.move = { mode: 'dir', x: c.x / Math.max(1, l), z: c.z / Math.max(1, l), target: null };
        break;
      }
      case 'moveTo': e.move = { mode: 'to', x: c.x, z: c.z, target: null }; break;
      case 'stop': e.move = { mode: null, x: 0, z: 0, target: null }; break;
      case 'attack': attackCommand(state, e, c.targetId); break;
      case 'cast':
        if (c.slot === 'A') attackCommand(state, e, null, c.dir);
        else cast(state, e, c.slot, c.dir);
        break;
    }
  }
}

// Angriffsknopf: Gegner in Reichweite → sofort angreifen. Etwas weiter weg → hinlaufen und dann angreifen.
function attackCommand(state, e, targetId, dir) {
  const ab = kitOf(e).A;
  if (dir && Math.hypot(dir.x, dir.z) > 0.15) { cast(state, e, 'A', dir); return; }
  let t = targetId ? entityById(state, targetId) : null;
  if (t && !canSee(e, t)) t = null;
  if (!t || t.dead) {
    let best = null, bd = ab.range + 5;
    for (const o of state.entities) {
      if (o.team === e.team || o.dead || !canSee(e, o)) continue;
      const d = Math.hypot(o.x - e.x, o.z - e.z) - (o.stats?.radius || 0) - (e.stats?.radius || 0); // Rand zu Rand (große Kreaturen, breite Türme)
      if (d < bd) { bd = d; best = o; }
    }
    t = best;
  }
  if (!t) { cast(state, e, 'A', null); return; }
  if (inReach(e, t)) cast(state, e, 'A', null);
  else if (e.move.mode !== 'dir') e.move = { mode: 'attack', x: t.x, z: t.z, target: t.id };
}

// In Angriffsreichweite? Bis zum Rand gemessen (Türme/Nexus sind breit – 08.12.: Golem lief nur um den Turm herum).
// Türme nur aus deren eigener Reichweite (Mitte zu Mitte, wie der Turm zielt) – 09.12.: Flammfuchs schoss von knapp außerhalb
function inReach(e, t) {
  if (Math.hypot(t.x - e.x, t.z - e.z) - (t.stats?.radius || 0) > kitOf(e).A.range - 0.5) return false;
  if (t.kind === 'tower' && !TALENTS[e.def.talent?.id]?.siegeRange && Math.hypot(t.x - e.x, t.z - e.z) > towerRange() - 0.2) return false;
  return true;
}

function runScheduled(state) {
  if (!state.scheduled.length) return;
  const due = state.scheduled.filter((s) => s.at <= state.time);
  if (!due.length) return;
  state.scheduled = state.scheduled.filter((s) => s.at > state.time);
  for (const s of due) s.fn();
}

function speedOf(state, e) {
  const s = e.status;
  if (s.stun > 0 || s.freeze > 0 || s.root > 0) return 0;
  let f = 1;
  if (s.mire > 0) f *= STATUS.mire.speed;
  else if (s.slow > 0) f *= STATUS.slow.speed;
  if (s.gust > 0) f *= STATUS.gust.speed;
  if (e.castLockT > 0) f *= 0.35;
  if (e.blockT > 0) f *= 0.5;
  if (e.grab?.drag) f *= 0.5; // Titangriff: Ziel mitziehen
  if (e.buffs.speed > 0) f *= e.buffs.speedMul;
  if (e.sandT > 0) f *= DESERT.sandSlow; // Kristallwüste: Treibsand
  if (state.altar || state.monsoon) f *= templeSpeed(state, e); // Dschungeltempel: Tempelsegen, Monsun
  if (e.onIce) f *= fjordSpeed(state, e); // Frostfjord: Glatteis
  if (state.shrines || state.monument) f *= archipelSpeed(state, e); // Sturmarchipel: Sturmtempo, Sturmmacht
  f *= talentOf(e)?.speedMul?.(state, e) || 1;
  f *= w3SpeedMul(state, e); // Welle 3: Kälte, Panzerjagd, Glutanlauf
  return e.stats.speed * f;
}

function updateEntity(state, e, dt) {
  if (e.dead) {
    if (e.kind !== 'creature') return;   // Minions und Türme kommen nicht zurück
    if (state.over) return;
    e.respawnT -= dt;
    if (e.respawnT <= 0) respawn(state, e);
    return;
  }
  if (e.immobile) { // Türme und Nexus: nur Statuszeiten ablaufen lassen
    for (const k in e.status) e.status[k] = 0;
    e.kx = e.kz = 0;
    return;
  }
  const cdr = e.buffBlueT > state.time ? 1.25 : 1; // Glutkrater: Blauer Buff
  for (const k in e.cds) e.cds[k] = Math.max(0, e.cds[k] - dt * cdr);
  if (e.kind === 'creature' && e.stats?.fx?.regen && e.hp < e.maxHp && state.time - (e.lastHitT ?? -99) > 5) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.stats.fx.regen * dt); // Moosmantel
  e.blockT = Math.max(0, e.blockT - dt);
  e.parryT = Math.max(0, e.parryT - dt);
  e.invulT = Math.max(0, e.invulT - dt);
  e.castLockT = Math.max(0, e.castLockT - dt);
  e.noclipT = Math.max(0, e.noclipT - dt);
  e.burrowT = Math.max(0, (e.burrowT || 0) - dt);
  // Rückruf: wer getroffen wird, bricht ab; sonst nach 4 s zurück zur Basis
  if (e.recallT > 0) {
    if (e.lastHitT > e.recallStart) { e.recallT = 0; emit(state, 'recallCancel', { id: e.id }); }
    else {
      e.recallT -= dt;
      if (e.recallT <= 0) {
        const sp = ARENA.spawns[e.team];
        const ra = (e.id * 2.39996) % (Math.PI * 2); e.recallT = 0; e.x = e.px = sp.x + Math.cos(ra) * 1.6; e.z = e.pz = sp.z + Math.sin(ra) * 1.6; e.move.mode = null; // leicht versetzt, Balken nicht übereinander
        emit(state, 'recalled', { id: e.id });
      }
    }
  }
  e.counterT = Math.max(0, e.counterT - dt);
  if (e.guardT > 0) { e.guardT -= dt; if (e.guardT <= 0) { e.guardT = 0; e.guardMul = 1; guardEnded(state, e); if (e.guardFx) { e.guardFx.endBurst = null; e.guardFx.front = 0; } } }
  if (e.shieldT > 0) { e.shieldT -= dt; if (e.shieldT <= 0) { e.shieldT = 0; if (e.shieldHp > 0) { e.shieldHp = 0; shieldEnded(state, e, false); } } }
  if (e.guardT > 0 && e.guardT - dt <= 0 && e.guardFx?.afterSpeed) { e.buffs.speed = e.guardFx.afterSpeed.dur; e.buffs.speedMul = e.guardFx.afterSpeed.mul; } // Brandpanzer: danach schneller
  e.ghostT = Math.max(0, (e.ghostT || 0) - dt);
  if (e.hot) { // Heilung über Zeit
    const h = Math.min(e.hot.t, dt);
    e.hp = Math.min(e.maxHp, e.hp + e.hot.ps * h);
    e.hot.t -= dt;
    if (e.hot.t <= 0) e.hot = null;
  }
  e.buffs.speed = Math.max(0, e.buffs.speed - dt);

  // Statuseffekte ablaufen lassen
  const st = e.status;
  const wasFrozen = st.freeze > 0;
  for (const k in st) st[k] = Math.max(0, st[k] - dt);
  if (wasFrozen && st.freeze <= 0) st.slow = Math.max(st.slow, 1); // nach dem Einfrieren noch kurz langsamer

  // Brennen und Gift
  for (const k of ['burn', 'poison']) {
    if (st[k] > 0) {
      e.tl['_' + k] = (e.tl['_' + k] || 0) + STATUS[k].dps * CONFIG.hpScale * dt;
      if (e.tl['_' + k] >= 1) {
        const d = Math.floor(e.tl['_' + k]);
        e.tl['_' + k] -= d;
        applyDamage(state, entityById(state, e.dotBy[k]), e, d, { dot: true });
        if (e.dead) return;
      }
    }
  }

  // Leben wächst NICHT von selbst nach – nur am eigenen Startpunkt (Heilzone) und durch Effekte
  if (e.kind === 'creature' && e.hp < e.maxHp) {
    const sp = ARENA.spawns[e.team];
    if (!ARENA.noFountain && Math.hypot(e.x - sp.x, e.z - sp.z) < CONFIG.fountainRadius) e.hp = Math.min(e.maxHp, e.hp + CONFIG.fountainHeal * e.maxHp * dt);
  }
  addXp(state, e, CONFIG.xpPassive * dt);
  talentOf(e)?.tick?.(state, e, dt);

  w1Tick(state, e, dt);
  if (e.dead) return;
  // Sprungplattform (Battle Royale): im Bogen zum Zielpunkt fliegen – über Flüsse und Hindernisse hinweg
  if (e.jump) {
    const J = e.jump; J.t += dt;
    const k = Math.min(1, J.t / J.dur);
    e.x = J.fx + (J.tx - J.fx) * k; e.z = J.fz + (J.tz - J.fz) * k;
    e.jumpH = Math.sin(k * Math.PI) * J.h;
    e.facing = Math.atan2(J.tz - J.fz, J.tx - J.fx); e.moving = false; e.kx = e.kz = 0;
    e.invulT = Math.max(e.invulT, 0.1);
    if (k >= 1) { e.jump = null; e.jumpH = 0; emit(state, 'jumpLand', { id: e.id, x: e.x, z: e.z }); collideWorld(e); }
    return;
  }
  // Bewegung
  let vx = 0, vz = 0;
  if (e.dash && !e.dash.dodge && inNoDash(state, e)) { e.dash = null; emit(state, 'avoid', { id: e.id, dodged: false }); } // Korallenorkan: kein Sprint hinaus
  else if (e.dash && e.dash.dodge && inNoDash(state, e)) e.dash = null;
  if (e.dash) {
    vx = e.dash.vx; vz = e.dash.vz;
    e.dash.t -= dt;
    dashHits(state, e);
    if (e.dead) return; // z. B. vom Hitzeschild erwischt
    if (e.dash && e.dash.t <= 0) { const d = e.dash; e.dash = null; dashEnded(state, e, d); }
  } else {
    const sp = speedOf(state, e);
    const m = e.move;
    if (e.status.fear > 0 && e.fearFrom) { // Mondmaske: vor Schreck weglaufen
      const dx = e.x - e.fearFrom.x, dz = e.z - e.fearFrom.z, l = Math.hypot(dx, dz) || 1;
      vx = dx / l * sp; vz = dz / l * sp;
    } else if (m.mode === 'dir') {
      vx = m.x * sp; vz = m.z * sp;
    } else if (m.mode === 'to' || m.mode === 'attack') {
      if (m.mode === 'attack') {
        const t = entityById(state, m.target);
        if (!t || t.dead || !canSee(e, t)) m.mode = null;
        else {
          m.x = t.x; m.z = t.z;
          if (inReach(e, t)) { m.mode = null; cast(state, e, 'A', null); }
        }
      }
      if (m.mode) {
        const dx = m.x - e.x, dz = m.z - e.z, d = Math.hypot(dx, dz);
        if (d < 0.15) m.mode = null;
        else if (sp > 0) {
          const s = Math.min(sp, d / dt);
          const st = steer(state, e, dx / d, dz / d, d, m.mode === 'attack' ? m.target : null); // das Ziel selbst nicht umlaufen
          vx = st.x * s; vz = st.z * s;
        }
      }
    }
  }
  e.moving = Math.hypot(vx, vz) > 0.3 && !e.dash;
  if (e.moving && e.castLockT <= 0) e.facing = Math.atan2(vz, vx);

  e.x += (vx + e.kx) * dt;
  e.z += (vz + e.kz) * dt;
  const decay = Math.exp(-8 * dt);
  e.kx *= decay; e.kz *= decay;
  collideWorld(e);
  if (state.zones.length) solidPush(state, e); // Welle 2: Rauchmauer
}

// Ausweichen beim Laufen: Steht ein Hindernis, Turm oder Nexus genau im Weg, seitlich daran vorbei steuern
// (sonst würde man frontal dagegen laufen und hängen bleiben)
export function steer(state, e, nx, nz, dToGoal, skipId = null) {
  if (e.immobile) return { x: nx, z: nz };
  const r = e.stats.radius;
  let best = null, bestAlong = Infinity;
  const check = (bx, bz, br) => {
    const cx = bx - e.x, cz = bz - e.z;
    const along = cx * nx + cz * nz;            // wie weit voraus
    if (along <= 0 || along > br + r + 0.9 || dToGoal < along - br) return; // nur, wenn wir gleich dagegen laufen
    const side = cx * nz - cz * nx;               // seitlicher Abstand zur Laufrichtung
    const R = br + r * 0.8;
    if (Math.abs(side) >= R || along > bestAlong) return;
    bestAlong = along; best = { side, R };
  };
  for (const o of ARENA.obstacles) check(o.x, o.z, o.r);
  for (const o of state.entities) if (o.immobile && !o.dead && o.id !== skipId) check(o.x, o.z, o.stats.radius);
  if (!best) return { x: nx, z: nz };
  // an der Seite vorbei, auf der das Hindernis weniger im Weg ist
  const s = best.side >= 0 ? 1 : -1; // vom Hindernis weg (t zeigt auf die Seite, auf der es nicht liegt)
  const tx = -nz * s, tz = nx * s;
  const k = Math.min(1, (best.R - Math.abs(best.side)) / best.R + 0.25);
  const vx = nx * (1 - k) + tx * k, vz = nz * (1 - k) + tz * k, l = Math.hypot(vx, vz) || 1;
  return { x: vx / l, z: vz / l };
}

function collideWorld(e) {
  const r = e.stats.radius;
  if (!(e.ghostT > 0)) for (const o of ARENA.obstacles) { // „durch Hindernisse“ (Aschesprung, Greifenflug, Nebelphase)
    const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz), min = o.r + r;
    if (d < min && d > 0.0001) { e.x = o.x + (dx / d) * min; e.z = o.z + (dz / d) * min; }
  }
  clampInside(ARENA, e, r);
}

function separate(state) {
  const es = state.entities.filter((e) => !e.dead && e.noclipT <= 0);
  for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
    const a = es[i], b = es[j];
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = a.stats.radius + b.stats.radius;
    if (d < min && d > 0.0001) {
      // Türme bewegen sich nicht: dann wird nur der andere weggeschoben
      const wa = a.immobile ? 0 : b.immobile ? 1 : 0.5, wb = 1 - wa;
      const push = min - d;
      a.x -= (dx / d) * push * wa; a.z -= (dz / d) * push * wa;
      b.x += (dx / d) * push * wb; b.z += (dz / d) * push * wb;
    }
  }
}

function updateProjectiles(state, dt) {
  const keep = [];
  for (const p of state.projectiles) {
    const stepLen = p.speed * dt;
    p.x += p.dx * stepLen; p.z += p.dz * stepLen;
    p.traveled += stepLen;
    let done = p.traveled >= p.range;
    if (p.ret) { // Bumerangfeder: fliegt zurück zum Werfer und trifft auf dem Rückweg erneut
      const ow = entityById(state, p.owner);
      if (!p.back && done) { p.back = true; p.hitIds = []; p.backT = 0; done = false; }
      if (p.back) {
        done = false; p.backT += dt;
        if (!ow || ow.dead || p.backT > 2.5) done = true;
        else { const dx = ow.x - p.x, dz = ow.z - p.z, d = Math.hypot(dx, dz) || 1; p.dx = dx / d; p.dz = dz / d; if (d < 0.7) done = true; }
      }
    }

    if (!done && !p.ret) for (const o of ARENA.obstacles) {
      if (Math.hypot(p.x - o.x, p.z - o.z) < o.r + p.radius * 0.5) { done = true; emit(state, 'impact', { x: p.x, z: p.z, element: p.element, pid: p.id }); break; }
    }
    // Wände (z. B. Riffgefängnis) halten gegnerische Geschosse auf
    if (!done) for (const z of state.zones) {
      if ((z.wall || z.block) && z.team !== p.team && Math.hypot(p.x - z.x, p.z - z.z) < z.r + p.radius) { done = true; emit(state, 'impact', { x: p.x, z: p.z, element: z.element, pid: p.id }); break; }
    }
    if (!done && edgeDist(ARENA, p.x, p.z) > 1) done = true;

    if (!done) for (const e of state.entities) {
      if (e.dead || e.team === p.team || (p.hitIds && p.hitIds.includes(e.id))) continue;
      if (Math.hypot(e.x - p.x, e.z - p.z) < e.stats.radius + p.radius) {
        // Salve mit Treffer-Grenze (Federregen, Edelsteinfächer): höchstens „cap“ Treffer je Ziel
        const vol = p.volley && state.volleys ? state.volleys[p.volley] : null;
        if (vol && (vol[e.id] || 0) >= p.cap) { (p.hitIds ||= []).push(e.id); continue; }
        const owner = entityById(state, p.owner);
        const dodged = e.invulT > 0;
        if (owner) {
          hit(state, owner, e, p.damage * projDamageMul(state, owner, e, p), { projectile: true, sp: p.sp, status: p.status, statusChance: p.statusChance, from: { x: p.x - p.dx, z: p.z - p.dz } });
          if (!dodged) onProjectileHit(state, owner, e, p);
        }
        if (vol) vol[e.id] = (vol[e.id] || 0) + 1;
        (p.hitIds ||= []).push(e.id);
        if (!dodged && !p.pierce) {
          if (p.pierceLeft > 0) p.pierceLeft--; // durchschlägt dieses Ziel und fliegt weiter
          else { done = true; emit(state, 'impact', { x: p.x, z: p.z, element: p.element, pid: p.id, onUnit: true }); }
        }
        break;
      }
    }
    if (!done) keep.push(p);
    else { emit(state, 'projectileEnd', { pid: p.id }); onProjectileEnd(state, p); }
  }
  state.projectiles = keep;
}

function updateZones(state, dt) {
  const keep = [];
  for (const z of state.zones) {
    z.t -= dt;
    if (z.vx || z.vz) { z.x += z.vx * dt; z.z += z.vz * dt; } // wandernde Zone (Ozeansturm)
    const owner = entityById(state, z.owner);
    if (z.follow && owner && !owner.dead) { z.x = owner.x; z.z = owner.z; }
    if (z.pulse || z.driftT) zoneTick(state, z, owner, dt); // Welle 2: Gewitterwolke
    // Heilfeld und Tempo-Weg wirken auf Verbündete
    if (owner && (z.heal || z.allySpeed || z.allyGuard)) for (const a of state.entities) {
      if (a.dead || a.team !== z.team || a.kind !== 'creature' || Math.hypot(a.x - z.x, a.z - z.z) > z.r + a.stats.radius) continue;
      if (z.heal) a.hp = Math.min(a.maxHp, a.hp + z.heal * a.maxHp * dt);
      if (z.allySpeed) { a.buffs.speed = Math.max(a.buffs.speed, z.allySpeed.dur); a.buffs.speedMul = Math.max(a.buffs.speedMul, z.allySpeed.mul); }
      if (z.allyGuard) { a.guardMul = a.guardT > 0 ? Math.min(a.guardMul, z.allyGuard) : z.allyGuard; a.guardT = Math.max(a.guardT, 0.2); a.guardFx ||= {}; }
    }
    if (owner && !z.wall) for (const e of state.entities) {
      if (e.dead || e.team === z.team) continue;
      const d = Math.hypot(e.x - z.x, e.z - z.z);
      const inside = z.band ? Math.abs(d - z.r) <= z.band / 2 + e.stats.radius : d < z.r + e.stats.radius * 0.6;
      if (!inside) continue;
      if (z.pullSpeed && d > 0.2 && !e.immobile) { const k = Math.min(d - 0.1, z.pullSpeed * dt); e.x -= ((e.x - z.x) / d) * k; e.z -= ((e.z - z.z) / d) * k; }
      if (z.status && e.invulT <= 0) setStatus(state, e, owner, z.status[0], z.status[1]);
      if (z.reveal) e.revealT = Math.max(e.revealT || 0, 0.3); // im Nachtkreis aufgedeckt (auch im Gebüsch)
      if (z.weak && e.invulT <= 0) setStatus(state, e, owner, 'weak', 0.4); // Schleierdom: weniger Schaden
      if (z.after && e.kind) { // Kaiserinnengarten / Ewiger Winter: wer zu lange drinbleibt
        z.inT ||= {};
        z.inT[e.id] = (z.inT[e.id] || 0) + dt;
        if (z.inT[e.id] >= z.after.t && z.inT[e.id] - dt < z.after.t) setStatus(state, e, owner, z.after.status[0], z.after.status[1]);
      }
      if (z.onEnter && !(z.entered ||= new Set()).has(e.id)) { // Dünenfalle / Frostkreis: einmal beim Betreten
        z.entered.add(e.id);
        if (z.onEnter.status) setStatus(state, e, owner, z.onEnter.status[0], z.onEnter.status[1]);
        if (z.onEnter.damage) applyDamage(state, owner, e, Math.round(z.onEnter.damage * owner.stats.power * CONFIG.hpScale), { dot: true });
      }
      if (z.dps) {
        z.acc ||= {};
        z.acc[e.id] = (z.acc[e.id] || 0) + z.dps * dt * owner.stats.power * CONFIG.hpScale;
        if (z.acc[e.id] >= 1 && e.invulT <= 0) { const d2 = Math.floor(z.acc[e.id]); z.acc[e.id] -= d2; applyDamage(state, owner, e, d2, { dot: true }); }
      }
    }
    if (z.t > 0) keep.push(z);
    else if (z.store) zoneEnded(state, z, owner); // Waldbrandbogen: Feuerwelle
    else if (z.mercy) w3ZoneEnded(state, z); // Kraterfrist: Gerettete heilen
    else if (z.endBurst && owner && !owner.dead) { // Zone endet mit einem Schlag (Korallenorkan)
      const eb = z.endBurst;
      state.events.push({ type: 'fx', t: state.time, shape: 'circle', fx: eb.fx || 'quake', x: z.x, z: z.z, r: z.r, element: owner.def.element, id: owner.id });
      for (const e of state.entities) if (!e.dead && e.team !== z.team && Math.hypot(e.x - z.x, e.z - z.z) < z.r + e.stats.radius) {
        if (eb.damage) hit(state, owner, e, eb.damage * owner.def.stages[owner.stage].ability, { sp: true, from: { x: z.x, z: z.z }, statusChance: 0 });
        if (eb.status) setStatus(state, e, owner, eb.status[0], eb.status[1]);
      }
    }
  }
  state.zones = keep;
}
