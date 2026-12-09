// Computergegner. Er „drückt“ dieselben Befehle wie ein Spieler – nichts wird geschummelt.
// Er liest aus den Fähigkeits-Daten ab, wie weit jede Fähigkeit reicht, und funktioniert so mit jeder Kreatur.
import { Cmd, sendCommand } from './commands.js';
import { nearestEnemy, stageOf, kitOf } from './state.js';
import { canSee } from './vision.js';
import { canCast } from './abilities.js';
import { ARENA } from '../data/config.js';
import { edgeDist, inwardDir } from '../data/maps.js';
import { UNITS, towerRange } from './lane.js';

// Wie nah muss das Ziel sein, damit sich die Fähigkeit lohnt?
function reachOf(ab, e) {
  const area = stageOf(e).area;
  let r = 0;
  // Ein Sprung vorweg verlängert die Reichweite der folgenden Flächen um seine Weite
  const lunge = (ab.steps || []).find((s) => s.k === 'dash' && !s.damage)?.dist || 0;
  const visit = (steps) => {
    for (const s of steps) {
      if (s.k === 'area' || s.k === 'zone') r = Math.max(r, (s.center === 'self' ? s.radius * area + lunge : (ab.castRange || 0) + s.radius * area * 0.5));
      if (s.k === 'points') r = Math.max(r, s.pattern === 'ring' ? (s.dist + s.radius) * area : s.d1 * area);
      if (s.k === 'cone' || s.k === 'rect') r = Math.max(r, s.len * area * 0.9);
      if (s.k === 'barrier') r = Math.max(r, s.dist + 1);
      if (s.k === 'proj') r = Math.max(r, s.range * 0.85);
      if (s.k === 'dash') { r = Math.max(r, s.to ? Math.min(s.range || s.dist, s.dist + 1) : s.dist); if (s.then) visit(s.then); }
      if (s.range && ['strike', 'chain', 'swap', 'throw', 'grab', 'markTarget', 'tether'].includes(s.k)) r = Math.max(r, s.range * 0.95);
    }
  };
  if (ab.steps) visit(ab.steps);
  return r || ab.castRange || 3;
}

// Welche Taste hat eine Fähigkeit mit dieser Aufgabe (dodge, guard, heal)?
const slotFor = (e, role) => ['W', 'E', 'Q', 'R'].find((s) => kitOf(e)[s]?.ai === role && canCast(e, s));
const attackSlots = ['R', 'Q', 'W', 'E'];

export function createAI(entityId, difficulty = 0.6) {
  return { id: entityId, think: 0, strafe: 1, strafeT: 0, seen: new Set(), difficulty, attackT: 0, aggroT: 0, aggressive: false };
}

function aimAt(e, t, ab) {
  const dx = t.x - e.x, dz = t.z - e.z, d = Math.hypot(dx, dz) || 1;
  if (ab.aim === 'point') {
    const mag = Math.min(1, d / ab.castRange);
    return { x: (dx / d) * mag, z: (dz / d) * mag };
  }
  return { x: dx / d, z: dz / d };
}

export function updateAI(state, ai, dt) {
  const e = state.entities.find((x) => x.id === ai.id);
  if (!e || e.dead) return;
  ai.think -= dt;
  ai.attackT -= dt;
  ai.aggroT -= dt;

  // 1) Auf heranfliegende Geschosse reagieren (nicht immer – sonst wäre er unbesiegbar)
  for (const p of state.projectiles) {
    if (p.team === e.team || p.minor || ai.seen.has(p.id)) continue;
    const rx = e.x - p.x, rz = e.z - p.z;
    const along = rx * p.dx + rz * p.dz;
    if (along < 0 || along > 4.5) continue;
    const side = Math.abs(rx * p.dz - rz * p.dx);
    if (side > e.stats.radius + p.radius + 0.4) continue;
    ai.seen.add(p.id);
    const dodgeS = slotFor(e, 'dodge'), guardS = slotFor(e, 'guard');
    if (dodgeS && Math.random() < 0.35 * ai.difficulty + (p.sp ? 0.25 : 0)) {
      const s = Math.sign(rx * p.dz - rz * p.dx) || 1;
      sendCommand(state, Cmd.moveDir(e.id, -p.dz * s, p.dx * s));
      sendCommand(state, Cmd.cast(e.id, dodgeS, { x: -p.dz * s, z: p.dx * s }));
      return;
    } else if (guardS && Math.random() < 0.25 * ai.difficulty + (p.sp ? 0.2 : 0)) {
      sendCommand(state, Cmd.cast(e.id, guardS));
    }
  }
  if (ai.seen.size > 200) ai.seen.clear();

  // 2) Gefahrenzonen verlassen (Vorwarnungen am Boden und gegnerische Zonen)
  if (state.warnings) state.warnings = state.warnings.filter((w) => w.until > state.time);
  const dangers = [...(state.warnings || []), ...state.zones.filter((z) => !z.wall && (z.dps || z.pullSpeed))].filter((z) => z.team !== e.team);
  for (const z of dangers) {
    const dx = e.x - z.x, dz = e.z - z.z, d = Math.hypot(dx, dz);
    if (d > z.r + e.stats.radius + 0.3 || Math.random() > 0.35 + 0.6 * ai.difficulty) continue;
    const nx = d > 0.05 ? dx / d : 1, nz = d > 0.05 ? dz / d : 0;
    sendCommand(state, Cmd.moveDir(e.id, nx, nz));
    const dz2 = slotFor(e, 'dodge');
    if (z.until && z.until - state.time < 0.35 && dz2 && Math.random() < 0.5 * ai.difficulty) sendCommand(state, Cmd.cast(e.id, dz2, { x: nx, z: nz }));
    ai.think = Math.max(ai.think, 0.15);
    return;
  }

  if (ai.think > 0) return;
  ai.think = 0.18 + Math.random() * 0.12; // Reaktionszeit

  const t = ai.pick ? ai.pick(state, e) : nearestEnemy(state, e);
  if (t) ai.lastSeen = { x: t.x, z: t.z, t: state.time };
  if (!t) {
    // Gegner verschwunden (z. B. im Gebüsch): dort suchen, wo er zuletzt war
    const ls = ai.lastSeen;
    if (ls && state.time - ls.t < 5 && Math.hypot(ls.x - e.x, ls.z - e.z) > 0.8) sendCommand(state, Cmd.moveTo(e.id, ls.x, ls.z));
    else sendCommand(state, Cmd.moveTo(e.id, ARENA.spawns[e.team].x * 0.4, 0));
    return;
  }

  const dx = t.x - e.x, dz = t.z - e.z, d = Math.hypot(dx, dz) || 1;
  const nx = dx / d, nz = dz / d;
  const hpF = e.hp / e.maxHp, thF = t.hp / t.maxHp;
  const kit = kitOf(e);
  const isMelee = kit.A.type === 'melee';
  const reach = {};
  for (const s of attackSlots) if (kit[s]?.ai === 'attack') reach[s] = reachOf(kit[s], e);
  const rReach = reach.R || 0;

  // 2) Rückzug bei wenig Leben – zurück zum Startkreis und dort heilen (Leben wächst sonst nicht nach)
  const sp = ARENA.spawns[e.team];
  if (ai.recall) {
    if (hpF > 0.85 || d < 2.5) ai.recall = false;
    else { sendCommand(state, Cmd.moveTo(e.id, sp.x, sp.z)); return; }
  }
  if (hpF < 0.22 && thF > hpF + 0.15 && !ai.noRecall) {
    ai.recall = true;
    sendCommand(state, Cmd.moveTo(e.id, sp.x, sp.z));
    const dodgeS = slotFor(e, 'dodge');
    if (d < 4 && dodgeS) sendCommand(state, Cmd.cast(e.id, dodgeS, { x: -nx, z: -nz }));
    const healS = slotFor(e, 'heal');
    if (healS) sendCommand(state, Cmd.cast(e.id, healS));
    return;
  }

  // 3) Heilen und Schützen
  const healS = slotFor(e, 'heal');
  if (healS && hpF < 0.65 && Math.random() < 0.5 + 0.4 * ai.difficulty) { sendCommand(state, Cmd.cast(e.id, healS)); return; }
  // Unterstützer: verletzte Verbündete in Reichweite heilen (Quellenregen, Himmelsschwall …)
  if (healS && kit[healS].ally && Math.random() < 0.35 + 0.4 * ai.difficulty) {
    const reachH = (kit[healS].castRange || 7) + 1;
    const hurt = state.entities.find((o) => o !== e && o.kind === 'creature' && !o.dead && o.team === e.team && o.hp / o.maxHp < 0.6 && Math.hypot(o.x - e.x, o.z - e.z) <= reachH);
    if (hurt) { sendCommand(state, Cmd.cast(e.id, healS)); return; }
  }
  const guardS = slotFor(e, 'guard');
  if (guardS && d < 4.5 && hpF < 0.9 && Math.random() < 0.15 + 0.2 * ai.difficulty) sendCommand(state, Cmd.cast(e.id, guardS));

  // 4) Angriffs-Fähigkeiten einsetzen, wenn das Ziel in Reichweite ist (mit etwas Zufall)
  const tryAbility = (slot) => {
    if (reach[slot] === undefined || !canCast(e, slot) || d > reach[slot] || Math.random() > 0.55 + 0.4 * ai.difficulty) return false;
    sendCommand(state, Cmd.cast(e.id, slot, kit[slot].aim === 'none' ? null : aimAt(e, t, kit[slot])));
    return true;
  };
  for (const s of attackSlots) if (tryAbility(s)) return;

  // 5) Positionieren: Nahkämpfer gehen ran; sonst mit bereiter Nahkampf-Fähigkeit angreifen oder seitlich ausweichend auf Abstand bleiben
  if (ai.aggroT <= 0) {
    // Nur angreifen, wenn das Ziel schon fast in Reichweite ist – sonst wird man auf dem Weg abgeschossen
    const shortReady = attackSlots.some((s) => reach[s] !== undefined && reach[s] < 4.5 && canCast(e, s) && d < reach[s] + 3);
    ai.aggressive = isMelee || (canCast(e, 'R') && rReach && rReach < 6 && d < rReach + 3 && (thF < 0.6 || Math.random() < 0.5)) || (shortReady && Math.random() < 0.45);
    ai.aggroT = 1 + Math.random();
  }
  const keep = isMelee ? kit.A.range * 0.7 : Math.max(4.5, Math.min(rReach || 99, 9, kit.A.range * 0.8));
  ai.strafeT -= ai.think;
  if (ai.strafeT <= 0) { ai.strafe = Math.random() < 0.5 ? -1 : 1; ai.strafeT = 0.8 + Math.random() * 1.4; }
  let mx, mz;
  if (ai.aggressive || d > keep + 3) { mx = nx; mz = nz; }
  else if (isMelee && d < kit.A.range + t.stats.radius) { mx = -nz * ai.strafe * 0.4; mz = nx * ai.strafe * 0.4; } // am Ziel: dranbleiben
  else if (d < keep - 1.5) { mx = -nx * 0.7 + -nz * ai.strafe * 0.7; mz = -nz * 0.7 + nx * ai.strafe * 0.7; }
  else { mx = -nz * ai.strafe; mz = nx * ai.strafe; }
  if (edgeDist(ARENA, e.x + mx * 2, e.z + mz * 2) > -1.5) { const n = inwardDir(ARENA, e.x, e.z); mx = n.x; mz = n.z; }
  sendCommand(state, Cmd.moveDir(e.id, mx, mz));

  // 6) Normaler Angriff (Nahkampf: direkt aufs Ziel; Fernkampf: mit Vorhalten und etwas Ungenauigkeit)
  if (isMelee) {
    if (d < kit.A.range + t.stats.radius && ai.attackT <= 0 && canCast(e, 'A')) {
      sendCommand(state, Cmd.cast(e.id, 'A', { x: nx, z: nz }));
      ai.attackT = kit.A.cd + Math.random() * 0.35;
    }
  } else if (d < kit.A.range - 0.3 && ai.attackT <= 0 && canCast(e, 'A')) {
    const lead = (d / kit.A.speed) * 0.5;
    const tx = t.x + (t.x - t.px) * 30 * lead, tz = t.z + (t.z - t.pz) * 30 * lead;
    const err = (Math.random() - 0.5) * (0.5 - 0.3 * ai.difficulty);
    const a = Math.atan2(tz - e.z, tx - e.x) + err;
    sendCommand(state, Cmd.cast(e.id, 'A', { x: Math.cos(a), z: Math.sin(a) }));
    ai.attackT = 0.7 + Math.random() * 0.6;
  }
}

// ---------- Lane-KI: farmt Minions, meidet gegnerische Türme, kämpft wenn es sich lohnt ----------
const TR = () => towerRange(); // Turm-Reichweite der aktuellen Karte
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function updateLaneAI(state, ai, dt) {
  const e = state.entities.find((x) => x.id === ai.id);
  if (!e || e.dead || state.over) return;
  ai.lt = (ai.lt || 0) - dt;
  const sp = ARENA.spawns[e.team];
  const dir = e.team === 'blue' ? 1 : -1;
  const hpF = e.hp / e.maxHp;
  const enemies = state.entities.filter((o) => !o.dead && o.team !== e.team && canSee(e, o));
  const enemyTowers = enemies.filter((o) => o.kind === 'tower');
  const allyMinions = state.entities.filter((o) => !o.dead && o.minion && o.team === e.team);
  const underTower = (p) => enemyTowers.find((t) => dist2(t, p) < TR() + 0.6);
  // Türme „tanken“ gerade einen eigenen Minion?
  const towerBusy = (t) => { const tg = state.entities.find((o) => o.id === t.targetId); return tg && tg.minion && tg.team === e.team; };

  // 1) Zurück zur Basis zum Heilen
  if (ai.recall) {
    if (hpF > 0.92) ai.recall = false;
    else { if (ai.lt <= 0) { sendCommand(state, Cmd.moveTo(e.id, sp.x, sp.z)); ai.lt = 0.3; } return; }
  }
  if (hpF < 0.27) { ai.recall = true; sendCommand(state, Cmd.moveTo(e.id, sp.x, sp.z)); const ds = slotFor(e, 'dodge'); if (ds && Math.random() < 0.3) sendCommand(state, Cmd.cast(e.id, ds, { x: -dir, z: 0 })); return; }

  // 2) Ein Turm schießt auf mich → raus aus seiner Reichweite
  const shooter = enemyTowers.find((t) => t.targetId === e.id && dist2(t, e) < TR() + 1.5);
  if (shooter) { sendCommand(state, Cmd.moveDir(e.id, -dir, (e.z > 0 ? -0.3 : 0.3))); return; }

  // 3) Gegnerische Kreatur angreifen, wenn sie nah ist und nicht sicher unter ihrem Turm steht
  const champ = enemies.find((o) => o.kind === 'creature');
  if (champ) {
    const d = dist2(champ, e), chF = champ.hp / champ.maxHp;
    const safeTarget = !underTower(champ) || chF < 0.25;
    if (d < 11 && safeTarget && (hpF > 0.35 || chF < hpF)) {
      ai.pick = () => champ;
      updateAI(state, ai, dt);
      ai.pick = null;
      // nicht unter den gegnerischen Turm laufen
      const t = underTower(e);
      if (t && !towerBusy(t) && chF > 0.25) sendCommand(state, Cmd.moveDir(e.id, -dir, 0));
      return;
    }
  }

  if (ai.lt > 0) return;
  ai.lt = 0.2 + Math.random() * 0.1;
  const kit = kitOf(e);

  // 4) Minions farmen (bevorzugt fast besiegte)
  let best = null, bs = Infinity;
  for (const o of enemies) {
    if (!o.minion) continue;
    const d = dist2(o, e);
    if (d > 12) continue;
    const tw = underTower(o);
    if (tw && !towerBusy(tw)) continue;
    const s = d + (o.hp / o.maxHp) * 4;
    if (s < bs) { bs = s; best = o; }
  }
  // 5) Sonst den Turm/Nexus angreifen, wenn eigene Minions ihn gerade beschäftigen
  if (!best) {
    for (const o of enemies) {
      if (!o.structure || o.dead) continue;
      if (o.needs && state.entities.some((x) => x.key === o.needs && !x.dead)) continue;
      if (o.kind === 'tower' && !towerBusy(o) && !(champ === undefined && hpF > 0.6)) continue;
      if (dist2(o, e) < 14) { best = o; break; }
    }
  }
  if (best) {
    const d = dist2(best, e), reach = best.kind === 'tower' ? Math.min(kit.A.range - 0.6 + best.stats.radius, TR() - 0.4) : kit.A.range - 0.6 + (best.stats.radius || 0);
    const a = { x: (best.x - e.x) / (d || 1), z: (best.z - e.z) / (d || 1) };
    if (d > reach) sendCommand(state, Cmd.moveTo(e.id, best.x - a.x * (reach - 0.5), best.z - a.z * (reach - 0.5)));
    else {
      sendCommand(state, Cmd.stop(e.id));
      if (canCast(e, 'A')) sendCommand(state, Cmd.cast(e.id, 'A', a));
      // Fähigkeit auf eine Gruppe Minions
      const near = enemies.filter((o) => o.minion && dist2(o, best) < 3).length;
      if (near >= 3 && kit.Q.ai === 'attack' && canCast(e, 'Q') && Math.random() < 0.25) sendCommand(state, Cmd.cast(e.id, 'Q', kit.Q.aim === 'none' ? null : (kit.Q.aim === 'point' ? { x: a.x * Math.min(1, d / (kit.Q.castRange || 7)), z: a.z * Math.min(1, d / (kit.Q.castRange || 7)) } : a)));
    }
    return;
  }

  // 6) Position halten: hinter den eigenen Minions, sonst vor dem eigenen Turm
  let frontX;
  if (allyMinions.length) frontX = allyMinions.reduce((m, o) => (dir > 0 ? Math.max(m, o.x) : Math.min(m, o.x)), -dir * 99) - dir * 2.5;
  else {
    const own = state.entities.filter((o) => o.kind === 'tower' && o.team === e.team && !o.dead);
    frontX = own.length ? own.reduce((m, o) => (dir > 0 ? Math.max(m, o.x) : Math.min(m, o.x)), -dir * 99) + dir * 3 : sp.x + dir * 6;
  }
  // nie in die Reichweite eines freien gegnerischen Turms
  for (const t of enemyTowers) if (!towerBusy(t)) frontX = dir > 0 ? Math.min(frontX, t.x - TR() - 1) : Math.max(frontX, t.x + TR() + 1);
  sendCommand(state, Cmd.moveTo(e.id, frontX, Math.sin(state.time * 0.4 + e.id) * 2.5));
}
