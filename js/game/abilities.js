// Fähigkeiten und Talente.
// Jede Fähigkeit ist in den Kreaturen-Daten als Liste von „Schritten“ beschrieben (Fläche, Kegel, Geschoss, Zone, Sprung …).
// Hier steht nur, WIE jeder Schritt-Typ funktioniert. Neue Kreaturen brauchen meist nur neue Daten.
import { emit, newId, nearestEnemy, enemiesOf, stageOf, kitOf, entityById, freshStatus } from './state.js';
import { ARENA } from '../data/config.js';
import { hit, applyDamage, setStatus, knockback } from './combat.js';
import { CONFIG } from '../data/config.js';

const len = (x, z) => Math.hypot(x, z);
const norm = (x, z) => { const l = len(x, z) || 1; return { x: x / l, z: z / l }; };

// ---------- Zielen ----------
// dir: gezogene Richtung (Länge 0..1 = Entfernung bei Ziel-Fähigkeiten), sonst automatisch auf den nächsten Gegner
export function resolveAim(state, e, ab, dir) {
  const reach = (ab.castRange || ab.range || ab.indicator?.len || 6) * (TALENTS[e.def.talent?.id]?.reachMul?.(state, e) || 1);
  // Heil-Fähigkeiten zielen automatisch auf den am stärksten verletzten Verbündeten (oder dich selbst)
  if (ab.ally && !(dir && len(dir.x, dir.z) > 0.12)) {
    let best = e, bf = e.hp / e.maxHp;
    for (const o of alliesOf(state, e)) {
      const f = o.hp / o.maxHp;
      if (o !== e && f < bf && len(o.x - e.x, o.z - e.z) <= reach + 1) { best = o; bf = f; }
    }
    const d = Math.min(reach, len(best.x - e.x, best.z - e.z));
    const n = best === e ? { x: Math.cos(e.facing), z: Math.sin(e.facing) } : norm(best.x - e.x, best.z - e.z);
    return { ...n, point: { x: e.x + n.x * d, z: e.z + n.z * d } };
  }
  if (dir && len(dir.x, dir.z) > 0.12) {
    const n = norm(dir.x, dir.z);
    const mag = Math.min(1, len(dir.x, dir.z));
    return { ...n, point: ab.aim === 'point' ? { x: e.x + n.x * reach * mag, z: e.z + n.z * reach * mag } : null };
  }
  const t = nearestEnemy(state, e, reach + 3);
  if (t) {
    let tx = t.x, tz = t.z;
    if (ab.speed) { // bei Geschossen etwas vorhalten, wenn das Ziel läuft
      const lead = (len(t.x - e.x, t.z - e.z) / ab.speed) * 0.6;
      tx += (t.x - t.px) * 30 * lead; tz += (t.z - t.pz) * 30 * lead;
    }
    const n = norm(tx - e.x, tz - e.z);
    const d = Math.min(reach, len(tx - e.x, tz - e.z));
    return { ...n, point: { x: e.x + n.x * d, z: e.z + n.z * d } };
  }
  let n = { x: Math.cos(e.facing), z: Math.sin(e.facing) };
  if (e.move.mode === 'dir' && len(e.move.x, e.move.z) > 0.1) n = norm(e.move.x, e.move.z);
  return { ...n, point: { x: e.x + n.x * reach * 0.6, z: e.z + n.z * reach * 0.6 } };
}

export function canCast(e, slot) {
  if (slot === 'R' && e.kind === 'creature' && e.level < CONFIG.rUnlockLevel) return false; // R erst ab der ersten Entwicklung
  if (slot === 'A' && (e.tl?.noAtk || 0) > (e.tl?.now || 0)) return false; // Bärenansturm
  return !e.dead && e.cds[slot] <= 0 && e.status.stun <= 0 && e.status.freeze <= 0 && !(e.status.fear > 0) && !e.dash && e.castLockT <= 0.05;
}

// Verbündete Kreaturen (inklusive sich selbst)
export function alliesOf(state, e) {
  return state.entities.filter((o) => o.team === e.team && !o.dead && o.kind === 'creature');
}

// ---------- Kleine Bausteine, die viele Fähigkeiten benutzen ----------
function speedUp(state, t, sp) {
  if (!sp) return;
  t.buffs.speed = Math.max(t.buffs.speed, sp.dur);
  t.buffs.speedMul = Math.max(t.buffs.speed > 0 ? t.buffs.speedMul : 1, sp.mul);
  emit(state, 'fx', { shape: 'buff', x: t.x, z: t.z, id: t.id });
}
function healUnit(state, t, amount) {
  if (t.dead || amount <= 0) return;
  const before = t.hp;
  t.hp = Math.min(t.maxHp, t.hp + amount);
  if (t.hp - before >= 1) emit(state, 'heal', { id: t.id, amount: Math.round(t.hp - before) });
}
function hot(t, h, mul = 1) { if (h) t.hot = { ps: (h.amount * t.maxHp * mul) / h.dur, t: h.dur }; }
// Heil- und Schildstärke aus der Ausrüstung; Heilquelle: Geheilte laufen kurz schneller
const hp = (e) => e?.stats?.healPow || 1;
function boost(state, e, o) { const b = e?.stats?.fx?.boost; if (b && o && !o.dead) speedUp(state, o, { mul: 1 + b, dur: 1.5 }); }
// Schild geben (nimmt den größeren Wert, falls schon einer da ist); fx = Sonder-Eigenschaften des Schilds
function giveShield(state, t, amount, dur, fx = null, by = null) {
  t.shieldHp = Math.max(t.shieldHp || 0, amount);
  t.shieldT = Math.max(t.shieldT || 0, dur);
  t.shieldFx = fx ? { ...fx, by } : null;
  emit(state, 'shield', { id: t.id, amount: Math.round(amount) });
}
function nearestHurtAlly(state, e, r, includeSelf = false) {
  let best = null, bf = 1;
  for (const o of alliesOf(state, e)) {
    if ((!includeSelf && o === e) || len(o.x - e.x, o.z - e.z) > r) continue;
    const f = o.hp / o.maxHp;
    if (f < bf) { bf = f; best = o; }
  }
  return best;
}
export function mark(state, target, by, dur) {
  if (target.dead || target.structure) return;
  target.status.mark = Math.max(target.status.mark, dur);
  target.markBy = by.id;
  emit(state, 'status', { id: target.id, kind: 'mark' });
}
const isMarkedBy = (t, e) => t.status?.mark > 0 && t.markBy === e.id;

// ---------- Welle 2 (08.12.2026): kleine Bausteine ----------
// Schwächung mit eigener Stärke: kind 'out' = macht weniger Schaden, 'in' = nimmt mehr Schaden (own: nur vom Verursacher)
export function debuff(state, t, by, d) {
  if (!t || t.dead || t.structure) return;
  (t.dbf ||= {})[d.kind] = { mul: d.mul, until: state.time + d.dur, by: d.own ? by.id : 0 };
  emit(state, 'status', { id: t.id, kind: d.kind === 'out' ? 'sap' : 'exposed' });
}
// Bluten/Nachbrennen: Schaden über Zeit (total = Fähigkeits-Schadenspunkte), stapelt bis stack-fach
export function addBleed(state, e, t, total, dur, stack = 1) {
  if (!t || t.dead || t.structure || total <= 0) return;
  let amt = total * e.stats.power * CONFIG.hpScale;
  if ((state.rift || state.royale) && t.kind === 'creature') amt *= (CONFIG.pvpMul ?? 1) * (state.royale ? 0.38 : 1);
  const b = t.bleed && t.bleed.t > 0 && t.bleed.by === e.id ? t.bleed : null;
  const left = b ? b.ps * b.t : 0;
  const tot = Math.min(left + amt, amt * stack);
  t.bleed = { ps: tot / dur, t: dur, by: e.id, acc: b ? b.acc : 0 };
}
// Verbündete in Reichweite (zuerst die verletztesten, ohne dich selbst)
function alliesNear(state, e, r, n) {
  return alliesOf(state, e).filter((o) => o !== e && len(o.x - e.x, o.z - e.z) <= r).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, n);
}
// Mauer-Kreise entlang einer Strecke (Lindwurmnebel, Fürstenlanze, Eiswand); solid = Gegner kommen nicht durch
function barrierAlong(state, e, pts, o) {
  for (const p of pts) {
    if (o.solid) state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'wall', fx: o.wallFx || 'smokewall', x: p.x, z: p.z, r: o.solidR || 0.6, t: o.dur, t0: o.dur, wall: true, solid: true, block: !!o.block });
    if (o.dps || o.status) state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: o.fx || 'smoke', x: p.x, z: p.z, r: o.r || 1.1, t: o.dur, t0: o.dur, dps: (o.dps || 0) * stageOf(e).ability, status: o.status });
    else if (o.block && !o.solid) state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'wall', fx: o.wallFx || 'glasswall', x: p.x, z: p.z, r: o.solidR || 0.6, t: o.dur, t0: o.dur, wall: true, block: true });
  }
}
function linePts(cx, cz, dx, dz, width, step = 1.0) {
  const n = Math.max(2, Math.round(width / step) + 1), pts = [];
  for (let i = 0; i < n; i++) { const k = (i / (n - 1) - 0.5) * width; pts.push({ x: cx - dz * k, z: cz + dx * k }); }
  return pts;
}
function arcPts(cx, cz, dx, dz, width, step = 1.0) { // Halbkreis, der sich vom Wirker weg wölbt
  const R = width / Math.PI, n = Math.max(3, Math.round(width / step) + 1), pts = [];
  const ox = cx - dx * R, oz = cz - dz * R, a0 = Math.atan2(dz, dx);
  for (let i = 0; i < n; i++) { const a = a0 - Math.PI / 2 + (Math.PI * i) / (n - 1); pts.push({ x: ox + Math.cos(a) * R, z: oz + Math.sin(a) * R }); }
  return pts;
}
// Mehrere Leute stehen in einer Fläche? Für „Spur“ und Mauern: kleine runde Zonen entlang einer Strecke
function zonesAlong(state, e, from, to, o, side = 0) {
  const dx = to.x - from.x, dz = to.z - from.z, l = len(dx, dz) || 1;
  const px = -dz / l * side, pz = dx / l * side;
  const n = Math.max(2, Math.round(l / (o.r * 1.4)) + 1);
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) : 0;
    state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: o.fx || 'sparktrail',
      x: from.x + dx * k + px, z: from.z + dz * k + pz, r: o.r, t: o.dur, t0: o.dur, dps: (o.dps || 0) * stageOf(e).ability, status: o.status, allySpeed: o.allySpeed, block: !!o.block });
  }
}

export function cast(state, e, slot, dir) {
  const ab = kitOf(e)[slot];
  if (!ab || !canCast(e, slot)) return false;
  const aim = resolveAim(state, e, ab, dir);
  if (ab.aim !== 'none') e.facing = Math.atan2(aim.z, aim.x);
  // Zweiter Einsatz innerhalb des Zeitfensters (z. B. Sonnenblitz)?
  const key = 'rc' + slot;
  const second = ab.recast && e.tl[key] > state.time;
  const prevA = e.tl.lastA ?? -99;
  if (slot === 'A') {
    e.tl.lastA = state.time; // (Roter Buff: Grundangriffe lassen brennen)
    if (e.tl.endOnA > 0 && --e.tl.endOnA <= 0) { e.buffs.speed = 0; e.tl.spark = null; } // Stromflitzer endet
  } else TALENTS[e.def.talent?.id]?.onCast?.(state, e, slot);
  TYPES[ab.type](state, e, ab, aim, slot, second);
  if (ab.recast && !second) {
    e.tl[key] = state.time + ab.recast.window; e.cds[slot] = 0.35;
    e.tl['rp' + slot] = { until: e.tl[key], cd: Math.max(0.35, ab.cd * (1 - (e.stats?.cdr || 0)) - ab.recast.window) }; // ohne zweiten Einsatz: volle Abklingzeit
  } else {
    e.tl[key] = 0; e.tl['rp' + slot] = null;
    const ist = e.stats || {};
    e.cds[slot] = ab.cd * (slot === 'A' ? (e.status.haste > 0 ? 0.6 : 1) * (e.status.lag > 0 ? 1.25 : 1) / (1 + (ist.atkSpd || 0) + w3AtkSpd(state, e)) : 1 - (ist.cdr || 0)); // lag = Rauchschwade
    if (ist.fx?.rTick && slot !== 'A' && slot !== 'R') e.cds.R = Math.max(0, e.cds.R - ist.fx.rTick); // Zeitkristall
    const rh = slot === 'A' && ab.each?.rhythm; // Luftjab: nach drei Angriffen in Folge kommt der vierte schneller
    if (rh) { e.tl.rhN = state.time - prevA <= 2 ? (e.tl.rhN || 0) + 1 : 1; if (e.tl.rhN % rh.n === 0) e.cds.A *= rh.cd; }
    TALENTS[e.def.talent?.id]?.afterCast?.(state, e, slot);
  }
  emit(state, 'cast', { id: e.id, slot, kind: ab.type, dx: aim.x, dz: aim.z });
  return true;
}

export function schedule(state, delay, fn) {
  state.scheduled.push({ at: state.time + delay, fn });
}

// ---------- Geschosse ----------
// o = zusätzliche Eigenschaften: proc (Sonder-Effekt), onMarked, cap/volley (Treffer-Grenze je Salve), kbFirst, endBurst, side …
function spawnProjectile(state, e, a, s, o = {}) {
  const st = stageOf(e);
  const role = e.def.role;
  const side = o.side || s.side || 0;
  const drag = e.status.drag > 0 ? 0.7 : 1; // Greifenböe: eigene Geschosse langsamer
  state.projectiles.push({
    id: newId(state),
    owner: e.id,
    team: e.team,
    element: e.def.element,
    x: e.x + a.x * 0.6 * st.scale - a.z * side,
    z: e.z + a.z * 0.6 * st.scale + a.x * side,
    dx: a.x, dz: a.z,
    speed: s.speed * (role === 'S' ? 1.15 : 1) * (o.speedMul || 1) * drag,
    range: s.range * (role === 'S' ? 1.15 : 1),
    traveled: 0,
    radius: s.radius * (st.scale > 1 ? 1.15 : 1),
    damage: s.damage * (s.sp ? st.ability : 1) * (s.mul || 1),
    pierce: !!s.pierce,          // durchdringt alles (z. B. Sturmschuss)
    pierceLeft: o.pierceLeft || 0, // so viele Ziele darf es noch durchschlagen
    status: s.status || null,
    statusChance: s.statusChance,
    sp: !!s.sp,
    fx: s.fx || 'basic',
    big: st.scale > 1,
    proc: o.proc || null,
    onMarked: o.onMarked || null,
    cap: s.cap || 0, volley: o.volley || 0,
    kbFirst: s.kbFirst || 0,
    endBurst: s.endBurst || null,
    haunt: s.haunt || 0,
    chainJump: s.chainJump || null,
    minor: !!o.minor,
    far: s.far || null,            // Bonus nach langer Flugstrecke (Eisfeder, Frostpfeil)
    stack: s.stack || null,        // stapelnde Wirkung (Federfächer)
    each: !!o.each,                // Grundangriff mit Wirkung bei jedem Treffer
    ret: !!s.ret,                  // Bumerang (Welle 2)
  });
}

// Wird von der Simulation aufgerufen, wenn ein Geschoss ein Ziel getroffen hat
export function onProjectileHit(state, owner, target, p) {
  if (!owner) return;
  if (p.kbFirst && !p._kbDone) { p._kbDone = true; setStatus(state, target, owner, 'push', 0, { x: target.x - p.dx, z: target.z - p.dz }); }
  if (p.haunt && !target.structure) { target.status.haunt = Math.max(target.status.haunt, p.haunt); target.hauntBy = owner.id; emit(state, 'status', { id: target.id, kind: 'haunt' }); }
  if (p.chainJump) { // Ätherfessel: springt auf einen zweiten nahen Gegner
    let best = null, bd = p.chainJump.r;
    for (const o of enemiesOf(state, owner)) { const d = len(o.x - target.x, o.z - target.z); if (o !== target && d < bd) { bd = d; best = o; } }
    if (best) { setStatus(state, best, owner, 'root', p.chainJump.root); emit(state, 'fx', { shape: 'chainlink', x: target.x, z: target.z, x2: best.x, z2: best.z, element: owner.def.element, id: owner.id }); }
  }
  if (p._far && p.far?.status && !target.structure) setStatus(state, target, owner, p.far.status[0], p.far.status[1]);
  if (p.stack && !target.structure) {
    const st = ((target.stk ||= {})[p.stack.key] ||= { n: 0, until: 0 });
    if (state.time > st.until) st.n = 0;
    st.n++; st.until = state.time + 3;
    if (p.stack.at && st.n >= p.stack.at.n) { st.n = 0; setStatus(state, target, owner, p.stack.at.status[0], p.stack.at.status[1]); }
  }
  if (p.each) eachHit(state, owner, target, kitOf(owner).A);
  if (p.proc) applyProc(state, owner, target, p.proc, { dx: p.dx, dz: p.dz, damage: p.damage, fx: p.fx });
  if (p.onMarked && isMarkedBy(target, owner)) applyMarkedEffects(state, owner, target, p.onMarked);
}

// Wird aufgerufen, wenn ein Geschoss endet (Reichweite oder Aufprall)
export function onProjectileEnd(state, p) {
  if (!p.endBurst) return;
  const owner = state.entities.find((x) => x.id === p.owner);
  if (!owner || owner.dead) return;
  emit(state, 'fx', { shape: 'circle', fx: 'crystalburst', x: p.x, z: p.z, r: p.endBurst.r, element: owner.def.element, id: owner.id });
  for (const o of enemiesOf(state, owner)) if (len(o.x - p.x, o.z - p.z) <= p.endBurst.r + o.stats.radius) hit(state, owner, o, p.endBurst.damage * stageOf(owner).ability, { sp: true, from: { x: p.x, z: p.z } });
}

function applyMarkedEffects(state, e, t, m) {
  if (m.status) setStatus(state, t, e, m.status[0], m.status[1]);
}

// ---------- Sonder-Effekte des Grundangriffs („jeder dritte/vierte Treffer“) ----------
function applyProc(state, e, t, pr, info = {}) {
  const st = stageOf(e);
  const base = (info.damage || kitOf(e).A.damage) * (pr.mul ? 1 / pr.mul : 1);
  if (pr.status) setStatus(state, t, e, pr.status[0], pr.status[1]);
  if (pr.mark) mark(state, t, e, pr.mark);
  if (pr.healIfMarked && isMarkedBy(t, e)) healUnit(state, e, pr.healIfMarked * e.maxHp * hp(e));
  if (pr.splash) {
    emit(state, 'fx', { shape: 'circle', fx: 'nova', x: t.x, z: t.z, r: pr.splash.r, element: e.def.element, id: e.id });
    for (const o of enemiesOf(state, e)) if (o !== t && len(o.x - t.x, o.z - t.z) <= pr.splash.r + o.stats.radius) hit(state, e, o, base * pr.splash.mul, { from: { x: t.x, z: t.z }, statusChance: pr.splash.status ? 1 : 0, status: pr.splash.status || null, sp: !!pr.splash.status });
    if (pr.splash.status && !t.dead) setStatus(state, t, e, pr.splash.status[0], pr.splash.status[1]);
  }
  if (pr.bounce) { // springt auf weitere nahe Ziele über
    let from = t; const done = new Set([t.id]);
    for (let i = 0; i < pr.bounce.n; i++) {
      let best = null, bd = pr.bounce.r;
      for (const o of enemiesOf(state, e)) { const d = len(o.x - from.x, o.z - from.z); if (!done.has(o.id) && d < bd) { bd = d; best = o; } }
      if (!best) break;
      done.add(best.id);
      emit(state, 'fx', { shape: 'chainlink', x: from.x, z: from.z, x2: best.x, z2: best.z, element: e.def.element, id: e.id });
      hit(state, e, best, base * Math.pow(pr.bounce.mul, i + 1), { statusChance: 0, from: { x: from.x, z: from.z } });
      from = best;
    }
  }
  if (pr.follow) schedule(state, 0.15, () => { if (!t.dead && !e.dead) { hit(state, e, t, base * pr.follow.mul, { statusChance: 0, from: { x: e.x, z: e.z } }); emit(state, 'fx', { shape: 'melee', fx: kitOf(e).A.type === 'melee' ? 'kick' : 'spark', element: e.def.element, id: e.id, x: t.x, z: t.z, dx: 0, dz: 0, hit: true }); } });
  if (pr.behind) { // Druckwelle hinter dem Ziel
    const n = norm(t.x - e.x, t.z - e.z);
    emit(state, 'fx', { shape: 'rect', fx: 'windfront', x: t.x, z: t.z, dx: n.x, dz: n.z, len: pr.behind.len, width: pr.behind.width, element: e.def.element, id: e.id });
    for (const o of enemiesOf(state, e)) {
      if (o === t) continue;
      const rx = o.x - t.x, rz = o.z - t.z, along = rx * n.x + rz * n.z, side = Math.abs(rx * n.z - rz * n.x);
      if (along >= 0 && along <= pr.behind.len + o.stats.radius && side <= pr.behind.width / 2 + o.stats.radius) hit(state, e, o, base * pr.behind.mul, { from: { x: t.x, z: t.z }, statusChance: pr.behind.status ? 1 : 0, status: pr.behind.status || null, sp: !!pr.behind.status });
    }
  }
  if (pr.split && info.dx !== undefined) { // teilt sich nach dem Treffer in kleinere Geschosse
    const a0 = Math.atan2(info.dz, info.dx);
    const sp = pr.split;
    const volley = sp.cap ? newId(state) : 0; // Splitter: höchstens cap Treffer je Ziel
    if (volley) (state.volleys ||= {})[volley] = {};
    for (let i = 0; i < sp.n; i++) {
      const a = a0 + (i - (sp.n - 1) / 2) * (sp.spread || 0.7);
      const ab = kitOf(e).A;
      const fake = { x: t.x - Math.cos(a) * 0.2, z: t.z - Math.sin(a) * 0.2 };
      state.projectiles.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, x: fake.x + Math.cos(a) * (t.stats.radius + 0.4), z: fake.z + Math.sin(a) * (t.stats.radius + 0.4),
        dx: Math.cos(a), dz: Math.sin(a), speed: sp.speed || ab.speed || 11, range: sp.range || 4, traveled: 0, radius: 0.25, damage: base * sp.mul, pierce: !!sp.pierce,
        status: sp.status || null, statusChance: sp.status ? 1 : 0, sp: !!sp.status, fx: sp.fx || info.fx || ab.fx, big: false, hitIds: [t.id], minor: true, volley, cap: sp.cap || 0 });
    }
  }
  if (pr.healMissing && e.hp / e.maxHp < pr.healMissing.below) healUnit(state, e, pr.healMissing.frac * (e.maxHp - e.hp) * hp(e)); // Eispranke
  if (pr.kb && !t.structure) knockback(t, { x: e.x, z: e.z }, pr.kb);
  if (pr.healSelf) healUnit(state, e, pr.healSelf * e.maxHp * hp(e));
  if (pr.healAlly) { const a = nearestHurtAlly(state, e, 7, true); if (a) { healUnit(state, a, pr.healAlly * a.maxHp * hp(e)); boost(state, e, a); } }
  if (pr.shieldSelf) giveShield(state, e, pr.shieldSelf.amount * e.maxHp * st.ability * hp(e), pr.shieldSelf.dur);
  if (pr.speedSelf) speedUp(state, e, pr.speedSelf);
  if (pr.allySpeed) for (const o of alliesOf(state, e)) if (o !== e && len(o.x - e.x, o.z - e.z) <= pr.allySpeed.r) speedUp(state, o, pr.allySpeed);
  if (pr.cloud) state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: 'dust', x: t.x, z: t.z, r: pr.cloud.r, t: pr.cloud.dur, t0: pr.cloud.dur, status: ['blind', 0.4] });
}

// ---------- Welle 1: Wirkungen bei JEDEM Grundangriff (ab.each) ----------
// Faktor vor dem Treffer (Nachsetzen, Gegenstoß, Abstand)
export function preMul(state, e, t, ab, p = null) {
  const ea = ab?.each;
  if (!ea || !t) return 1;
  let m = 1;
  if (ea.stackSame) { // Hornstöße: Treffer in Folge auf dasselbe Ziel werden stärker
    if (e.tl.ssId !== t.id || state.time - (e.tl.ssT || 0) > 3) { e.tl.ssId = t.id; e.tl.ssN = 0; }
    e.tl.ssT = state.time;
    m *= 1 + Math.min(ea.stackSame.max, ea.stackSame.per * e.tl.ssN);
    e.tl.ssFull = ea.stackSame.per * e.tl.ssN >= ea.stackSame.max - 1e-6;
    e.tl.ssN++;
  }
  if (ea.onHurt && ((e.tl.ohT || 0) > state.time || (ea.onHurt.depot && e.depot && e.depot.until > state.time))) { m *= ea.onHurt.mul; e.tl.ohT = 0; e.tl.ohHit = true; } // Felsdeckung / Polsterpranke
  if (ea.moved && (e.tl.mv || 0) >= ea.moved.d) { m *= ea.moved.mul; e.tl.mv = 0; } // Dornenkralle: nach Laufen oder Sprung
  if (ea.vsSlow && (t.status.slow > 0 || t.status.gust > 0 || t.status.mire > 0)) m *= ea.vsSlow; // Kaiserstaub
  if (ea.far && p && p.traveled >= p.range * ea.far.frac) m *= ea.far.mul; // Eisfeder: aus großer Entfernung
  if (p && p.far && p.traveled >= p.far.d) { m *= p.far.mul; p._far = true; } // Frostpfeil
  // ---- Welle 3 ----
  if (ea.cleave) { const n = enemiesOf(state, e).filter((o) => o !== t && !o.structure && len(o.x - t.x, o.z - t.z) <= ea.cleave.r + o.stats.radius).length; m *= 1 + Math.min(ea.cleave.max, ea.cleave.per * n); } // Magmahorn
  if (ea.vsShield && t.shieldHp > 0) m *= ea.vsShield; // Plattenhieb
  if (ea.flee && ((t.x - t.px) * (t.x - e.x) + (t.z - t.pz) * (t.z - e.z)) > 1e-4) m *= ea.flee; // Perlschuss: Ziel läuft weg
  if (ea.lowMul && t.hp / t.maxHp < ea.lowMul.below) m *= ea.lowMul.mul; // Maskenkralle
  if (ea.vsOwnSlow && t.slowBy === e.id && (t.status.slow > 0 || t.status.gust > 0 || t.status.mire > 0 || (t.w3chill && t.w3chill.until > state.time))) m *= ea.vsOwnSlow; // Eisklatscher
  return m;
}
// Schaden von Geschossen (aus sim.js aufgerufen)
export function projDamageMul(state, owner, target, p) {
  if (!owner || target.structure) return 1;
  return preMul(state, owner, target, p.each ? kitOf(owner).A : { each: {} }, p);
}
function eachHit(state, e, t, ab) {
  const ea = ab?.each;
  if (ea && t && t.dead && !t.structure) { // Welle 3: Ziel erledigt
    if (ea.killHaste) e.cds.A *= 1 - ea.killHaste; // Giftbiss: nächster Angriff schneller
    if (ea.killSpeed) speedUp(state, e, ea.killSpeed);
  }
  if (ea?.asStack) addCheek(state, e, ea.asStack); // Backenfunke: Angriffstempo stapeln
  if (ea?.cleaveHeal && !t?.structure) { const n = enemiesOf(state, e).filter((o) => len(o.x - e.x, o.z - e.z) <= 2.6 + o.stats.radius).length; if (n >= ea.cleaveHeal.n) healUnit(state, e, ea.cleaveHeal.frac * e.maxHp * hp(e)); } // Kraterhorn
  if (!ea || !t || t.dead && !ea.speedSelf) return;
  if (ea.nearGuard && len(t.x - e.x, t.z - e.z) <= ea.nearGuard.r + t.stats.radius) { // Basaltschlag
    e.guardMul = e.guardT > 0 ? Math.min(e.guardMul, ea.nearGuard.mul) : ea.nearGuard.mul; e.guardT = Math.max(e.guardT, ea.nearGuard.dur); e.guardFx ||= {};
  }
  if (ea.speedSelf) { // Wellenpfoten (stapelt bis cap)
    const sp = ea.speedSelf, cur = e.buffs.speed > 0 ? e.buffs.speedMul : 1;
    e.buffs.speed = Math.max(e.buffs.speed, sp.dur);
    e.buffs.speedMul = Math.max(cur, Math.min(sp.cap || sp.mul, sp.stack ? cur + (sp.mul - 1) : sp.mul));
  }
  if (ea.shieldAlly) { const a = nearestHurtAlly(state, e, 7, false); if (a) giveShield(state, a, ea.shieldAlly.amount * e.maxHp * hp(e), ea.shieldAlly.dur); }
  if (t.dead || t.structure) return;
  if (ea.status) setStatus(state, t, e, ea.status[0], ea.status[1]);
  if (ea.stackStatus) { // Pollenstaub: n Treffer auf dasselbe Ziel
    if (e.tl.stId !== t.id || state.time - (e.tl.stT || 0) > 3) { e.tl.stId = t.id; e.tl.stN = 0; }
    e.tl.stT = state.time; e.tl.stN++;
    if (e.tl.stN >= ea.stackStatus.n) {
      e.tl.stN = 0;
      if (ea.stackStatus.status) setStatus(state, t, e, ea.stackStatus.status[0], ea.stackStatus.status[1]);
      if (ea.stackStatus.debuff) debuff(state, t, e, ea.stackStatus.debuff); // Rauchbiss
    }
  }
  // ---- Welle 2 ----
  if (ea.bleed) addBleed(state, e, t, ab.damage * ea.bleed.frac, ea.bleed.dur, ea.bleed.stack || 1); // Glutgeweih, Dornenkralle
  if (ea.debuff) debuff(state, t, e, ea.debuff);
  if (ea.duel) { // Grabklang: erster Treffer markiert, zweiter heilt
    if (isMarkedBy(t, e)) {
      t.status.mark = 0; healUnit(state, e, ea.duel.heal * e.maxHp * hp(e));
      if (ea.duel.ally) { const a = nearestHurtAlly(state, e, 7, false); if (a) healUnit(state, a, ea.duel.heal * a.maxHp * hp(e)); }
    } else mark(state, t, e, ea.duel.dur);
  }
  if (ea.capBounce && e.buffs.speed > 0 && e.buffs.speedMul >= (ea.speedSelf?.cap || 1.1) - 1e-3) { // Säbelschweif: bei vollem Tempo springt der Treffer über
    let best = null, bd = ea.capBounce.r;
    for (const o of enemiesOf(state, e)) { const d = len(o.x - t.x, o.z - t.z); if (o !== t && d < bd) { bd = d; best = o; } }
    if (best) { emit(state, 'fx', { shape: 'chainlink', x: t.x, z: t.z, x2: best.x, z2: best.z, element: e.def.element, id: e.id }); hit(state, e, best, ab.damage * ea.capBounce.mul, { statusChance: 0, from: { x: t.x, z: t.z } }); }
  }
  if (ea.healVsCC && (t.status.root > 0 || t.status.stun > 0 || t.status.slow > 0 || t.status.freeze > 0 || t.status.mire > 0) && state.time >= (e.tl.hvc || 0)) {
    e.tl.hvc = state.time + ea.healVsCC.cd; healUnit(state, e, ea.healVsCC.amount * e.maxHp * hp(e));
  }
  if (ea.onHurt?.kb && e.tl.ohHit) { e.tl.ohHit = false; setStatus(state, t, e, 'push', 0, { x: e.x, z: e.z }); }
  if (ea.lowSlow && t.hp / t.maxHp < ea.lowMul?.below) setStatus(state, t, e, 'gust', ea.lowSlow); // Phantomkralle
  if (ea.cheekBounce && e.tl.cheeks) { let best = null, bd = 3.5; for (const o of enemiesOf(state, e)) { const d = len(o.x - t.x, o.z - t.z); if (o !== t && d < bd) { bd = d; best = o; } } if (best) { emit(state, 'fx', { shape: 'chainlink', x: t.x, z: t.z, x2: best.x, z2: best.z, element: e.def.element, id: e.id }); hit(state, e, best, ab.damage * ea.cheekBounce, { statusChance: 0, from: { x: t.x, z: t.z } }); } } // Donnerfunke
  if (ea.stackSame?.fullStatus && e.tl.ssFull) setStatus(state, t, e, ea.stackSame.fullStatus[0], ea.stackSame.fullStatus[1]);
}

// Gegner in Zielrichtung (für Einzelziel-Attacken). noBig: keine Bauwerke/Bosse (Packen, Tauschen, Werfen)
function pickEnemy(state, e, ctx, range, noBig = false) {
  const a0 = Math.atan2(ctx.z, ctx.x);
  let best = null, bs = Infinity;
  for (const o of enemiesOf(state, e)) {
    if (o.seen && o.seen[e.team] === false) continue;
    if (noBig && (o.immobile || o.structure || o.def?.role === 'BOSS')) continue;
    const d = len(o.x - e.x, o.z - e.z);
    if (d > range + o.stats.radius) continue;
    let da = Math.atan2(o.z - e.z, o.x - e.x) - a0;
    da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
    const score = d + da * 2 + (o.kind === 'creature' ? 0 : 1.5); // Kreaturen bevorzugt
    if (score < bs) { bs = score; best = o; }
  }
  return best;
}
function doThrow(state, e, t, ctx, s, dmg) {
  const L = s.dist;
  const to = { x: e.x + ctx.x * L, z: e.z + ctx.z * L };
  emit(state, 'fx', { shape: 'dash', x: t.x, z: t.z, dx: ctx.x, dz: ctx.z, len: L, element: e.def.element, id: e.id });
  t.x = to.x; t.z = to.z; t.kx = t.kz = 0;
  emit(state, 'fx', { shape: 'circle', fx: 'quake', x: to.x, z: to.z, r: s.splashR || 2, element: e.def.element, id: e.id });
  hit(state, e, t, dmg, { sp: true, status: ['stun', s.stun || 1], statusChance: 1, from: { x: e.x, z: e.z } });
  if (s.splashR) for (const o of enemiesOf(state, e)) if (o !== t && len(o.x - to.x, o.z - to.z) <= s.splashR + o.stats.radius) hit(state, e, o, dmg * (s.splashMul || 0.5), { sp: true, from: to });
}
// Verbündete in der Nähe stärken (Ankunft des Windgleiters, Druckblase)
function allyBuff(state, e, s, c) {
  let list = alliesOf(state, e).filter((o) => (s.self || o !== e) && len(o.x - c.x, o.z - c.z) <= s.r + o.stats.radius);
  if (s.max) list = [e, ...list.filter((o) => o !== e).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)].filter((o) => list.includes(o)).slice(0, s.max);
  for (const o of list) {
    if (s.speed) speedUp(state, o, s.speed);
    if (s.shield) giveShield(state, o, s.shield * e.maxHp * stageOf(e).ability * hp(e), s.shieldDur || 2, s.shieldFx || null, e.id);
    if (s.split) giveShield(state, o, (s.split / list.length) * e.maxHp * stageOf(e).ability * hp(e), s.shieldDur || 2, s.shieldFx ? { ...s.shieldFx } : null, e.id); // Flammenschild: auf alle verteilt
    if (s.shield || s.split) emit(state, 'fx', { shape: 'shield', x: o.x, z: o.z, element: e.def.element, id: e.id });
  }
}

// ---------- Ausführung der Schritte ----------
function runStep(state, e, s, ctx) {
  if (e.dead) return;
  if (s.k === 'dash' && s.at && (e.status.stun > 0 || e.status.freeze > 0 || e.status.root > 0)) return; // spätere Sprünge einer Serie fallen aus
  const st = stageOf(e);
  const area = st.area;
  const dmg = (s.damage || 0) * st.ability * (s.finisher ? st.finisher : 1);
  const center = () => {
    let c;
    if (s.center === 'point') c = { ...ctx.point };
    else if (s.center === 'front') c = { x: e.x + ctx.x * (s.dist || 3), z: e.z + ctx.z * (s.dist || 3) };
    else if (s.center === 'retarget') {
      const t = nearestEnemy(state, e, (ctx.reach || 7) + 3);
      const base = t ? { x: t.x, z: t.z } : ctx.point;
      const j = s.jitter || 0;
      c = { x: base.x + (Math.random() - 0.5) * j, z: base.z + (Math.random() - 0.5) * j };
    } else c = { x: e.x, z: e.z };
    if (s.offset) { c.x += ctx.x * s.offset; c.z += ctx.z * s.offset; } // versetzt in Zielrichtung
    return c;
  };
  const base = { element: e.def.element, id: e.id, fx: s.fx };
  const hitOpts = (from) => ({ sp: true, status: s.status, statusChance: s.statusChance, kb: s.kb, pull: s.pull, from, pen: s.pen || 0 });
  // Gemeinsame Zusatz-Effekte nach einem Treffer
  const after = (o) => {
    if (s.slow && !o.dead) setStatus(state, o, e, 'slow', s.slow);
    if (s.drag && !o.dead && !o.structure) { o.status.drag = Math.max(o.status.drag, s.drag); emit(state, 'status', { id: o.id, kind: 'drag' }); }
    ctx.hits ||= {};
    ctx.hits[o.id] = (ctx.hits[o.id] || 0) + 1;
    if (o.dead || o.structure) return;
    if (s.rehit) o.rehit = { by: e.id, until: state.time + s.rehit.window, root: s.rehit.root }; // Saugnapfgriff: zweiter Treffer hält fest
    if (s.debuff) debuff(state, o, e, s.debuff);
    if (s.debuffSplash) for (const p of enemiesOf(state, e)) if (p !== o && len(p.x - o.x, p.z - o.z) <= s.debuffSplash) debuff(state, p, e, s.debuff);
    if (s.bleed) addBleed(state, e, o, s.bleed.dmg * st.ability, s.bleed.dur, s.bleed.stack || 1);
    if (s.also) setStatus(state, o, e, s.also[0], s.also[1]);
    if (s.chill) applyChill(state, o, e, s.chill); // Eisatem
    if (s.sidePush && !o.immobile) { const k = s.sidePush * 8 * (TALENTS[o.def?.talent?.id]?.kbMul || 1); o.kx += -ctx.z * k; o.kz += ctx.x * k; } // Seitenböe
    if (s.fear) setStatus(state, o, e, 'fear', s.fear); // Mondmaske
  };
  // Ziel steht in einer eigenen Zone mit Kennung (z. B. unter der Gewitterwolke)?
  const inTag = (o) => s.zoneTag && state.zones.some((z) => z.tag === s.zoneTag && z.owner === e.id && len(o.x - z.x, o.z - z.z) < z.r + o.stats.radius);

  switch (s.k) {
    case 'area': {
      const c = center();
      const r = s.radius * area;
      let dmgA = dmg, cheekSt = null;
      if (s.perBuff) dmgA += s.perBuff.dmg * st.ability * Math.min(s.perBuff.max, buffCount(state, e)); // Hamsterladung
      if (s.cheek && e.tl.cheeks) { e.tl.cheeks = false; cheekSt = s.cheek.status; emit(state, 'talent', { id: e.id, name: 'Backen entladen!' }); }
      emit(state, 'fx', { ...base, shape: 'circle', x: c.x, z: c.z, r, band: s.band });
      for (const o of enemiesOf(state, e)) {
        const d = len(o.x - c.x, o.z - c.z);
        const inside = s.band ? Math.abs(d - r) <= s.band / 2 + o.stats.radius : d <= r + o.stats.radius;
        if (!inside) continue;
        if (s.once) { ctx.once ||= {}; const k = s.once + o.id; if (ctx.once[k]) continue; ctx.once[k] = true; } // z. B. Angst nur einmal je Gegner
        const before = (ctx.hits && ctx.hits[o.id]) || 0;
        if (inTag(o)) { // Donnerstoß unter der Wolke: Betäubung statt Rückstoß
          if (dmg > 0) hit(state, e, o, dmg * (s.zoneMul || 1), { ...hitOpts(c), kb: 0, status: null, statusChance: 0 });
          setStatus(state, o, e, s.zoneStatus[0], s.zoneStatus[1]);
        } else if (dmgA > 0) hit(state, e, o, dmgA, hitOpts(c));
        else {
          if (s.status && o.invulT <= 0) setStatus(state, o, e, s.status[0], s.status[1]);
          if (s.kb && o.invulT <= 0 && !o.immobile) setStatus(state, o, e, 'push', 0, c);
        }
        after(o);
        if (cheekSt && !o.dead) setStatus(state, o, e, cheekSt[0], cheekSt[1]);
        if (s.ifHits && before + 1 >= s.ifHits.n) setStatus(state, o, e, s.ifHits.status[0], s.ifHits.status[1]);
      }
      break;
    }
    case 'cone': {
      const r = s.len * area;
      emit(state, 'fx', { ...base, shape: 'cone', x: e.x, z: e.z, dx: ctx.x, dz: ctx.z, len: r, half: s.half });
      const a0 = Math.atan2(ctx.z, ctx.x);
      for (const o of enemiesOf(state, e)) {
        const d = len(o.x - e.x, o.z - e.z);
        if (d > r + o.stats.radius) continue;
        let da = Math.atan2(o.z - e.z, o.x - e.x) - a0;
        da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
        if (da <= s.half + Math.atan2(o.stats.radius, Math.max(d, 0.1))) { hit(state, e, o, dmg * (s.edgeMul ? 1 - (1 - s.edgeMul) * Math.min(1, d / r) : 1) * (s.innerMul && d < s.innerMul.r * area ? s.innerMul.mul : 1), hitOpts({ x: e.x, z: e.z })); after(o); }
      }
      break;
    }
    case 'rect': {
      const L = s.len * area, W = s.width * area;
      const ox = s.fromCast && ctx.ox !== undefined ? ctx.ox : e.x, oz = s.fromCast && ctx.oz !== undefined ? ctx.oz : e.z; // Arktisschneise: Streifen bleibt, wo er entstand
      const sx = ox - ctx.z * (s.side || 0), sz = oz + ctx.x * (s.side || 0); // seitlich versetzt (parallele Strahlen)
      emit(state, 'fx', { ...base, shape: 'rect', x: sx, z: sz, dx: ctx.x, dz: ctx.z, len: L, width: W });
      ctx.rectHits ||= new Set();
      for (const o of enemiesOf(state, e)) {
        const rx = o.x - sx, rz = o.z - sz;
        const along = rx * ctx.x + rz * ctx.z, side = Math.abs(rx * ctx.z - rz * ctx.x);
        if (along >= -o.stats.radius && along <= L + o.stats.radius && side <= W / 2 + o.stats.radius) {
          if (s.side && ctx.rectHits.has(o.id)) continue; // Überlappung zählt nicht doppelt
          const idx = ctx.rectHits.size;
          ctx.rectHits.add(o.id);
          const far = s.farDrop ? Math.max(0.5, 1 - s.farDrop.per * Math.max(0, along - s.farDrop.from)) : 1; // Doppeldecker: ab 5 m schwächer
          if (dmg > 0) hit(state, e, o, dmg * far * (s.falloff ? Math.max(0.4, 1 - s.falloff * idx) : 1), hitOpts({ x: o.x - ctx.x, z: o.z - ctx.z }));
          else if (s.status) setStatus(state, o, e, s.status[0], s.status[1]);
          after(o);
        }
      }
      if (s.leave) zonesAlong(state, e, { x: sx + ctx.x * 0.6, z: sz + ctx.z * 0.6 }, { x: sx + ctx.x * L, z: sz + ctx.z * L }, s.leave); // Strahlschneise: Strudelstreifen
      if (s.endBurst) onProjectileEnd(state, { owner: e.id, x: sx + ctx.x * L, z: sz + ctx.z * L, endBurst: s.endBurst });
      if (s.endWall) barrierAlong(state, e, linePts(sx + ctx.x * L, sz + ctx.z * L, ctx.x, ctx.z, s.endWall.width || 3, 0.9), { dur: s.endWall.dur, block: true, solidR: 0.55, wallFx: 'glasswall' }); // Fürstenlanze
      break;
    }
    case 'wallzone': { // stehen bleibende Front (z. B. Himmelswall)
      const L = s.len * area;
      zonesAlong(state, e, { x: e.x + ctx.x * L * 0.5 - ctx.z * s.width * 0.3, z: e.z + ctx.z * L * 0.5 + ctx.x * s.width * 0.3 },
        { x: e.x + ctx.x * L * 0.5 + ctx.z * s.width * 0.3, z: e.z + ctx.z * L * 0.5 - ctx.x * s.width * 0.3 }, { r: L / 2.5, dur: s.dur, status: s.status, fx: s.fx, dps: s.dps, block: s.block });
      break;
    }
    case 'points': {
      const pts = [];
      const c = center();
      if (s.pattern === 'ring') {
        for (let i = 0; i < s.n; i++) { const a = (i / s.n) * Math.PI * 2; pts.push({ x: c.x + Math.cos(a) * s.dist * area, z: c.z + Math.sin(a) * s.dist * area, delay: 0 }); }
      } else {
        const a0 = Math.atan2(ctx.z, ctx.x);
        for (const ao of s.angles || [0]) for (let i = 0; i < s.n; i++) {
          const d = (s.n > 1 ? s.d0 + (s.d1 - s.d0) * (i / (s.n - 1)) : s.d0) * area;
          pts.push({ x: e.x + Math.cos(a0 + ao) * d, z: e.z + Math.sin(a0 + ao) * d, delay: i * (s.gap || 0) });
        }
      }
      const hitN = {};
      pts.forEach((p, k) => {
        const R = (s.radii ? s.radii[k] ?? s.radius : s.radius) * (s.radii ? area : 1);
        const m = s.muls ? s.muls[k] ?? 1 : 1;
        const last = k === pts.length - 1;
        const go = () => {
          if (e.dead) return;
          emit(state, 'fx', { ...base, shape: s.big ? 'circle' : 'spike', x: p.x, z: p.z, r: R });
          if (s.wall) state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'wall', fx: s.fx, x: p.x, z: p.z, r: s.radius, t: s.wall, t0: s.wall, wall: true });
          if (s.leave) state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: s.leave.fx || 'firetrail', x: p.x, z: p.z, r: R, t: s.leave.dur, t0: s.leave.dur, dps: (s.leave.dps || 0) * st.ability, status: s.leave.status });
          for (const o of enemiesOf(state, e)) {
            if ((hitN[o.id] || 0) >= (s.perTarget || 1) || len(o.x - p.x, o.z - p.z) > R + o.stats.radius) continue;
            hitN[o.id] = (hitN[o.id] || 0) + 1;
            hit(state, e, o, dmg * m, { ...hitOpts(p), kb: last && s.lastKb ? s.lastKb : s.kb });
            if (last && s.lastStatus) setStatus(state, o, e, s.lastStatus[0], s.lastStatus[1]);
          }
        };
        const delay = s.seqGap ? k * s.seqGap : p.delay;
        if (delay > 0) schedule(state, delay, go); else go();
      });
      break;
    }
    case 'proj': {
      const n = (e.stage > 0 && s.evolvedN) || s.n || 1;
      const a0 = Math.atan2(ctx.z, ctx.x);
      const spread = s.spread * (n > 3 ? 0.75 : 1);
      const volley = s.cap ? newId(state) : 0;
      if (volley) (state.volleys ||= {})[volley] = {};
      for (let i = 0; i < n; i++) {
        const a = a0 + (i - (n - 1) / 2) * spread;
        const mid = i === (n - 1) / 2 || (n % 2 === 0 && false);
        spawnProjectile(state, e, { x: Math.cos(a), z: Math.sin(a) }, { ...s, damage: s.damage * (s.finisher ? st.finisher : 1), sp: true },
          { volley, pierceLeft: s.pierceN || ((s.pierceMid && mid) || s.pierce1 ? 1 : 0), side: s.side, proc: s.proc || null });
      }
      break;
    }
    case 'zone': {
      const c = center();
      const z = { id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: s.fx, x: c.x, z: c.z,
        r: s.radius * area, band: s.band, t: s.dur, t0: s.dur, dps: (s.dps || 0) * st.ability, status: s.status, pullSpeed: s.pullSpeed, follow: s.follow, loose: s.loose, reveal: s.reveal,
        heal: s.heal || 0, allySpeed: s.allySpeed || null, onEnter: s.onEnter || null, weak: !!s.weak,
        noDash: !!s.noDash, projShield: s.projShield || 0, allyGuard: s.allyGuard || 0, after: s.after || null, endBurst: s.endBurst || null,
        vx: s.drift ? ctx.x * s.drift : 0, vz: s.drift ? ctx.z * s.drift : 0, driftT: s.driftT || 0,
        tag: s.tag || null, dx: ctx.x, dz: ctx.z, store: s.store ? { ...s.store, stored: 0 } : null, mercy: s.mercy || null,
        pulse: s.pulse ? { ...s.pulse, left: s.pulse.n, acc: s.pulse.every * 0.6, damage: s.pulse.damage * st.ability } : null };
      state.zones.push(z);
      emit(state, 'fx', { ...base, shape: 'zone', x: c.x, z: c.z, r: z.r });
      break;
    }
    case 'dash': {
      let d = s.dist * (e.stage > 0 ? 1.1 : 1);
      let dir = { x: ctx.x, z: ctx.z };
      if (s.follow === 'move' && e.move.mode === 'dir' && len(e.move.x, e.move.z) > 0.2) dir = norm(e.move.x, e.move.z); // Rutschpartie: mit dem Joystick lenken
      if (s.rot) { // Hakenschlag: zur Seite abknicken (weg vom nächsten Gegner)
        let sg = 1;
        if (s.rotAway) { const t = nearestEnemy(state, e, 9); if (t) sg = ((t.x - e.x) * -dir.z + (t.z - e.z) * dir.x) > 0 ? -1 : 1; }
        const a = Math.atan2(dir.z, dir.x) + s.rot * sg; dir = { x: Math.cos(a), z: Math.sin(a) };
      }
      if (s.curve) { const a = Math.atan2(dir.z, dir.x) - s.curve / 2; dir = { x: Math.cos(a), z: Math.sin(a) }; } // Kurvenflug: startet schräg, biegt dann ein
      if (s.to === 'away' && s.hurtDist && state.time - (e.lastHitT ?? -99) <= s.hurtDist.window) d = s.hurtDist.dist; // Rückzieher: getroffen → weiter
      if (s.to) { // Welle 1: Sprung hinter/zu einem Ziel, zu einem Verbündeten, zum markierten Gegner oder zum Punkt
        let goal = null;
        if (s.to === 'behind' || s.to === 'enemy') {
          const t = pickEnemy(state, e, ctx, s.range || d);
          if (t) {
            const n = norm(t.x - e.x, t.z - e.z), gap = t.stats.radius + e.stats.radius + 0.5;
            goal = s.to === 'behind' ? { x: t.x + n.x * gap, z: t.z + n.z * gap } : { x: t.x, z: t.z }; // „zum Gegner“: bis zum Kontakt (stopOnHit)
          }
        } else if (s.to === 'ally') {
          let best = null, bd = (s.range || 6) + 1;
          for (const o of alliesOf(state, e)) { const dd = len(o.x - e.x, o.z - e.z); if (o !== e && dd < bd) { bd = dd; best = o; } }
          if (best) { const n = norm(best.x - e.x, best.z - e.z); goal = { x: best.x - n.x * (best.stats.radius + e.stats.radius + 0.2), z: best.z - n.z * (best.stats.radius + e.stats.radius + 0.2) }; }
        } else if (s.to === 'marked') {
          let best = null, bd = (s.range || 6) + 2;
          for (const o of enemiesOf(state, e)) { const dd = len(o.x - e.x, o.z - e.z); if (isMarkedBy(o, e) && dd < bd) { bd = dd; best = o; } }
          if (best) { const n = norm(best.x - e.x, best.z - e.z); goal = { x: best.x - n.x * (best.stats.radius + e.stats.radius + 0.2), z: best.z - n.z * (best.stats.radius + e.stats.radius + 0.2) }; }
        } else if (s.to === 'point' && ctx.point) goal = ctx.point;
        else if (s.to === 'retarget') { const t = nearestEnemy(state, e, s.range || 6); if (t) dir = norm(t.x - e.x, t.z - e.z); }
        else if (s.to === 'anchor') { const an = e.tl.wAnchor; if (an) { goal = { x: an.x, z: an.z }; e.tl.wAnchor = null; e.tl.wBack = an; } } // Rückflug
        else if (s.to === 'next') { // Zickzack-Donner: jeweils zum nächsten noch nicht getroffenen Gegner – durch ihn hindurch
          ctx.visited ||= new Set();
          let best = null, bd = (s.range || 6) + 0.5;
          for (const o of enemiesOf(state, e)) { if (o.structure || ctx.visited.has(o.id)) continue; const dd = len(o.x - e.x, o.z - e.z); if (dd < bd) { bd = dd; best = o; } }
          if (best) { ctx.visited.add(best.id); const n = norm(best.x - e.x, best.z - e.z); goal = { x: best.x + n.x * 1.2, z: best.z + n.z * 1.2 }; }
          else if (ctx.visited.size) return; // keine weiteren Gegner: Serie endet
        } else if (s.to === 'away') { // Glasrückzug: weg vom letzten Angreifer
          let from = null, bt = -1;
          for (const [id, tt] of Object.entries(e.dmgBy || {})) { const o = entityById(state, +id); if (o && !o.dead && tt > bt && state.time - tt < 5) { bt = tt; from = o; } }
          from ||= nearestEnemy(state, e, 8);
          if (from) { const n = norm(e.x - from.x, e.z - from.z); goal = { x: e.x + n.x * d, z: e.z + n.z * d }; }
        }
        if (goal) { const gl = len(goal.x - e.x, goal.z - e.z); if (gl > 0.15) { dir = norm(goal.x - e.x, goal.z - e.z); d = Math.min(gl, s.maxDist || gl); } }
        if (s.to === 'behind') e.noclipT = Math.max(e.noclipT, s.dur + 0.15);
        e.facing = Math.atan2(dir.z, dir.x);
      }
      const dctx = { ...ctx, x: dir.x, z: dir.z };
      e.dash = { t: s.dur, vx: (dir.x * d) / s.dur, vz: (dir.z * d) / s.dur, damage: dmg, width: s.width, kb: s.kb, stopOnHit: s.stopOnHit, trail: s.trail, from: { x: e.x, z: e.z }, hitIds: new Set(), then: s.then, ctx: dctx,
        mark: s.mark, slowIfMarked: s.slowIfMarked, refundIfMarked: s.refundIfMarked, markedBonus: s.markedBonus, shieldOnHit: s.shieldOnHit, slowOnHit: s.slowOnHit, knockup: s.knockup, slot: ctx.slot,
        extend: s.extendOnHit || 0, carry: s.carry ? [] : null, carryMax: s.carryMax ?? 3, rootOnHit: s.rootOnHit || 0, afterGuard: s.afterGuard || null,
        curve: s.curve ? s.curve / s.dur : 0, rain: s.rain || null };
      if (s.ghost) e.ghostT = Math.max(e.ghostT || 0, s.dur + 0.05); // durch Hindernisse
      if (s.guardDur) { e.guardMul = e.guardT > 0 ? Math.min(e.guardMul, s.guardDur.mul) : s.guardDur.mul; e.guardT = Math.max(e.guardT, s.guardDur.dur); e.guardFx ||= {}; } // Bauchrutscher: schwerer zu treffen
      if (s.through) e.noclipT = Math.max(e.noclipT, s.dur + 0.1);
      if (s.invuln) { e.invulT = Math.max(e.invulT, s.dur + 0.05); }
      if (s.resetWindow) e.tl.resetWatch = { slot: ctx.slot, until: state.time + s.resetWindow };
      if (s.execMark) e.dash.execMark = s.execMark;
      if (s.nextHit) e.nextHitMul = Math.max(e.nextHitMul || 1, s.nextHit);
      if (s.returnAfter) e.tl.ret = { x: e.x, z: e.z, at: state.time + s.returnAfter, heal: s.retHeal || 0 }; // Geisterpendel
      emit(state, 'fx', { ...base, shape: 'dash', x: e.x, z: e.z, dx: dir.x, dz: dir.z, len: d });
      break;
    }
    case 'strike': { // Einzelziel: Biss, Schnitt, Faustserie, Blendung
      const t = pickEnemy(state, e, ctx, s.range);
      if (!t) { emit(state, 'fx', { ...base, shape: 'melee', fx: s.fx || 'kick', x: e.x + ctx.x * s.range * 0.7, z: e.z + ctx.z * s.range * 0.7, dx: ctx.x, dz: ctx.z, hit: false }); break; }
      e.facing = Math.atan2(t.z - e.z, t.x - e.x);
      const n = s.hits || 1;
      for (let i = 0; i < n; i++) {
        const go = () => {
          if (t.dead || e.dead) return;
          let m = s.muls ? s.muls[i] ?? 1 : 1;
          let behind = false;
          if (s.behindMul) { const fx = Math.cos(t.facing), fz = Math.sin(t.facing), rx = e.x - t.x, rz = e.z - t.z; behind = rx * fx + rz * fz < -0.25 * len(rx, rz); if (behind) m *= s.behindMul; }
          if (s.execPer) m *= 1 + s.execPer * (1 - t.hp / t.maxHp);
          if (s.nearMul && len(t.x - e.x, t.z - e.z) <= s.nearMul.r + t.stats.radius) m *= s.nearMul.mul; // Nahstich
          if (s.lowMul && t.hp / t.maxHp < s.lowMul.below) m *= s.lowMul.mul; // Gnadenstoß
          if (s.afterDash && (state.time - (e.tl.dashEnd ?? -9) <= s.afterDash.window || (e.buffs.speed > 0 && e.buffs.speedMul >= 1.3))) m *= s.afterDash.mul; // Funkenbiss
          const last = i === n - 1;
          emit(state, 'fx', { ...base, shape: 'melee', fx: s.fx || 'kick', x: t.x, z: t.z, dx: Math.cos(e.facing), dz: Math.sin(e.facing), hit: true, strong: last && n > 1 });
          if (dmg > 0) hit(state, e, t, dmg * m, { ...hitOpts({ x: e.x, z: e.z }), kb: last ? s.lastKb || s.kb : s.kb });
          else if (s.status) setStatus(state, t, e, s.status[0], s.status[1]);
          if (behind && s.behindStatus) setStatus(state, t, e, s.behindStatus[0], s.behindStatus[1]);
          if (last && s.lastStatus) setStatus(state, t, e, s.lastStatus[0], s.lastStatus[1]);
          if (s.splash) for (const o of enemiesOf(state, e)) if (o !== t && len(o.x - t.x, o.z - t.z) <= s.splash.r + o.stats.radius) setStatus(state, o, e, s.splash.status[0], s.splash.status[1]);
          after(t);
          if (s.onKill && t.dead) { if (s.onKill.speed) speedUp(state, e, s.onKill.speed); } // Phantomstoß
          if (s.chain2 && last) { // Phantommond: springt auf einen zweiten Gegner
            let b = null, bd = s.chain2.r; for (const o of enemiesOf(state, e)) { const dd = len(o.x - t.x, o.z - t.z); if (o !== t && !o.structure && dd < bd) { bd = dd; b = o; } }
            if (b) schedule(state, 0.2, () => { if (b.dead || e.dead) return; emit(state, 'fx', { ...base, shape: 'chainlink', x: t.x, z: t.z, x2: b.x, z2: b.z }); hit(state, e, b, dmg * s.chain2.mul, hitOpts({ x: t.x, z: t.z })); if (s.fear) setStatus(state, b, e, 'fear', s.fear); });
          }
        };
        const delay = i * (s.gap || 0);
        if (delay > 0) schedule(state, delay, go); else go();
      }
      if (s.resetWindow) e.tl.resetWatch = { slot: ctx.slot, until: state.time + s.resetWindow };
      break;
    }
    case 'chain': { // Kettenblitz: springt von Gegner zu Gegner
      const t0 = pickEnemy(state, e, ctx, s.range);
      if (!t0) { emit(state, 'fx', { ...base, shape: 'melee', fx: 'zap', x: e.x + ctx.x * s.range, z: e.z + ctx.z * s.range, dx: ctx.x, dz: ctx.z, hit: false }); break; }
      const seq = [t0], done = new Set([t0.id]);
      let cur = t0;
      for (let i = 0; i < s.n; i++) {
        let best = null, bd = s.r || 4.5;
        for (const o of enemiesOf(state, e)) { const dd = len(o.x - cur.x, o.z - cur.z); if (!done.has(o.id) && dd < bd) { bd = dd; best = o; } }
        if (!best) break;
        done.add(best.id); seq.push(best); cur = best;
      }
      if (s.back && seq.length > 1) seq.push(t0);
      let prev = { x: e.x, z: e.z };
      seq.forEach((o, k) => {
        const from = prev; prev = o;
        const backHit = s.back && k === seq.length - 1 && k > 0;
        schedule(state, k * 0.09, () => {
          if (o.dead || e.dead) return;
          emit(state, 'fx', { ...base, shape: 'chainlink', x: from.x, z: from.z, x2: o.x, z2: o.z });
          hit(state, e, o, dmg * Math.pow(1 - (s.drop || 0.2), backHit ? 0 : k) * (backHit ? 1 + s.back : 1), hitOpts({ x: from.x, z: from.z }));
          if (k === 0 && s.firstStatus) setStatus(state, o, e, s.firstStatus[0], s.firstStatus[1]);
        });
      });
      break;
    }
    case 'swap': { // Seelentausch: Platz mit einem Gegner tauschen
      const t = pickEnemy(state, e, ctx, s.range, true);
      if (!t) break;
      emit(state, 'fx', { ...base, shape: 'warn', x: t.x, z: t.z, r: 1.2, dur: s.delay || 0.3 });
      schedule(state, s.delay || 0.3, () => {
        if (t.dead || e.dead || e.status.stun > 0 || len(t.x - e.x, t.z - e.z) > s.range + 3) return;
        const ex = e.x, ez = e.z;
        e.x = t.x; e.z = t.z; t.x = ex; t.z = ez; t.kx = t.kz = 0; e.kx = e.kz = 0;
        if (s.invul) { e.invulT = Math.max(e.invulT, s.invul); } // Wirbeltausch: kurz unangreifbar
        emit(state, 'fx', { ...base, shape: 'circle', fx: 'fear', x: e.x, z: e.z, r: 1.4 });
        emit(state, 'fx', { ...base, shape: 'circle', fx: 'fear', x: t.x, z: t.z, r: 1.4 });
        emit(state, 'fx', { ...base, shape: 'chainlink', x: e.x, z: e.z, x2: t.x, z2: t.z });
        if (dmg > 0) hit(state, e, t, dmg, { sp: true, from: { x: e.x, z: e.z }, statusChance: 0 });
        if (s.status) setStatus(state, t, e, s.status[0], s.status[1]);
      });
      break;
    }
    case 'markTarget': { // Geistermarke: Gegner markieren (zweiter Einsatz springt hin)
      const t = pickEnemy(state, e, ctx, s.range);
      if (!t) break;
      mark(state, t, e, s.dur);
      emit(state, 'fx', { ...base, shape: 'chainlink', x: e.x, z: e.z, x2: t.x, z2: t.z });
      if (s.n > 1) { let best = null, bd = s.range; for (const o of enemiesOf(state, e)) { const dd = len(o.x - e.x, o.z - e.z); if (o !== t && !o.structure && dd < bd) { bd = dd; best = o; } } if (best) mark(state, best, e, s.dur); }
      break;
    }
    case 'throw': case 'rethrow': { // Widderwurf
      const t = s.k === 'throw' ? pickEnemy(state, e, ctx, s.range, true) : entityById(state, e.tl.thrown);
      if (!t || t.dead || len(t.x - e.x, t.z - e.z) > (s.k === 'throw' ? s.range + t.stats.radius : 8)) break;
      e.tl.thrown = t.id;
      doThrow(state, e, t, ctx, s, dmg);
      break;
    }
    case 'grab': { // Klammergriff: Gegner festhalten (eventuell mitziehen)
      const t = pickEnemy(state, e, ctx, s.range, true);
      if (!t) { emit(state, 'fx', { ...base, shape: 'melee', fx: 'punch', x: e.x + ctx.x * s.range, z: e.z + ctx.z * s.range, dx: ctx.x, dz: ctx.z, hit: false }); break; }
      emit(state, 'fx', { ...base, shape: 'melee', fx: 'punch', x: t.x, z: t.z, dx: ctx.x, dz: ctx.z, hit: true, strong: true });
      if (dmg > 0) hit(state, e, t, dmg, { sp: true, from: { x: e.x, z: e.z }, statusChance: 0 });
      setStatus(state, t, e, 'root', s.dur);
      e.grab = { id: t.id, until: state.time + s.dur, drag: !!s.drag, end: s.end || null };
      if (!s.drag) e.status.root = Math.max(e.status.root, s.dur);
      break;
    }
    case 'healAlly': { // Quellenregen: Heilung über Zeit für einen Verbündeten
      const reach = (ctx.reach || 7) + 1;
      let a = e, af = 1.01;
      for (const o of alliesOf(state, e)) { const f = o.hp / o.maxHp; if (o !== e && f < af && len(o.x - e.x, o.z - e.z) <= reach) { af = f; a = o; } }
      if (a === e && alliesOf(state, e).some((o) => o !== e && len(o.x - e.x, o.z - e.z) <= reach && o.hp < o.maxHp)) { /* schon gewählt */ }
      const give = (o, mul) => {
        hot(o, { amount: s.amount * mul, dur: s.dur }, hp(e));
        emit(state, 'fx', { ...base, shape: 'heal', x: o.x, z: o.z, r: 1.2 });
        if (s.speed) speedUp(state, o, s.speed);
        if (s.cleanse) { o.status.slow = 0; o.status.mire = 0; o.status.gust = 0; }
        if (o !== e) boost(state, e, o);
      };
      give(a, 1);
      if (s.jump) { let b = null, bd = 6; for (const o of alliesOf(state, e)) { const dd = len(o.x - a.x, o.z - a.z); if (o !== a && dd < bd) { bd = dd; b = o; } } if (b) { emit(state, 'fx', { ...base, shape: 'chainlink', x: a.x, z: a.z, x2: b.x, z2: b.z }); give(b, s.jump); } }
      break;
    }
    case 'allyBuff': allyBuff(state, e, s, center()); break;
    case 'link': { // Phantomurteil: zuvor getroffene Gegner aneinander ketten
      const ids = Object.keys(ctx.hits || {}).map(Number).filter((id) => { const o = entityById(state, id); return o && !o.dead && !o.structure; });
      if (ids.length < 2) break;
      const os = ids.map((id) => entityById(state, id));
      const cx = os.reduce((a, o) => a + o.x, 0) / os.length, cz = os.reduce((a, o) => a + o.z, 0) / os.length;
      (state.links ||= []).push({ owner: e.id, team: e.team, element: e.def.element, ids, until: state.time + s.dur, share: s.share, snap: s.snap || null, cx, cz, fxT: 0 });
      for (const o of os) emit(state, 'status', { id: o.id, kind: 'link' });
      break;
    }
    case 'buff': {
      e.buffs.speed = s.dur; e.buffs.speedMul = s.speed;
      if (s.endOnA) e.tl.endOnA = s.endOnA;                      // Stromflitzer: endet beim n-ten Grundangriff
      if (s.noAttack) e.tl.noAtk = state.time + s.dur;            // Bärenansturm: kein Angriff, solange er läuft
      if (s.frostres) { e.status.frostres = Math.max(e.status.frostres, s.dur); e.status.slow = 0; e.status.gust = 0; e.status.mire = 0; }
      if (s.sparkTrail) e.tl.spark = { until: state.time + s.dur, dps: s.sparkTrail, acc: 0 };
      if (s.after) e.tl.slowAfter = { at: state.time + s.dur, ...s.after }; // Glutanlauf: danach kurz langsamer
      if (s.kbNext) e.tl.kbNext = { until: state.time + s.kbNext.dur, kb: s.kbNext.kb, stun: s.kbNext.stun || 0 };
      emit(state, 'fx', { ...base, shape: 'buff', x: e.x, z: e.z });
      break;
    }
    // ===== Welle 2 (08.12.2026) =====
    case 'empower': { // Glutsegen: die nächsten Treffer eines Verbündeten werden stärker
      const list = alliesNear(state, e, (s.range || 7) + 1, s.targets || 1);
      if (!list.length) list.push(e);
      for (const o of list) {
        o.empower = { n: s.n, mul: s.mul, status: s.status || null, until: state.time + 6 };
        if (s.speed) speedUp(state, o, s.speed);
        emit(state, 'fx', { ...base, shape: 'buff', x: o.x, z: o.z });
        if (o !== e) { emit(state, 'fx', { ...base, shape: 'chainlink', x: e.x, z: e.z, x2: o.x, z2: o.z }); boost(state, e, o); }
      }
      break;
    }
    case 'depot': { // Kumuluspolster: Schaden aufstauen und langsam abziehen
      e.depot = { until: state.time + s.dur, frac: s.frac, spread: s.spread || 3, pool: e.depot?.pool || 0, rate: e.depot?.rate || 0, acc: 0, shave: s.shave || 0, endShield: s.endShield || 0, shieldDone: false };
      emit(state, 'fx', { ...base, shape: 'guard', x: e.x, z: e.z, dur: s.dur });
      break;
    }
    case 'rewind': { // Gletscherwalze: verlorenes Leben der letzten Sekunden zurückholen
      const lost = (e.dmgLog || []).filter((l) => state.time - l.t <= s.window).reduce((a, l) => a + l.d, 0);
      const amt = Math.min(lost * s.frac, s.cap * e.maxHp) * hp(e);
      if (amt > 0) { healUnit(state, e, amt); emit(state, 'fx', { ...base, shape: 'heal', x: e.x, z: e.z, r: 1.4 }); }
      break;
    }
    case 'oath': { // Kranichtornado: mehr Schaden, kostet Leben
      if (s.cost) { const c = Math.round(e.hp * s.cost); e.hp = Math.max(1, e.hp - c); if (c > 0) emit(state, 'hit', { id: e.id, by: e.id, amount: c, eff: 1, dot: true }); }
      e.oath = { until: state.time + s.dur, mul: s.mul };
      emit(state, 'fx', { ...base, shape: 'buff', x: e.x, z: e.z });
      break;
    }
    case 'tether': { // Rauchfessel: zwei (drei) nahe Gegner aneinander binden
      const t0 = pickEnemy(state, e, ctx, s.range, true);
      if (!t0) break;
      const os = [t0];
      for (const o of enemiesOf(state, e).filter((o) => o !== t0 && !o.structure && !o.immobile && o.def?.role !== 'BOSS').sort((a, b) => len(a.x - t0.x, a.z - t0.z) - len(b.x - t0.x, b.z - t0.z))) {
        if (os.length >= (s.n || 2)) break;
        if (len(o.x - t0.x, o.z - t0.z) <= (s.r || 4)) os.push(o);
      }
      if (s.damage) for (const o of os) hit(state, e, o, dmg, { sp: true, statusChance: 0, from: { x: e.x, z: e.z } });
      if (os.length < 2) { setStatus(state, t0, e, 'slow', 1); break; } // allein: nur kurz verlangsamt
      (state.links ||= []).push({ owner: e.id, team: e.team, element: e.def.element, ids: os.map((o) => o.id), until: state.time + s.dur, share: 0, pairSnap: { r: s.snapR || 4, root: s.root || 0.5 }, dps: (s.dps || 0) * st.ability, acc: {}, cx: t0.x, cz: t0.z, fxT: 0 });
      for (const o of os) emit(state, 'status', { id: o.id, kind: 'link' });
      break;
    }
    case 'barrier': { // Lindwurmnebel / Eiswand: Mauer quer zur Zielrichtung
      const cx = e.x + ctx.x * s.dist, cz = e.z + ctx.z * s.dist;
      const pts = s.arc ? arcPts(cx, cz, ctx.x, ctx.z, s.width, 0.9) : linePts(cx, cz, ctx.x, ctx.z, s.width, 0.9);
      barrierAlong(state, e, pts, { dur: s.dur, solid: !!s.solid, solidR: s.solidR, dps: s.dps, status: s.status, r: s.r, fx: s.fx, wallFx: s.wallFx, block: s.block });
      emit(state, 'fx', { ...base, shape: 'rect', fx: s.fx || 'smoke', x: cx + ctx.z * s.width / 2, z: cz - ctx.x * s.width / 2, dx: -ctx.z, dz: ctx.x, len: s.width, width: 1.2 });
      break;
    }
    case 'heal': { // Heilung für dich und Verbündete im Kreis
      const c = center();
      const r = s.radius * area;
      emit(state, 'fx', { ...base, shape: 'heal', x: c.x, z: c.z, r });
      for (const o of alliesOf(state, e)) {
        if (len(o.x - c.x, o.z - c.z) > r + o.stats.radius) continue;
        if (s.below && o.hp / o.maxHp >= s.below) continue; // Seelenheilung: Extra nur für stark Verletzte
        healUnit(state, o, Math.round(s.amount * o.maxHp * hp(e)));
        if (o !== e) boost(state, e, o);
        if (s.hot) hot(o, s.hot, hp(e));
        if (s.cleanse) { o.status.slow = 0; o.status.mire = 0; o.status.gust = 0; }
        if (s.shield) giveShield(state, o, s.shield.amount * o.maxHp * hp(e), s.shield.dur);
        if (s.speed) speedUp(state, o, s.speed);
        if (s.guard) { o.guardMul = o.guardT > 0 ? Math.min(o.guardMul, s.guard.mul) : s.guard.mul; o.guardT = Math.max(o.guardT, s.guard.dur); }
        if (s.frostres) { o.status.frostres = Math.max(o.status.frostres, s.frostres); o.status.slow = 0; o.status.mire = 0; o.status.freeze = 0; }
      }
      break;
    }
    case 'shield': { // Schild für dich (und den nächsten verletzten Verbündeten)
      const fx = { onBreak: s.onBreak, onExpire: s.onExpire, ccHalf: s.ccHalf, reflect: s.reflect, slowBlock: s.slowBlock };
      const amt = (t) => s.amount * t.maxHp * st.ability * hp(e);
      giveShield(state, e, amt(e), s.dur, fx, e.id);
      emit(state, 'fx', { ...base, shape: 'shield', x: e.x, z: e.z });
      if (s.selfSlow) { e.buffs.speed = s.dur; e.buffs.speedMul = s.selfSlow; }
      if (s.speed) speedUp(state, e, s.speed);
      if (s.hot) hot(e, s.hot, hp(e));
      if (s.ally) {
        const best = nearestHurtAlly(state, e, 6);
        if (best) { giveShield(state, best, amt(best), s.dur, fx, e.id); boost(state, e, best); if (s.speed) speedUp(state, best, s.speed); if (s.hot) hot(best, s.hot, hp(e)); }
      }
      if (s.share) for (const o of alliesOf(state, e)) if (o !== e && len(o.x - e.x, o.z - e.z) <= s.share.r) giveShield(state, o, amt(o) * s.share.mul, s.dur, null, e.id);
      break;
    }
    case 'guard': { // weniger erlittener Schaden
      e.guardT = s.dur; e.guardMul = s.mul;
      e.guardFx = { thorns: s.thorns, afterSpeed: s.afterSpeed, keepOnCC: s.keepOnCC, reflect: s.reflect || 0, reflectAll: !!s.reflectAll, endBurst: s.endBurst || null, front: s.front || 0 };
      if (s.selfSlow) { e.buffs.speed = s.dur; e.buffs.speedMul = s.selfSlow; }
      if (s.kbImmune) e.kbImmT = Math.max(e.kbImmT || 0, s.kbImmune);
      if (s.stunImmune) e.stunImmT = Math.max(e.stunImmT || 0, s.stunImmune);
      if (s.frostres) e.status.frostres = Math.max(e.status.frostres, s.frostres);
      emit(state, 'fx', { ...base, shape: 'guard', x: e.x, z: e.z, dur: s.dur });
      break;
    }
    case 'counter': { // Konterhaltung: nächster Treffer schwächer, dann Gegenangriff
      e.counterT = s.dur;
      e.counter = { mul: s.mul, damage: (s.damage || 0) * st.ability, radius: s.radius || 0, slow: s.slow, shield: s.shield, haste: s.haste, stun: s.stun || 0, status: s.status || null, shieldFromBlocked: s.shieldFromBlocked || 0 };
      emit(state, 'fx', { ...base, shape: 'guard', x: e.x, z: e.z, dur: s.dur, counter: true });
      break;
    }
    // ===== Welle 3 (09.12.2026) =====
    case 'healOne': { // Moosverband: ein Verbündeter (sonst du) sofort geheilt
      const list = alliesOf(state, e).filter((o) => len(o.x - e.x, o.z - e.z) <= (s.range || 7) + 1).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      const a = list.find((o) => o !== e && o.hp < o.maxHp) || e;
      const give = (o, amt) => { healUnit(state, o, amt * o.maxHp * hp(e)); emit(state, 'fx', { ...base, shape: 'heal', x: o.x, z: o.z, r: 1.2 }); if (s.cleanse) { o.status.slow = 0; o.status.mire = 0; o.status.gust = 0; } if (o !== e) { boost(state, e, o); emit(state, 'fx', { ...base, shape: 'chainlink', x: e.x, z: e.z, x2: o.x, z2: o.z }); } };
      give(a, s.amount);
      if (s.second) { const b = list.find((o) => o !== a); if (b) give(b, s.second); }
      break;
    }
    case 'revive': { // Frühlingserwachen: einmal wieder aufstehen
      const list = alliesOf(state, e).filter((o) => len(o.x - e.x, o.z - e.z) <= (s.range || 7) + 1).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      const a = list[0] || e;
      a.w3rev = { until: state.time + s.dur, frac: s.frac, shield: s.shield || 0, by: e.id };
      emit(state, 'fx', { ...base, shape: 'heal', x: a.x, z: a.z, r: 1.4 });
      emit(state, 'status', { id: a.id, kind: 'revive' });
      if (a !== e) emit(state, 'fx', { ...base, shape: 'chainlink', x: e.x, z: e.z, x2: a.x, z2: a.z });
      break;
    }
    case 'hunt': { // Panzerjagd: Gegner markieren, auf ihn zu schneller
      const t = pickEnemy(state, e, ctx, s.range);
      if (t) { mark(state, t, e, s.dur); e.tl.hunt = { id: t.id, until: state.time + s.dur, mul: s.mul }; emit(state, 'fx', { ...base, shape: 'chainlink', x: e.x, z: e.z, x2: t.x, z2: t.z }); }
      if (s.kbNext) e.tl.kbNext = { until: state.time + s.kbNext.dur, kb: s.kbNext.kb, stun: s.kbNext.stun || 0 };
      emit(state, 'fx', { ...base, shape: 'buff', x: e.x, z: e.z });
      break;
    }
    case 'parade': { // Schieferbollwerk: alle direkten Treffer abblocken, dafür reglos
      const list = [e, ...(s.allyR ? alliesOf(state, e).filter((o) => o !== e && len(o.x - e.x, o.z - e.z) <= s.allyR) : [])];
      for (const o of list) { o.w3parade = state.time + s.dur; emit(state, 'fx', { ...base, shape: 'guard', x: o.x, z: o.z, dur: s.dur }); }
      e.castLockT = Math.max(e.castLockT, s.dur); e.tl.noAtk = state.time + s.dur; e.buffs.speed = s.dur; e.buffs.speedMul = 0.01; e.move.mode = null;
      emit(state, 'talent', { id: e.id, name: 'Panzer zu!' });
      break;
    }
    case 'decoy': spawnClone(state, e, { dur: s.dur, passive: true, hp: s.hp || 0.12, look: 'shadow', boom: s.boom || null }); break; // Schattenwechsel
    case 'clone': for (let i = 0; i < (s.n || 1); i++) spawnClone(state, e, { dur: s.dur, dmg: s.dmg, hp: s.hp, look: 'ice', side: i ? -1 : 1, iceBreak: s.iceBreak || null }); break; // Eisdouble
    case 'anchor': { // Zeitanker: nach ein paar Sekunden zurück an Ort und Lebensstand
      e.tl.anchor = { x: e.x, z: e.z, hp: e.hp, at: state.time + s.dur, cap: s.cap, boom: s.boom || null };
      state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: 'mistzone', x: e.x, z: e.z, r: 0.9, t: s.dur, t0: s.dur });
      emit(state, 'fx', { ...base, shape: 'buff', x: e.x, z: e.z });
      break;
    }
    case 'setAnchor': e.tl.wAnchor = { x: e.x, z: e.z }; break; // Rückflug: Startpunkt merken
    case 'haste': { // Stromschub: Angriffstempo für einen Verbündeten (sonst dich)
      let list = alliesNear(state, e, (s.range || 7) + 1, 1);
      if (!list.length) list = [e];
      if (s.around) for (const o of alliesOf(state, e)) if (!list.includes(o) && len(o.x - list[0].x, o.z - list[0].z) <= s.around) list.push(o);
      const full = e.tl.cheeks; if (full && s.cheekShield) { e.tl.cheeks = false; emit(state, 'talent', { id: e.id, name: 'Backen entladen!' }); }
      for (const o of list) {
        o.w3haste = { as: s.as, until: state.time + s.dur };
        if (full && s.cheekShield) giveShield(state, o, s.cheekShield * o.maxHp * st.ability * hp(e), s.dur, null, e.id);
        emit(state, 'fx', { ...base, shape: 'buff', x: o.x, z: o.z });
        if (o !== e) { emit(state, 'fx', { ...base, shape: 'chainlink', x: e.x, z: e.z, x2: o.x, z2: o.z }); boost(state, e, o); }
      }
      break;
    }
    case 'allySwap': { // Kabeltausch: Platz mit einem Verbündeten tauschen
      const bond = (state.bonds || []).find((b) => b.by === e.id && b.until > state.time);
      let best = null, bd = Infinity;
      for (const o of alliesOf(state, e)) { if (o === e) continue; const dd = len(o.x - e.x, o.z - e.z); const lim = bond && bond.id === o.id ? s.bondRange : s.range; if (dd <= lim + 0.5 && dd < bd) { bd = dd; best = o; } }
      if (!best) { runStep(state, e, { k: 'dash', dist: s.fallback, dur: 0.2 }, ctx); break; }
      const ex = e.x, ez = e.z;
      emit(state, 'fx', { ...base, shape: 'chainlink', x: e.x, z: e.z, x2: best.x, z2: best.z });
      e.x = best.x; e.z = best.z; best.x = ex; best.z = ez; e.kx = e.kz = best.kx = best.kz = 0;
      emit(state, 'fx', { ...base, shape: 'circle', fx: 'zap', x: e.x, z: e.z, r: 1.2 });
      if (s.zap) for (const p of [{ x: e.x, z: e.z }, { x: ex, z: ez }]) { emit(state, 'fx', { ...base, shape: 'circle', fx: 'zap', x: p.x, z: p.z, r: 1.6 }); for (const o of enemiesOf(state, e)) if (len(o.x - p.x, o.z - p.z) <= 1.6 + o.stats.radius) hit(state, e, o, s.zap.damage * st.ability, { sp: true, status: ['stun', s.zap.stun], statusChance: 1, from: p }); }
      break;
    }
    case 'bond': { // Starkstromband: einen Teil des Schadens eines Verbündeten übernehmen
      let best = null, bd = (s.range || 8) + 1;
      for (const o of alliesOf(state, e)) { const dd = len(o.x - e.x, o.z - e.z); if (o !== e && dd < bd) { bd = dd; best = o; } }
      if (!best) { e.guardMul = e.guardT > 0 ? Math.min(e.guardMul, 0.85) : 0.85; e.guardT = Math.max(e.guardT, s.dur); e.guardFx ||= {}; e.tl.bondSolo = state.time + s.dur; emit(state, 'fx', { ...base, shape: 'guard', x: e.x, z: e.z, dur: s.dur }); break; } // allein: Strompanzer
      (state.bonds ||= []).push({ by: e.id, id: best.id, until: state.time + s.dur, frac: s.frac, cap: s.cap * e.maxHp, taken: 0, cross: (s.cross || 0) * st.ability, hitT: {}, fxT: 0, heal: s.heal || 0 });
      emit(state, 'status', { id: best.id, kind: 'bond' });
      break;
    }
    case 'frenzy': { // Wyvernrausch
      e.w3frenzy = { until: state.time + s.dur, per: s.per, max: s.max, n: s.start || 0, ext: s.ext, resetQ: !!s.resetQ };
      if (s.push) { emit(state, 'fx', { ...base, shape: 'circle', fx: 'gale', x: e.x, z: e.z, r: s.push.r }); for (const o of enemiesOf(state, e)) if (!o.immobile && len(o.x - e.x, o.z - e.z) <= s.push.r + o.stats.radius) knockback(o, { x: e.x, z: e.z }, s.push.kb); }
      emit(state, 'fx', { ...base, shape: 'buff', x: e.x, z: e.z });
      emit(state, 'talent', { id: e.id, name: 'Rausch!' });
      break;
    }
    case 'rally': { // Kampfruf: Team schlägt schneller zu
      const list = alliesOf(state, e).filter((o) => len(o.x - e.x, o.z - e.z) <= s.r + o.stats.radius);
      for (const o of list) {
        o.w3rally = { as: o === e ? s.selfAs : s.as, until: state.time + s.dur, by: e.id };
        speedUp(state, o, { mul: s.speed, dur: s.dur });
        if (s.guard) { o.guardMul = o.guardT > 0 ? Math.min(o.guardMul, s.guard) : s.guard; o.guardT = Math.max(o.guardT, s.dur); o.guardFx ||= {}; }
      }
      e.tl.waveA = state.time + s.dur;
      if (s.ext) e.tl.rallyExt = { until: state.time + s.dur, ext: s.ext, ids: list.map((o) => o.id) };
      emit(state, 'fx', { ...base, shape: 'circle', fx: 'gale', x: e.x, z: e.z, r: s.r });
      emit(state, 'talent', { id: e.id, name: 'Ding ding!' });
      break;
    }
    case 'dmgStore': { // Tiefensprudel: Fähigkeitsschaden sammeln, dann als Geysir freisetzen
      e.w3store = { until: state.time + s.dur, frac: s.frac, acc: 0, min: s.min, cap: s.cap || s.min * 4, r: s.r, kb: s.kb || 0, pull: s.pull || null };
      state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: 'current', x: e.x, z: e.z, r: 1.1, t: s.dur, t0: s.dur, follow: true });
      emit(state, 'fx', { ...base, shape: 'buff', x: e.x, z: e.z });
      break;
    }
  }
}

// ---------- Welle 3 (09.12.2026): Hilfen ----------
// Lebensraub mit Überlauf an den nächsten verletzten Verbündeten (Moosbiss / Urwaldbiss)
function lifesteal(state, e, amt, overflow) {
  const room = e.maxHp - e.hp;
  healUnit(state, e, Math.min(room, amt * hp(e)));
  if (overflow && amt * hp(e) > room + 1) { const a = nearestHurtAlly(state, e, 7, false); if (a) healUnit(state, a, amt * hp(e) - room); }
}
// Backen-Stapel (Akkuhamster): Angriffstempo, bei 5 Stapeln sind die Backen voll
function addCheek(state, e, o, n = 1) {
  const bonded = (state.bonds || []).some((b) => b.by === e.id && b.until > state.time);
  const c = (e.w3as && e.w3as.until > state.time) ? e.w3as : (e.w3as = { n: 0, until: 0, per: o.per });
  c.n = Math.min(o.max, c.n + n * (bonded ? 2 : 1)); c.until = state.time + o.dur; c.per = o.per;
  if (c.n >= o.max && !e.tl.cheeks) { e.tl.cheeks = true; e.tl.cheeksT = state.time; emit(state, 'talent', { id: e.id, name: 'Backen voll!' }); }
}
// Zusätzliches Angriffstempo aus Welle 3 (Backenfunke, Stromschub, Kampfruf)
export function w3AtkSpd(state, e) {
  let a = 0;
  if (e.w3as && e.w3as.until > state.time) a += e.w3as.n * e.w3as.per;
  if (e.w3haste && e.w3haste.until > state.time) a += e.w3haste.as;
  if (e.w3rally && e.w3rally.until > state.time) a += e.w3rally.as;
  return a;
}
// Wie viele Verstärkungen hat jemand gerade? (Hamsterladung)
function buffCount(state, e) {
  let n = 0;
  if (e.buffs.speed > 0 && e.buffs.speedMul > 1) n++;
  if (e.shieldHp > 0) n++;
  if (e.guardT > 0) n++;
  if (e.w3as && e.w3as.until > state.time && e.w3as.n > 0) n++;
  if ((e.w3haste && e.w3haste.until > state.time) || (e.w3rally && e.w3rally.until > state.time)) n++;
  if (e.empower || e.oath) n++;
  return n;
}
// Eisatem: Kälte, die mit jedem Treffer der Robbe stärker verlangsamt (10 % + 5 % je Treffer, bis 30 %)
function applyChill(state, t, e, c) {
  if (!t || t.dead || t.structure) return;
  const ch = t.w3chill && t.w3chill.until > state.time && t.w3chill.by === e.id ? t.w3chill : null;
  t.w3chill = { by: e.id, n: ch ? Math.min(c.max || 5, ch.n + 1) : 1, until: state.time + c.dur, freeze: c.freeze || 0, max: c.max || 5, froze: ch?.froze };
  t.slowBy = e.id;
  if (!ch) emit(state, 'status', { id: t.id, kind: 'slow' });
  if (t.w3chill.freeze && t.w3chill.n >= t.w3chill.max && !t.w3chill.froze) { t.w3chill.froze = true; setStatus(state, t, e, 'freeze', t.w3chill.freeze); }
}
export function w3ChillHit(state, a, t) { // jeder weitere Treffer der Robbe verstärkt die Kälte
  const c = t.w3chill;
  if (c && c.by === a.id && c.until > state.time) applyChill(state, t, a, { dur: Math.max(1, c.until - state.time), max: c.max, freeze: c.freeze });
}
// Tempo-Faktor aus Welle 3 (Kälte, Panzerjagd, Glutanlauf-Nachwirkung)
export function w3SpeedMul(state, e) {
  let m = 1;
  const c = e.w3chill;
  if (c && c.until > state.time && !(e.status.frostres > 0)) m *= 1 - (0.1 + 0.05 * (c.n - 1));
  const h = e.tl?.hunt;
  if (h && h.until > state.time) {
    const t = entityById(state, h.id);
    const mv = e.move.mode === 'dir' ? { x: e.move.x, z: e.move.z } : e.move.mode ? { x: e.move.x - e.x, z: e.move.z - e.z } : null;
    if (t && !t.dead && mv) { const l = len(mv.x, mv.z) || 1, dx = t.x - e.x, dz = t.z - e.z, dl = len(dx, dz) || 1; if ((mv.x * dx + mv.z * dz) / (l * dl) > 0.5) m *= h.mul; }
  }
  const sa = e.tl?.slowAfter;
  if (sa && state.time >= sa.at && state.time < sa.at + sa.dur) m *= sa.mul;
  return m;
}
// Schaden mehr/weniger durch Welle 3 (Rausch)
export function w3DamageMul(state, a, t, opts) {
  let m = 1;
  const f = a.w3frenzy;
  if (f && f.until > state.time) m *= 1 + Math.min(f.max, f.per * f.n);
  return m;
}
// Vor dem Treffer: Rückstoß des „ersten Treffers“ (Glutanlauf, Panzerjagd)
export function w3BeforeHit(state, a, t, opts) {
  const kn = a.tl?.kbNext;
  if (!kn || opts.dot || t.structure || state.time > kn.until) return opts;
  a.tl.kbNext = null;
  if (kn.stun) schedule(state, 0, () => { if (!t.dead) setStatus(state, t, a, 'stun', kn.stun); });
  return { ...opts, kb: Math.max(opts.kb || 0, kn.kb), from: { x: a.x, z: a.z } };
}
// Nach dem Treffer: Schaden sammeln (Tiefensprudel), Kälte verstärken, Backen laden (Talent)
export function w3AfterHit(state, a, t, opts, done) {
  if (a.w3store && a.w3store.until > state.time && opts.sp && !opts.dot) a.w3store.acc += done;
  if (!opts.dot && t.w3chill) w3ChillHit(state, a, t);
}
// Starkstromband: einen Teil des Schadens am Verbündeten übernimmt der Hamster
export function w3Bond(state, attacker, t, d) {
  for (const b of state.bonds) {
    if (b.id !== t.id || state.time > b.until || b.taken >= b.cap) continue;
    const h = entityById(state, b.by);
    if (!h || h.dead) continue;
    const take = Math.min(d * b.frac, b.cap - b.taken);
    if (take < 1) continue;
    b.taken += take; d -= take;
    schedule(state, 0, () => { if (!h.dead) applyDamage(state, attacker, h, Math.round(take), { dot: true, linked: true }); });
  }
  return d;
}
// Tödlicher Treffer: Glutfrist (bleibt bei 1 Leben) oder Frühlingserwachen (steht wieder auf)
export function w3Lethal(state, t) {
  for (const z of state.zones) {
    if (!z.mercy || z.team !== t.team || len(t.x - z.x, t.z - z.z) > z.r + t.stats.radius || (t.tl.mercyT || 0) > state.time) continue;
    t.hp = 1; t.tl.mercyT = state.time + z.mercy.cd; (z.saved ||= []).push(t.id);
    t.invulT = Math.max(t.invulT, 0.25);
    emit(state, 'talent', { id: t.id, name: 'Glutfrist!' });
    emit(state, 'fx', { shape: 'circle', fx: 'firewall', x: t.x, z: t.z, r: 1.4, element: 'F', id: z.owner });
    return true;
  }
  const r = t.w3rev;
  if (r && r.until >= state.time) {
    t.w3rev = null;
    t.hp = Math.max(1, Math.round(r.frac * t.maxHp)); t.invulT = Math.max(t.invulT, 0.6);
    if (r.shield) giveShield(state, t, r.shield * t.maxHp, 1.5);
    emit(state, 'talent', { id: t.id, name: 'Frühlingserwachen!' });
    emit(state, 'fx', { shape: 'heal', x: t.x, z: t.z, r: 2, element: 'P', id: r.by });
    emit(state, 'heal', { id: t.id, amount: Math.round(t.hp) });
    return true;
  }
  return false;
}
// Glutfrist endet: wer gerettet wurde, heilt sich (Kraterfrist)
export function w3ZoneEnded(state, z) {
  if (!z.mercy?.heal || !z.saved) return;
  for (const id of z.saved) { const o = entityById(state, id); if (o && !o.dead) { healUnit(state, o, z.mercy.heal * o.maxHp); emit(state, 'fx', { shape: 'heal', x: o.x, z: o.z, r: 1.2, element: 'F', id: z.owner }); } }
}
// Ausschaltung: Rausch wächst, Kampfruf verlängert sich
export function w3OnKill(state, target, attacker) {
  if (!(target.kind === 'creature' || target.jungle)) return;
  for (const e of state.entities) {
    if (e.dead || e.kind !== 'creature' || e.team === target.team) continue;
    const part = attacker === e || (target.dmgBy && state.time - (target.dmgBy[e.id] ?? -99) < 4);
    if (!part) continue;
    const f = e.w3frenzy;
    if (f && f.until > state.time) { f.n++; f.until += f.ext; if (f.resetQ) e.cds.Q = 0; emit(state, 'talent', { id: e.id, name: 'Rausch +' }); }
    const rx = e.tl.rallyExt;
    if (rx && rx.until > state.time && target.kind === 'creature') {
      rx.until += rx.ext; e.tl.waveA = (e.tl.waveA || 0) + rx.ext;
      for (const id of rx.ids) { const o = entityById(state, id); if (o?.w3rally) o.w3rally.until += rx.ext; }
    }
  }
}
// Dornenregen (Himmelsflug)
function rainAt(state, e, p, r) {
  emit(state, 'fx', { shape: 'circle', fx: 'thorn', x: p.x, z: p.z, r: r.r, element: e.def.element, id: e.id });
  for (const o of enemiesOf(state, e)) if (len(o.x - p.x, o.z - p.z) <= r.r + o.stats.radius) hit(state, e, o, r.damage * stageOf(e).ability, { sp: true, from: p, statusChance: 0 });
}
// Eisdouble / Schattenabbild: eine Kopie der Kreatur (Kopie kämpft selbstständig, Abbild steht nur da)
export function spawnClone(state, e, o) {
  const a = (e.facing || 0) + Math.PI / 2 * (o.side || 1);
  const x = o.passive ? e.x : e.x + Math.cos(a) * 1.2, z = o.passive ? e.z : e.z + Math.sin(a) * 1.2;
  const maxHp = Math.max(1, Math.round(e.maxHp * o.hp));
  const c = {
    id: newId(state), kind: 'clone', copyOf: e.id, creatureId: e.creatureId, def: Object.assign(Object.create(e.def), { talent: { id: 'none' } }), kit: e.kit, team: e.team, controller: 'clone',
    x, z, px: x, pz: z, facing: e.facing, kx: 0, kz: 0, hp: maxHp, maxHp, level: e.level, xp: 0, stage: e.stage, dead: false, respawnT: 0,
    cds: { A: 0.3, Q: 0, W: 0, E: 0, R: 0 }, status: freshStatus(), dotBy: {}, buffs: { speed: 0, speedMul: 1 },
    blockT: 0, parryT: 0, invulT: 0, castLockT: 0, noclipT: 0, shieldHp: 0, shieldT: 0, guardT: 0, guardMul: 1, counterT: 0, counter: null, aHits: 0, dash: null,
    move: { mode: null, x: 0, z: 0, target: null }, nextHitMul: 1, lastHitT: -99, moving: false, tl: {}, kills: 0, deaths: 0, gold: 0, items: [], dmgBy: {},
    stats: { ...e.stats, power: e.stats.power * (o.dmg || 0), fx: null, cdr: 0, atkSpd: 0 },
    until: state.time + o.dur, passive: !!o.passive, copyLook: o.look, boom: o.boom || null, iceBreak: o.iceBreak || null,
  };
  if (o.passive) c.stats.speed = 0;
  state.entities.push(c);
  emit(state, 'spawn', { id: c.id });
  emit(state, 'fx', { shape: 'circle', fx: o.look === 'ice' ? 'frost' : 'fear', x, z, r: 1.2, element: e.def.element, id: e.id });
  return c;
}
// Kopie verschwindet (Zeit um, besiegt oder Besitzer besiegt)
export function cloneGone(state, c, killed) {
  if (c.goneDone) return;
  c.goneDone = true; c.deadAt = state.time;
  if (!c.dead) { c.dead = true; c.hp = 0; emit(state, 'death', { id: c.id, by: null, kind: 'clone' }); }
  const owner = entityById(state, c.copyOf);
  if (c.boom && owner) { emit(state, 'fx', { shape: 'circle', fx: 'fear', x: c.x, z: c.z, r: c.boom.r, element: owner.def.element, id: owner.id }); for (const o of enemiesOf(state, c)) if (len(o.x - c.x, o.z - c.z) <= c.boom.r + o.stats.radius) hit(state, owner, o, c.boom.damage * stageOf(owner).ability, { sp: true, from: { x: c.x, z: c.z }, statusChance: 0 }); }
  if (c.iceBreak && owner && killed) { emit(state, 'fx', { shape: 'circle', fx: 'frost', x: c.x, z: c.z, r: c.iceBreak.r, element: 'I', id: owner.id }); for (const o of enemiesOf(state, c)) if (len(o.x - c.x, o.z - c.z) <= c.iceBreak.r + o.stats.radius) setStatus(state, o, owner, 'freeze', c.iceBreak.freeze); }
}
// Laufende Welle-3-Effekte (aus sim.js je Takt)
export function w3Tick(state, dt) {
  if (state.tick % 15 === 0 && state.entities.some((o) => o.kind === 'clone' && o.dead && state.time - o.deadAt > 1.3)) state.entities = state.entities.filter((o) => !(o.kind === 'clone' && o.dead && state.time - o.deadAt > 1.3)); // verschwundene Kopien aufräumen
  if (state.bonds?.length) state.bonds = state.bonds.filter((b) => {
    const h = entityById(state, b.by), o = entityById(state, b.id);
    if (!h || !o || h.dead || o.dead || state.time > b.until) return false;
    if (b.heal) o.hp = Math.min(o.maxHp, o.hp + b.heal * o.maxHp * dt);
    if ((b.fxT -= dt) <= 0) { b.fxT = 0.3; emit(state, 'fx', { shape: 'chainlink', x: h.x, z: h.z, x2: o.x, z2: o.z, element: 'E', id: h.id }); }
    if (b.cross) { // Gegner, die das Kabel kreuzen
      const dx = o.x - h.x, dz = o.z - h.z, L = len(dx, dz) || 1;
      for (const t of enemiesOf(state, h)) {
        if ((b.hitT[t.id] || 0) > state.time || t.structure) continue;
        const k = Math.max(0, Math.min(1, ((t.x - h.x) * dx + (t.z - h.z) * dz) / (L * L)));
        if (len(t.x - (h.x + dx * k), t.z - (h.z + dz * k)) <= 0.55 + t.stats.radius) { b.hitT[t.id] = state.time + 1; hit(state, h, t, b.cross, { sp: true, statusChance: 0, from: { x: t.x, z: t.z } }); }
      }
    }
    return true;
  });
  for (const e of state.entities) {
    if (e.kind === 'clone') { if (!e.dead) cloneTick(state, e, dt); continue; }
    if (e.kind !== 'creature') continue;
    if (e.w3frenzy && e.w3frenzy.until <= state.time) e.w3frenzy = null;
    if (e.tl.cheeks && state.time - (e.tl.cheeksT || 0) > 6) e.tl.cheeks = false; // volle Backen halten 6 s
    const an = e.tl.anchor;
    if (an && state.time >= an.at) { // Zeitanker
      e.tl.anchor = null;
      if (!e.dead) {
        const fx = e.x, fz = e.z;
        emit(state, 'fx', { shape: 'dash', x: e.x, z: e.z, dx: (an.x - e.x) / (len(an.x - e.x, an.z - e.z) || 1), dz: (an.z - e.z) / (len(an.x - e.x, an.z - e.z) || 1), len: len(an.x - e.x, an.z - e.z), element: e.def.element, id: e.id });
        e.x = e.px = an.x; e.z = e.pz = an.z; e.kx = e.kz = 0; e.dash = null;
        const back = Math.min(Math.max(0, an.hp - e.hp), an.cap * e.maxHp) * hp(e);
        if (back > 0) healUnit(state, e, back);
        emit(state, 'fx', { shape: 'circle', fx: 'fear', x: e.x, z: e.z, r: 1.3, element: e.def.element, id: e.id });
        if (an.boom) { emit(state, 'fx', { shape: 'circle', fx: 'fear', x: fx, z: fz, r: an.boom.r, element: e.def.element, id: e.id }); for (const o of enemiesOf(state, e)) if (len(o.x - fx, o.z - fz) <= an.boom.r + o.stats.radius) hit(state, e, o, an.boom.damage * stageOf(e).ability, { sp: true, from: { x: fx, z: fz }, statusChance: 0 }); }
      }
    }
    const ws = e.w3store;
    if (ws && state.time >= ws.until) { // Tiefensprudel: Geysir bricht aus
      e.w3store = null;
      if (e.dead) continue;
      let t = null, bd = 9.5;
      for (const o of enemiesOf(state, e)) { if (o.structure || (o.seen && o.seen[e.team] === false)) continue; const dd = len(o.x - e.x, o.z - e.z); if (dd < bd && (o.kind === 'creature' || !t || t.kind !== 'creature')) { bd = dd; t = o; } }
      const c = t ? { x: t.x, z: t.z } : { x: e.x + Math.cos(e.facing) * 3, z: e.z + Math.sin(e.facing) * 3 };
      const dmg = Math.min(ws.cap, Math.max(ws.min, ws.acc * ws.frac / Math.max(0.1, e.stats.power * CONFIG.hpScale))) * stageOf(e).ability;
      emit(state, 'fx', { shape: 'circle', fx: 'geyser', x: c.x, z: c.z, r: ws.r, element: e.def.element, id: e.id });
      for (const o of enemiesOf(state, e)) if (len(o.x - c.x, o.z - c.z) <= ws.r + o.stats.radius) hit(state, e, o, dmg, { sp: true, kb: ws.kb, from: c, statusChance: 0 });
      if (ws.pull) state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: 'current', x: c.x, z: c.z, r: ws.r, t: ws.pull.dur, t0: ws.pull.dur, pullSpeed: ws.pull.speed, dps: ws.pull.dps || 0 });
    }
  }
}
// Kopie: sucht sich den nächsten Gegner und greift mit dem Grundangriff an; sonst folgt sie dem Besitzer
function cloneTick(state, c, dt) {
  const owner = entityById(state, c.copyOf);
  if (!owner || owner.dead || state.time >= c.until) { cloneGone(state, c, false); return; }
  if (c.passive) { c.move.mode = null; return; }
  const t = nearestEnemy(state, c, 9);
  if (t) {
    const d = len(t.x - c.x, t.z - c.z) - (t.stats.radius || 0);
    if (d <= kitOf(c).A.range - 0.4) { c.move.mode = null; if (canCast(c, 'A')) cast(state, c, 'A', norm(t.x - c.x, t.z - c.z)); }
    else c.move = { mode: 'to', x: t.x, z: t.z, target: null };
  } else if (len(owner.x - c.x, owner.z - c.z) > 3) c.move = { mode: 'to', x: owner.x, z: owner.z, target: null };
  else c.move.mode = null;
}

// Erfolgreicher Konter (aufgerufen aus combat.js)
export function counterSuccess(state, e, attacker, blockedAmt = 0) {
  const c = e.counter;
  if (!c) return;
  if (c.stun && attacker && !attacker.dead && Math.hypot(attacker.x - e.x, attacker.z - e.z) <= 4) setStatus(state, attacker, e, 'stun', c.stun);
  if (c.status && attacker && !attacker.dead) setStatus(state, attacker, e, c.status[0], c.status[1]);
  if (c.shieldFromBlocked && blockedAmt > 0) giveShield(state, e, blockedAmt * c.shieldFromBlocked, 2);
  TALENTS[e.def.talent?.id]?.onCounter?.(state, e);
  if (c.slow && attacker && !attacker.dead) setStatus(state, attacker, e, 'slow', c.slow);
  if (c.shield) giveShield(state, e, c.shield * e.maxHp * hp(e), 2);
  if (c.haste) { e.status.haste = Math.max(e.status.haste, c.haste); emit(state, 'fx', { shape: 'buff', x: e.x, z: e.z, id: e.id }); }
}

// Schild läuft ab oder zerbricht (aufgerufen aus sim.js / combat.js)
export function shieldEnded(state, e, broken) {
  const fx = e.shieldFx;
  e.shieldFx = null;
  if (!fx) return;
  if (broken && fx.onBreak) {
    const ob = fx.onBreak;
    emit(state, 'fx', { shape: 'circle', fx: 'crystalburst', x: e.x, z: e.z, r: ob.r, element: e.def.element, id: e.id });
    for (const o of enemiesOf(state, e)) if (len(o.x - e.x, o.z - e.z) <= ob.r + o.stats.radius) {
      hit(state, e, o, ob.damage * stageOf(e).ability, { sp: true, from: { x: e.x, z: e.z }, status: ob.status, statusChance: ob.status ? 1 : 0, kb: ob.kb || 0 });
    }
    if (ob.leave) state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: 'firetrail', x: e.x, z: e.z, r: ob.r, t: ob.leave.dur, t0: ob.leave.dur, dps: ob.leave.dps * stageOf(e).ability, status: ['burn', 1] }); // Kraterschild: Lavaboden
  }
  if (broken && fx.breakSpeed) speedUp(state, e, fx.breakSpeed); // Sonnenschild
  if (!broken && fx.onExpire) {
    if (fx.onExpire.heal) healUnit(state, e, fx.onExpire.heal * e.maxHp * hp(e));
    if (fx.onExpire.speed) speedUp(state, e, fx.onExpire.speed);
  }
}

export function runSteps(state, e, steps, ctx) {
  for (const s of steps) {
    if (s.warnLine && s.at) emit(state, 'fx', { shape: 'warnline', x: e.x, z: e.z, dx: ctx.x, dz: ctx.z, len: s.len * stageOf(e).area, width: s.width * stageOf(e).area, dur: s.at, element: e.def.element, id: e.id });
    if (s.warn && s.center !== 'self') {
      const c = s.center === 'point' ? { x: ctx.point.x + ctx.x * (s.offset || 0), z: ctx.point.z + ctx.z * (s.offset || 0) } : null;
      if (c) {
        const r = s.radius * stageOf(e).area;
        emit(state, 'fx', { shape: 'warn', x: c.x, z: c.z, r, dur: s.at, element: e.def.element, id: e.id });
        (state.warnings ||= []).push({ team: e.team, x: c.x, z: c.z, r, until: state.time + s.at });
      }
    }
    if (!s.at) runStep(state, e, s, ctx);
    else schedule(state, s.at, () => runStep(state, e, s, ctx));
  }
}

// „Jeder n-te Treffer“: Zähler des Grundangriffs. Gibt Schadens-Faktor, Effekt-Name und Sonder-Effekte zurück
function basicHit(e, ab) {
  const every = ab.proc?.every || (ab.third ? 3 : 0);
  if (!every) return { mul: 1 };
  e.aHits = (e.aHits || 0) + 1;
  if (e.aHits % every !== 0) return { mul: 1 };
  const mul = (ab.third?.mul || 1) * (ab.proc?.mul || 1);
  return { mul, fx: ab.third?.fx || (ab.proc ? 'proc' : null), proc: ab.proc || null };
}

const TYPES = {
  projectile(state, e, ab, aim) {
    const th = basicHit(e, ab);
    const pierce = !!(th.proc?.pierce) || !!e.pierceNext;
    e.pierceNext = false;
    let proc = th.proc;
    if (e.markNext) { proc = { ...(proc || {}), mark: e.markNext }; e.markNext = 0; }
    const wave = (e.tl.waveA || 0) > state.time; // Kampfruf: Grundangriffe fliegen als Druckwelle durch die Linie
    spawnProjectile(state, e, aim, { ...ab, mul: th.mul, fx: wave ? 'punch' : ab.fx, ...(wave ? { pierce: true, radius: 0.6 } : {}) }, { proc, onMarked: ab.onMarked, speedMul: th.proc?.speed || 1, pierceLeft: pierce ? 1 : 0, each: !!ab.each });
    if (th.proc) emit(state, 'fx', { shape: 'proc', x: e.x, z: e.z, element: e.def.element, id: e.id });
    e.castLockT = 0.12;
  },
  // Nahkampf: trifft das Ziel direkt vor dir (bevorzugt in Zielrichtung, sonst den nächsten Gegner in Reichweite)
  melee(state, e, ab, aim) {
    e.castLockT = 0.15;
    const a0 = Math.atan2(aim.z, aim.x);
    let best = null, bs = Infinity;
    for (const o of enemiesOf(state, e)) {
      if (o.seen && o.seen[e.team] === false) continue;
      const d = len(o.x - e.x, o.z - e.z);
      if (d > ab.range + o.stats.radius) continue;
      let da = Math.atan2(o.z - e.z, o.x - e.x) - a0;
      da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
      const score = d + da * 1.5;
      if (score < bs) { bs = score; best = o; }
    }
    if (best) e.facing = Math.atan2(best.z - e.z, best.x - e.x);
    const th = basicHit(e, ab);
    let proc = th.proc;
    if (e.markNext) { proc = { ...(proc || {}), mark: e.markNext }; e.markNext = 0; }
    const fxName = th.fx === 'proc' ? ab.fx : th.fx || ab.fx;
    const dx = Math.cos(e.facing), dz = Math.sin(e.facing);
    schedule(state, ab.windup || 0.1, () => {
      if (e.dead) return;
      const t = best && !best.dead && len(best.x - e.x, best.z - e.z) <= ab.range + best.stats.radius + 0.6 ? best : null;
      emit(state, 'fx', { shape: 'melee', fx: fxName, element: e.def.element, id: e.id, x: t ? t.x : e.x + dx * ab.range * 0.8, z: t ? t.z : e.z + dz * ab.range * 0.8, dx, dz, hit: !!t, strong: th.mul > 1 || !!proc });
      if (!t) return;
      const pm = preMul(state, e, t, ab);
      const done = hit(state, e, t, ab.damage * th.mul * pm, { statusChance: ab.statusChance, from: { x: e.x, z: e.z }, kb: th.mul > 1 ? 3 : 0 });
      if (ab.each?.lifesteal && done > 0) lifesteal(state, e, done * ab.each.lifesteal, ab.each.overflowAlly); // Moosbiss
      eachHit(state, e, t, ab);
      if (proc) applyProc(state, e, t, proc, { dx, dz, damage: ab.damage * th.mul });
      if (ab.onMarked && isMarkedBy(t, e)) applyMarkedEffects(state, e, t, ab.onMarked);
    });
  },
  pattern(state, e, ab, aim, slot, second) {
    e.castLockT = ab.castLock || 0.3;
    runSteps(state, e, second && ab.recastSteps ? ab.recastSteps : ab.steps, { x: aim.x, z: aim.z, point: aim.point, reach: ab.castRange, slot, ox: e.x, oz: e.z });
  },
  // Ausweichsprung (Ausweichen, Luftsprung, Tunnelstoß, Phasenschritt …)
  dash(state, e, ab, aim, slot, second) {
    // Ausweichen geht in Laufrichtung (Joystick), sonst in die gezogene Richtung
    let d = aim;
    if (e.moving && e.move.mode === 'dir' && len(e.move.x, e.move.z) > 0.2) d = norm(e.move.x, e.move.z);
    const from = { x: e.x, z: e.z };
    e.dash = { t: ab.duration, vx: (d.x * ab.distance) / ab.duration, vz: (d.z * ab.distance) / ab.duration, from, dodge: true,
      trail: second ? null : ab.trail, emerge: ab.burrow ? ab.emerge : null, afterSpeed: ab.afterSpeed };
    e.invulT = Math.max(e.invulT, ab.invuln);
    e.dodgeUntil = state.time + ab.invuln;
    e.facing = Math.atan2(d.z, d.x);
    const to = { x: e.x + d.x * ab.distance, z: e.z + d.z * ab.distance };
    if (ab.burrow) { e.noclipT = Math.max(e.noclipT, ab.duration + 0.1); e.burrowT = ab.duration; emit(state, 'fx', { shape: 'burrow', x: from.x, z: from.z, x2: to.x, z2: to.z, dur: ab.duration, element: e.def.element, id: e.id }); }
    if (ab.phase) e.noclipT = Math.max(e.noclipT, ab.duration + 0.3);
    if (ab.ghost) e.ghostT = ab.duration + 0.05; // durch Hindernisse
    if (ab.nextHit) e.nextHitMul = Math.max(e.nextHitMul, ab.nextHit);
    if (ab.haste) e.status.haste = Math.max(e.status.haste, ab.haste);
    if (ab.veil) e.status.veil = Math.max(e.status.veil, ab.duration + ab.veil);
    if (ab.markNext) e.markNext = ab.markNext;
    if (ab.pierceNext) e.pierceNext = true;
    if (ab.guard) { e.guardMul = ab.guard.mul; e.guardT = ab.guard.dur; e.guardFx = {}; }
    if (ab.slowNearest) { const t = nearestEnemy(state, e, ab.slowNearest.r); if (t) setStatus(state, t, e, ab.slowNearest.status[0], ab.slowNearest.status[1]); }
    if (ab.leave && !second) state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: ab.leave.fx || 'dust', x: from.x, z: from.z, r: ab.leave.r, t: ab.leave.dur, t0: ab.leave.dur, dps: (ab.leave.dps || 0) * stageOf(e).ability, status: ab.leave.status, onEnter: ab.leave.onEnter || null });
    if (ab.cleanse) { e.status.slow = 0; e.status.mire = 0; e.status.gust = 0; e.status.root = 0; } // Tintenrolle
    if (ab.ccImmune) { e.status.frostres = Math.max(e.status.frostres, ab.ccImmune); e.rootImmT = Math.max(e.rootImmT || 0, ab.ccImmune); e.status.slow = 0; e.status.root = 0; }
    if (ab.startGust) { // Böe am Absprungpunkt schiebt Verfolger weg
      emit(state, 'fx', { shape: 'circle', fx: 'gale', x: from.x, z: from.z, r: ab.startGust.r, element: e.def.element, id: e.id });
      for (const o of enemiesOf(state, e)) if (!o.immobile && len(o.x - from.x, o.z - from.z) <= ab.startGust.r + o.stats.radius) { const n = norm(o.x - from.x, o.z - from.z); o.kx += n.x * ab.startGust.kb; o.kz += n.z * ab.startGust.kb; }
    }
    if (ab.allySpeed) for (const o of alliesOf(state, e)) {
      if (o !== e && len(o.x - e.x, o.z - e.z) <= ab.allySpeed.r) speedUp(state, o, ab.allySpeed);
    }
    if (!second) TALENTS[e.def.talent.id]?.onDash?.(state, e, from, to);
  },
  block(state, e, ab) {
    e.blockT = ab.duration;
    e.parryT = ab.parry;
    e.castLockT = ab.duration * 0.6;
  },
};

// Wird von der Simulation aufgerufen, solange ein Fähigkeits-Sprung läuft
export function dashHits(state, e) {
  const d = e.dash;
  if (d?.curve) { const a = d.curve / 30, c = Math.cos(a), s2 = Math.sin(a), vx = d.vx * c - d.vz * s2, vz = d.vx * s2 + d.vz * c; d.vx = vx; d.vz = vz; } // Kurvenflug (je Takt ein Stück drehen)
  if (d?.carry) { // Gezeitenrolle: getroffene Gegner werden mitgerissen
    const sp = Math.hypot(d.vx, d.vz) || 1;
    for (const id of d.carry) {
      const o = entityById(state, id);
      if (!o || o.dead) continue;
      const gap = o.stats.radius + e.stats.radius + 0.2;
      o.x = e.x + (d.vx / sp) * gap; o.z = e.z + (d.vz / sp) * gap; o.kx = o.kz = 0;
    }
  }
  if (!d || !d.damage) return;
  for (const o of enemiesOf(state, e)) {
    if (d.hitIds.has(o.id)) continue;
    if (len(o.x - e.x, o.z - e.z) <= d.width / 2 + o.stats.radius + 0.3) {
      d.hitIds.add(o.id);
      const marked = isMarkedBy(o, e);
      hit(state, e, o, d.damage * (marked && d.markedBonus ? d.markedBonus : 1), { sp: true, kb: d.kb, from: { x: e.x - d.vx * 0.05, z: e.z - d.vz * 0.05 } });
      if (d.mark) mark(state, o, e, d.mark);
      if (d.extend) { d.t += d.extend / (Math.hypot(d.vx, d.vz) || 1); d.extend = 0; } // Magmawalze rollt weiter
      if (d.carry && !o.immobile && !o.structure && o.def?.role !== 'BOSS' && (d.carryMax ?? 1) > d.carry.length) d.carry.push(o.id);
      if (d.rootOnHit) setStatus(state, o, e, 'root', d.rootOnHit);
      if (d.slowOnHit) setStatus(state, o, e, 'slow', d.slowOnHit);
      if (d.slowIfMarked && marked) setStatus(state, o, e, 'slow', d.slowIfMarked);
      if (d.knockup) setStatus(state, o, e, 'knockup', d.knockup);
      if (d.execMark && !o.structure) { o.execMark = { by: e.id, until: state.time + d.execMark.dur, below: d.execMark.below, frac: d.execMark.frac, cdr: d.execMark.cdr || 0 }; mark(state, o, e, d.execMark.dur); }
      if (d.refundIfMarked && marked && d.slot) e.tl.refund = { slot: d.slot, f: d.refundIfMarked };
      if (d.shieldOnHit && !d.shielded) { d.shielded = true; giveShield(state, e, d.shieldOnHit * e.maxHp * stageOf(e).ability * hp(e), 2); }
      if (d.stopOnHit) { d.t = 0; emit(state, 'fx', { shape: 'melee', fx: 'kick', element: e.def.element, id: e.id, x: o.x, z: o.z, dx: 0, dz: 0, hit: true, strong: true }); return; }
    }
  }
}

export function dashEnded(state, e, d) {
  e.tl.dashEnd = state.time;
  TALENTS[e.def.talent?.id]?.onDashEnd?.(state, e, d);
  // Spur entlang des Weges (Stromspur, Glutschritt, Schneepfad …)
  if (d.trail && d.from) {
    const to = { x: e.x, z: e.z };
    zonesAlong(state, e, d.from, to, d.trail, 0);
    if (d.trail.parallel) { zonesAlong(state, e, d.from, to, d.trail, d.trail.parallel); zonesAlong(state, e, d.from, to, d.trail, -d.trail.parallel); }
  }
  if (d.emerge) { // Auftauchen nach dem Tunnel
    const em = d.emerge;
    emit(state, 'fx', { shape: 'circle', fx: 'quake', x: e.x, z: e.z, r: em.r, element: e.def.element, id: e.id });
    for (const o of enemiesOf(state, e)) if (len(o.x - e.x, o.z - e.z) <= em.r + o.stats.radius) {
      if (em.damage) hit(state, e, o, em.damage * stageOf(e).ability, { sp: true, kb: em.kb, from: { x: e.x, z: e.z }, status: em.status, statusChance: em.status ? 1 : 0 });
      else if (em.status) setStatus(state, o, e, em.status[0], em.status[1]);
    }
  }
  if (d.afterSpeed) speedUp(state, e, d.afterSpeed);
  if (d.rain && e.tl.wBack) { e.tl.wBack = null; rainAt(state, e, d.from, d.rain); } // Himmelsflug: Dornenregen am Startpunkt
  if (d.afterGuard) { e.guardMul = d.afterGuard.mul; e.guardT = d.afterGuard.dur; e.guardFx = {}; }
  if (e.tl.refund) { const r = e.tl.refund; e.cds[r.slot] *= 1 - r.f; e.tl.refund = null; }
  if (d.then) runSteps(state, e, d.then, d.ctx);
}

// ---------- Welle 1: laufende Effekte (aus sim.js je Takt aufgerufen) ----------
export function w1Tick(state, e, dt) {
  e.tl.now = state.time;
  // ---- Welle 2 ----
  if (e.tl.lx !== undefined) e.tl.mv = Math.min(10, (e.tl.mv || 0) + len(e.x - e.tl.lx, e.z - e.tl.lz)); // gelaufene Strecke (Dornenkralle)
  e.tl.lx = e.x; e.tl.lz = e.z;
  if (e.bleed && e.bleed.t > 0) { // Bluten / Nachbrennen
    const h = Math.min(e.bleed.t, dt);
    e.bleed.acc += e.bleed.ps * h; e.bleed.t -= dt;
    if (e.bleed.acc >= 1) { const d = Math.floor(e.bleed.acc); e.bleed.acc -= d; applyDamage(state, entityById(state, e.bleed.by), e, d, { dot: true }); if (e.dead) return; }
    if (e.bleed.t <= 0) e.bleed = null;
  }
  const dp = e.depot;
  if (dp) { // Kumuluspolster: aufgestauten Schaden langsam abziehen
    if (dp.pool > 0) {
      const d = Math.min(dp.pool, dp.rate * dt); dp.pool -= d; dp.acc += d;
      if (dp.acc >= 1) { const n = Math.floor(dp.acc); dp.acc -= n; e.hp -= n; e.lastHitT = state.time; if (e.hp <= 0) { e.hp = 1; } }
    }
    if (state.time >= dp.until && dp.endShield && !dp.shieldDone) { dp.shieldDone = true; giveShield(state, e, dp.endShield * e.maxHp * stageOf(e).ability * hp(e), 3); }
    if (state.time >= dp.until && dp.pool <= 0.01) e.depot = null;
  }
  if (e.tl.ret && state.time >= e.tl.ret.at) { // Geisterpendel: zurück zum Startpunkt
    const r = e.tl.ret; e.tl.ret = null;
    const free = !ARENA.obstacles.some((o) => len(r.x - o.x, r.z - o.z) < o.r + e.stats.radius);
    if (free && !e.dead && !(e.status.root > 0) && !e.jump) {
      emit(state, 'fx', { shape: 'dash', x: e.x, z: e.z, dx: (r.x - e.x) / (len(r.x - e.x, r.z - e.z) || 1), dz: (r.z - e.z) / (len(r.x - e.x, r.z - e.z) || 1), len: len(r.x - e.x, r.z - e.z), element: e.def.element, id: e.id });
      e.x = r.x; e.z = r.z; e.kx = e.kz = 0;
      if (r.heal) healUnit(state, e, r.heal * e.maxHp * hp(e));
    }
  }
  const sk = e.tl.spark;
  if (sk) { // Säbelflitzer: Funkenspur
    if (state.time > sk.until || !(e.buffs.speed > 0)) e.tl.spark = null;
    else if ((sk.acc += dt) >= 0.25) { sk.acc = 0; state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: 'sparktrail', x: e.x, z: e.z, r: 0.7, t: 1.2, t0: 1.2, dps: sk.dps * stageOf(e).ability }); }
  }
  if (e.oath && state.time > e.oath.until) e.oath = null;
  if (e.empower && (state.time > e.empower.until || e.empower.n <= 0)) e.empower = null;
  // Zweiter Einsatz verpasst → volle Abklingzeit
  for (const slot of ['Q', 'W', 'E', 'R']) {
    const rp = e.tl['rp' + slot];
    if (rp && state.time > rp.until) { e.cds[slot] = Math.max(e.cds[slot], rp.cd); e.tl['rp' + slot] = null; }
  }
  if (e.kbImmT > 0) e.kbImmT -= dt;
  if (e.stunImmT > 0) e.stunImmT -= dt;
  if (e.rootImmT > 0) e.rootImmT -= dt;
  // Klammergriff
  const g = e.grab;
  if (g) {
    const t = entityById(state, g.id);
    if (!t || t.dead || e.dead || state.time >= g.until || e.status.stun > 0) {
      if (t && !t.dead && !e.dead && g.end && state.time >= g.until) { // Championgriff: Kopfstoß zum Schluss
        hit(state, e, t, g.end.damage * stageOf(e).ability, { sp: true, status: ['stun', g.end.stun], statusChance: 1, from: { x: e.x, z: e.z } });
        emit(state, 'fx', { shape: 'melee', fx: 'punch', element: e.def.element, id: e.id, x: t.x, z: t.z, dx: 0, dz: 0, hit: true, strong: true });
      }
      e.grab = null;
    } else if (g.drag) {
      const gap = t.stats.radius + e.stats.radius + 0.1;
      t.x = e.x + Math.cos(e.facing) * gap; t.z = e.z + Math.sin(e.facing) * gap; t.kx = t.kz = 0;
    }
  }
}
// Zone ohne Sprints (Korallenorkan)?
export function inNoDash(state, e) {
  if (e.status.grounded > 0) return true; // Gewitterwolke: kein Sprint, kein Sprung
  for (const z of state.zones) if (z.noDash && z.team !== e.team && len(e.x - z.x, e.z - z.z) < z.r + e.stats.radius) return true;
  return false;
}
// Ketten (Phantomurteil): geteilter Schaden, Losreißen betäubt
export function linksTick(state, dt) {
  if (!state.links?.length) return;
  state.links = state.links.filter((l) => {
    if (state.time >= l.until) return false;
    const os = l.ids.map((id) => entityById(state, id)).filter((o) => o && !o.dead);
    if (l.pairSnap && os.length >= 2) { // Rauchfessel: wer sich zu weit voneinander entfernt, wird festgehalten
      const cx = os.reduce((a, o) => a + o.x, 0) / os.length, cz = os.reduce((a, o) => a + o.z, 0) / os.length;
      if (os.some((o) => len(o.x - cx, o.z - cz) > l.pairSnap.r / 2)) {
        const owner = entityById(state, l.owner);
        for (const o of os) setStatus(state, o, owner, 'root', l.pairSnap.root);
        return false;
      }
    }
    if (l.dps) { const owner = entityById(state, l.owner); if (owner) for (const o of os) { l.acc[o.id] = (l.acc[o.id] || 0) + l.dps * dt * owner.stats.power * CONFIG.hpScale; if (l.acc[o.id] >= 1) { const d = Math.floor(l.acc[o.id]); l.acc[o.id] -= d; applyDamage(state, owner, o, d, { dot: true }); } } }
    if (l.snap) for (const o of os) if (len(o.x - l.cx, o.z - l.cz) > l.snap.r) {
      const owner = entityById(state, l.owner);
      setStatus(state, o, owner, 'stun', l.snap.stun);
      l.ids = l.ids.filter((id) => id !== o.id);
    }
    l.fxT -= dt;
    if (l.fxT <= 0) { l.fxT = 0.45; for (let i = 1; i < os.length; i++) emit(state, 'fx', { shape: 'chainlink', x: os[i - 1].x, z: os[i - 1].z, x2: os[i].x, z2: os[i].z, element: l.element, id: l.owner }); }
    return l.ids.length >= 2;
  });
}
// Wird aus combat.js aufgerufen: Schaden an einem Gekettetn trifft die anderen
export function linkShare(state, attacker, target, d) {
  if (!state.links?.length || !attacker || d < 2) return;
  for (const l of state.links) {
    if (l.team !== attacker.team || !l.ids.includes(target.id)) continue;
    for (const id of l.ids) {
      if (id === target.id) continue;
      const o = entityById(state, id);
      if (o && !o.dead) applyDamage(state, attacker, o, Math.round(d * l.share), { dot: true, linked: true });
    }
  }
}
// ---------- Welle 2: Schadens-Regeln (aus combat.js) ----------
// Faktor auf den Schaden vor Rüstung: Glutsegen, Schwächungen, Kranichschwur, Durchschlag
export function w2DamageMul(state, a, t, opts) {
  let m = 1;
  if (a.empower && !opts.dot && a.empower.n > 0 && state.time <= a.empower.until) { m *= a.empower.mul; a.empower.n--; const es = a.empower.status; if (es && !t.structure) schedule(state, 0, () => { if (!t.dead) setStatus(state, t, a, es[0], es[1]); }); }
  const o = a.dbf?.out; if (o && state.time < o.until) m *= o.mul;
  const i = t.dbf?.in; if (i && state.time < i.until && (!i.by || i.by === a.id)) m *= i.mul;
  if (a.oath && state.time <= a.oath.until) m *= a.oath.mul;
  if (a.depot?.shave && a.depot.pool > 0 && !opts.dot) a.depot.pool *= 1 - a.depot.shave; // Wolkenbär: eigene Treffer bauen das Polster ab
  return m;
}
// Durchschlag des Grundangriffs (Obsidiansplitter) und des Talents (Obsidianhorn)
export function penOf(a, opts) {
  if (a.kind !== 'creature') return 0;
  return (!opts.sp && !opts.dot ? kitOf(a)?.A?.each?.pen || 0 : 0) + (TALENTS[a.def.talent?.id]?.pen || 0) + (opts.pen || 0);
}
// Schutzwall (Waldbrandbogen): abgefangenen Schaden sammeln
export function storePrevented(state, t, d) {
  for (const z of state.zones) if (z.store && z.team === t.team && len(t.x - z.x, t.z - z.z) < z.r + t.stats.radius) { z.store.stored += d * (1 - (z.allyGuard || 1)); return; }
}
// Kumuluspolster: einen Teil des Schadens aufstauen (gibt den Rest zurück)
export function depotTake(state, t, d) {
  const dp = t.depot;
  if (!dp || state.time > dp.until) return d;
  const x = d * dp.frac; dp.pool += x; dp.rate = dp.pool / dp.spread;
  return d - x;
}
// Nach einem Treffer: Saugnapfgriff (zweiter Treffer hält fest), Zickzack-Donner (Blitz bei wenig Leben)
export function w2AfterHit(state, a, t, opts) {
  const rh = t.rehit;
  if (rh && rh.by === a.id && state.time <= rh.until && !opts.dot && !t.dead) { t.rehit = null; setStatus(state, t, a, 'root', rh.root); emit(state, 'fx', { shape: 'circle', fx: 'current', x: t.x, z: t.z, r: 1, element: a.def.element, id: a.id }); }
}
export function execCheck(state, t) {
  const m = t.execMark;
  if (!m || t.dead || t.hp <= 0) return;
  if (state.time > m.until) { t.execMark = null; return; }
  if (t.hp / t.maxHp >= m.below) return;
  t.execMark = null;
  const owner = entityById(state, m.by);
  if (!owner || owner.dead) return;
  let d = m.frac * t.maxHp;
  if ((state.rift || state.royale) && t.kind === 'creature') d = Math.min(d * (CONFIG.pvpMul ?? 1) * (state.royale ? 0.38 : 1), t.maxHp * (CONFIG.pvpHitCap ?? 1));
  emit(state, 'fx', { shape: 'chainlink', x: t.x, z: t.z + 0.01, x2: t.x, z2: t.z, element: owner.def.element, id: owner.id });
  emit(state, 'fx', { shape: 'circle', fx: 'quake', x: t.x, z: t.z, r: 1.2, element: owner.def.element, id: owner.id });
  if (m.cdr) owner.cds.R = Math.max(0, owner.cds.R - m.cdr);
  schedule(state, 0, () => { if (!t.dead) applyDamage(state, owner, t, Math.max(1, Math.round(d)), { dot: true }); });
}
// Zonen-Takt (aus sim.js): Blitze der Gewitterwolke, Ende des Schutzwalls
export function zoneTick(state, z, owner, dt) {
  if (z.driftT && (z.vx || z.vz)) { z.driftT -= dt; if (z.driftT <= 0) { z.vx = z.vz = 0; } }
  const p = z.pulse;
  if (p && p.left > 0 && owner && !owner.dead) {
    p.acc += dt;
    if (p.acc >= p.every) {
      p.acc = 0; p.left--;
      emit(state, 'fx', { shape: 'circle', fx: 'zap', x: z.x, z: z.z, r: z.r, element: owner.def.element, id: owner.id });
      for (const o of enemiesOf(state, owner)) if (len(o.x - z.x, o.z - z.z) < z.r + o.stats.radius) {
        hit(state, owner, o, p.damage, { sp: true, from: { x: z.x, z: z.z }, statusChance: 0 });
        if (p.status && !o.dead) setStatus(state, o, owner, p.status[0], p.status[1]);
      }
    }
  }
}
export function zoneEnded(state, z, owner) {
  const s = z.store;
  if (!s || !owner || owner.dead) return;
  const extra = s.stored * s.frac / Math.max(0.1, owner.stats.power * CONFIG.hpScale);
  const dmg = Math.min(s.cap, Math.max(s.min, extra)) * stageOf(owner).ability;
  const L = s.len, W = s.width, dx = z.dx || Math.cos(owner.facing), dz = z.dz || Math.sin(owner.facing);
  emit(state, 'fx', { shape: 'rect', fx: 'firewave', x: z.x, z: z.z, dx, dz, len: L, width: W, element: owner.def.element, id: owner.id });
  for (const o of enemiesOf(state, owner)) {
    const rx = o.x - z.x, rz = o.z - z.z, along = rx * dx + rz * dz, side = Math.abs(rx * dz - rz * dx);
    if (along >= -1 && along <= L + o.stats.radius && side <= W / 2 + o.stats.radius) hit(state, owner, o, dmg, { sp: true, status: s.status, statusChance: s.status ? 1 : 0, from: { x: z.x, z: z.z } });
  }
  if (s.leave) for (let k = 1; k <= 4; k++) state.zones.push({ id: newId(state), owner: owner.id, team: owner.team, element: owner.def.element, kind: 'zone', fx: 'firetrail', x: z.x + dx * L * k / 4.5, z: z.z + dz * L * k / 4.5, r: W / 3, t: s.leave.dur, t0: s.leave.dur, dps: s.leave.dps * stageOf(owner).ability, status: ['burn', 1] });
}
// Mauern, durch die Gegner nicht hindurch können (Lindwurmnebel)
export function solidPush(state, e) {
  if (e.immobile || e.ghostT > 0) return;
  for (const z of state.zones) {
    if (!z.solid || z.team === e.team) continue;
    const dx = e.x - z.x, dz = e.z - z.z, d = Math.hypot(dx, dz), min = z.r + e.stats.radius;
    if (d < min) { const n = d > 1e-4 ? { x: dx / d, z: dz / d } : { x: 1, z: 0 }; e.x = z.x + n.x * min; e.z = z.z + n.z * min; }
  }
}
// Schild-Effekt „Nahkämpfer verbrennen“ (Flammenschild)
export function shieldBurn(state, t, a) {
  const b = t.shieldHp > 0 ? t.shieldFx?.burn : 0;
  if (b && a?.kind === 'creature' && !a.dead) setStatus(state, a, t, 'burn', b);
}

// Abwehr endet (Titanruhe: Schockwelle)
export function guardEnded(state, e) {
  const eb = e.guardFx?.endBurst;
  if (!eb || e.dead) return;
  emit(state, 'fx', { shape: 'circle', fx: 'quake', x: e.x, z: e.z, r: eb.r, element: e.def.element, id: e.id });
  for (const o of enemiesOf(state, e)) if (len(o.x - e.x, o.z - e.z) <= eb.r + o.stats.radius) hit(state, e, o, eb.damage * stageOf(e).ability, { sp: true, from: { x: e.x, z: e.z }, kb: eb.kb || 0 });
}

// ---------- Talente (passive Fähigkeiten) aus der Insel-Arena ----------
const still = (e) => !e.moving && !e.dash;
export const TALENTS = {
  // Flammfuchs – Doppelschweif: nach dem Ausweichen zwei Brandspuren (Radius 20 px, 2,5 s, 6 Schaden/s, 0,9 s Brennen)
  t1: {
    onDash(state, e, from, to) {
      for (const p of [from, to]) {
        state.zones.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, kind: 'zone', fx: 'firetrail', x: p.x, z: p.z, r: 0.75 * stageOf(e).scale, t: 2.5, t0: 2.5, dps: 6, status: ['burn', 0.9] });
      }
    },
  },
  // Kickfuchs – Fuchsfinesse: perfekt ausgewichen → nächster Treffer +50 % und Ausweichen sofort wieder bereit
  t94: {
    onAvoid(state, e) {
      if (e.nextHitMul < 1.5) { e.nextHitMul = 1.5; e.cds.W = 0; emit(state, 'talent', { id: e.id, name: 'Fuchsfinesse' }); }
    },
  },
  // Korallisk – Korallenheilung: nach Schaden wächst langsam eine Korallenknospe nach (6 % der Leben, höchstens alle 6 s)
  t12: {
    onHurt(state, e, d) {
      if (d > e.maxHp * 0.02 && state.time - (e.tl.hl ?? -9) > 6) { e.tl.hl = state.time; e.tl.heal = e.maxHp * 0.06; emit(state, 'talent', { id: e.id, name: 'Korallenheilung', quiet: true }); }
    },
    tick(state, e, dt) {
      if (e.tl.heal > 0) { const h = Math.min(e.tl.heal, e.maxHp * 0.02 * dt); e.tl.heal -= h; e.hp = Math.min(e.maxHp, e.hp + h); }
    },
  },
  // Wurzelgolem – Wurzelhalt: kaum wegzustoßen, im Stand 20 % Rüstung
  t24: {
    kbMul: 0.3,
    inMul(state, e) { return still(e) ? 0.85 : 1; }, // Balancing: 20 % → 15 %
  },
  // Sturmfalke – Thermikflügel: in Bewegung bis zu +25 % Tempo
  t31: {
    tick(state, e, dt) { e.tl.r = e.moving ? Math.min(1, (e.tl.r || 0) + dt / 1.6) : Math.max(0, (e.tl.r || 0) - dt * 1.5); },
    speedMul(state, e) { return 1 + 0.25 * (e.tl.r || 0); },
  },
  // Sandmaul – Tiefenbohrer: +12 % Tempo, im eigenen Sandsog noch schneller
  t42: {
    speedMul(state, e) {
      const inZone = state.zones.some((z) => z.owner === e.id && z.loose && len(e.x - z.x, e.z - z.z) < z.r);
      return 1.12 * (inZone ? 1.2 : 1);
    },
  },
  // Nebelgeist – Nebelsaum: nach dem Ausweichen kurz durch Einheiten schweben
  t51: {
    onDash(state, e) { e.noclipT = 0.5; },
  },
  // Donnerschnecke – Spiralstrom: lädt sich im Stand auf; der nächste normale Treffer wird stärker
  t64: {
    tick(state, e, dt) { if (still(e)) e.tl.c = Math.min(3, (e.tl.c || 0) + dt); },
    outMul(state, e, target, opts) {
      if (!opts.sp && !opts.dot && (e.tl.c || 0) > 0.6) { const mul = 1 + 0.35 * e.tl.c; e.tl.c = 0; emit(state, 'talent', { id: e.id, name: 'Spiralstrom', quiet: true }); return mul; }
      return 1;
    },
  },
  // Glimmerdrache – Edelsteinflossen: Treffer von Fähigkeiten −15 % und laden die Spezialattacke 1 s schneller
  t71: {
    inMul(state, e, by, opts) { if (opts.sp) { e.cds.R = Math.max(0, e.cds.R - 1); return 0.85; } return 1; },
  },
  // Reifhirsch – Reifgeweih: Gegner in der Nähe (90 px) werden kalt und etwas langsamer
  t83: {
    tick(state, e) {
      for (const o of enemiesOf(state, e)) if (len(o.x - e.x, o.z - e.z) < 90 / 32) o.status.gust = Math.max(o.status.gust, 0.3);
    },
  },

  // ===== Welle 1 (19.11.2026) =====
  // Magmolch – Basalthaut: der erste Treffer nach 4 s Ruhe macht 30 % weniger Schaden
  t2: { inMul(state, e) { return state.time - (e.lastHitT ?? -99) > 4 ? 0.7 : 1; } },
  // Wellenotter – Wellenpfoten: im Wasser (Teiche) und in eigenen Zonen 20 % schneller
  t11: {
    speedMul(state, e) {
      const wet = !!state.monsoon?.on || (ARENA.ponds || []).filter((p) => !p.lava && !p.sand && !p.ice).some((p) => ((e.x - p.x) / p.rx) ** 2 + ((e.z - p.z) / p.rz) ** 2 < 1)
        || state.zones.some((z) => z.owner === e.id && len(e.x - z.x, e.z - z.z) < z.r);
      return wet ? 1.2 : 1;
    },
  },
  // Blütenmotte – Pollenwind: jeder 4. Grundangriff blendet 0,6 s
  t23: {
    outMul(state, e, t, opts) {
      if (opts.sp || opts.dot || !t || t.structure) return 1;
      e.tl.pw = (e.tl.pw || 0) + 1;
      if (e.tl.pw % 4 === 0) setStatus(state, t, e, 'blind', 0.6);
      return 1;
    },
  },
  // Himmelsqualle – Höhenauftrieb: nach 1 s Stillstand 25 % mehr Zauberreichweite
  t35: {
    tick(state, e, dt) { e.tl.st = still(e) ? (e.tl.st || 0) + dt : 0; },
    reachMul(state, e) { return (e.tl.st || 0) >= 1 ? 1.25 : 1; },
  },
  // Kiesboxer – Felsdeckung: nach einem erfolgreichen Block machen die nächsten 3 Grundangriffe 15 % mehr Schaden
  t41: {
    onCounter(state, e) { e.tl.fd = 3; emit(state, 'talent', { id: e.id, name: 'Felsdeckung' }); },
    outMul(state, e, t, opts) { if (!opts.sp && !opts.dot && (e.tl.fd || 0) > 0) { e.tl.fd--; return 1.15; } return 1; },
  },
  // Phantomritter – Leerpanzer: wird nur halb so weit weggestoßen
  t58: { kbMul: 0.5 },
  // Stromreiher – Leitfeder: alle 5 s springt ein Lichtbogen zwischen zwei nahen Gegnern
  t65: {
    tick(state, e, dt) {
      e.tl.lf = (e.tl.lf || 0) + dt;
      if (e.tl.lf < 5) return;
      const near = enemiesOf(state, e).filter((o) => !o.structure && len(o.x - e.x, o.z - e.z) < 6);
      for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
        const a = near[i], b = near[j];
        if (len(a.x - b.x, a.z - b.z) > 4) continue;
        e.tl.lf = 0;
        emit(state, 'fx', { shape: 'chainlink', x: a.x, z: a.z, x2: b.x, z2: b.z, element: e.def.element, id: e.id });
        hit(state, e, a, 5 * stageOf(e).ability, { sp: true, statusChance: 0 });
        hit(state, e, b, 5 * stageOf(e).ability, { sp: true, statusChance: 0 });
        return;
      }
    },
  },
  // Korallendrache – Riffhorn: kaum wegzustoßen, im Stand 10 % weniger Schaden
  t76: { kbMul: 0.5, inMul(state, e) { return still(e) ? 0.9 : 1; } },
  // Schneeeule – Eisfeder: im Flug löst sich alle 3 s eine Eisfeder, die den nächsten Gegner trifft
  t85: {
    tick(state, e, dt) {
      if (!e.moving) return;
      e.tl.ef = (e.tl.ef || 0) + dt;
      if (e.tl.ef < 3) return;
      const t = nearestEnemy(state, e, 8);
      if (!t) return;
      e.tl.ef = 0;
      spawnProjectile(state, e, norm(t.x - e.x, t.z - e.z), { speed: 12, range: 9, radius: 0.25, damage: 5, status: ['gust', 1], statusChance: 1, fx: 'icefeather', sp: true }, { minor: true });
    },
  },
  // Ringermuffel – Ringerruhe: wer ihn während der Abwehr trifft, macht seine nächste Fähigkeit 20 % stärker
  t93: {
    inMul(state, e) { if (e.guardT > 0) e.tl.grip = state.time + 3; return 1; },
    outMul(state, e, t, opts) { if (opts.sp && !opts.dot && (e.tl.grip || 0) > state.time) { e.tl.grip = 0; return 1.2; } return 1; },
  },

  // ===== Welle 2 (08.12.2026) =====
  // Fackelhirsch – Flammgeweih: Nahkampf-Angreifer verbrennen am Geweih (höchstens einmal pro Sekunde je Angreifer)
  t7: {
    onHurt(state, e, d, by) {
      if (!by || by.kind !== 'creature' || by.dead || len(by.x - e.x, by.z - e.z) > 3) return;
      const k = 'fg' + by.id;
      if ((e.tl[k] || 0) > state.time) return;
      e.tl[k] = state.time + 1;
      setStatus(state, by, e, 'burn', 1);
    },
  },
  // Tidenkrake – Gezeitenarme: jeder 2. Grundangriff-Treffer gibt 2 s lang 20 % mehr Reichweite für Fähigkeiten
  t14: {
    outMul(state, e, t, opts) { if (!opts.sp && !opts.dot && t && !t.structure) { e.tl.ga = (e.tl.ga || 0) + 1; if (e.tl.ga % 2 === 0) e.tl.gaT = state.time + 2; } return 1; },
    reachMul(state, e) { return (e.tl.gaT || 0) > state.time ? 1.2 : 1; },
  },
  // Kaktusklaue – Stachelwechsel: nach einem Sprung fliegen drei Stacheln in Sprungrichtung
  t27: {
    onDashEnd(state, e, d) {
      if (!d || !(d.vx || d.vz)) return;
      const a0 = Math.atan2(d.vz, d.vx);
      for (const da of [-0.25, 0, 0.25]) spawnProjectile(state, e, { x: Math.cos(a0 + da), z: Math.sin(a0 + da) }, { speed: 13, range: 4.5, radius: 0.22, damage: 3, fx: 'thorn', sp: true }, { minor: true });
    },
  },
  // Wolkenbär – Kumuluspolster: kaum wegzustoßen
  t38: { kbMul: 0.4 },
  // Obsidianbock – Obsidianhorn: alle Treffer durchschlagen 8 % der Rüstung
  t46: { pen: 0.08 },
  // Grabglöckchen – Grabgeläut: höchstens alle 6 s macht der nächste gegnerische Treffer 30 % weniger Schaden
  t54: { inMul(state, e, by, opts) { if (opts.dot || state.time < (e.tl.gg || 0)) return 1; e.tl.gg = state.time + 6; emit(state, 'talent', { id: e.id, name: 'Grabgeläut', quiet: true }); return 0.7; } },
  // Blitzhörnchen – Blitzschweif: beim Laufen lädt sich der Schweif auf (bis 3 s); der nächste Grundangriff wird bis 30 % stärker
  t61: {
    tick(state, e, dt) { if (e.moving || e.dash) e.tl.bs = Math.min(3, (e.tl.bs || 0) + dt); },
    outMul(state, e, t, opts) { if (!opts.sp && !opts.dot && (e.tl.bs || 0) > 0.5) { const m = 1 + 0.1 * e.tl.bs; e.tl.bs = 0; return m; } return 1; },
  },
  // Rauchlindwurm – Rauchpanzer: nach jeder Spezialattacke 1,5 s lang 15 % weniger Schaden
  t77: {
    onCast(state, e) { e.tl.rp = state.time + 1.5; },
    inMul(state, e) { return (e.tl.rp || 0) > state.time ? 0.85 : 1; },
  },
  // Gletscherbär – Gletscherhaut: Treffer gegen Schild oder Abwehr härten die Eisschicht (je 3 % weniger Schaden, bis 15 %, 4 s)
  t82: {
    inMul(state, e) {
      if (state.time > (e.tl.ghT || 0)) e.tl.gh = 0;
      const m = 1 - 0.03 * (e.tl.gh || 0);
      if (e.shieldHp > 0 || e.guardT > 0) { e.tl.gh = Math.min(5, (e.tl.gh || 0) + 1); e.tl.ghT = state.time + 4; }
      return m;
    },
  },
  // Klingenkranich – Federbalance: wird nur halb so weit weggestoßen
  t92: { kbMul: 0.5 },

  // ===== Welle 3 (09.12.2026) =====
  // Vulkorn – Magmawucht: der erste Grundangriff nach 3 m Anlauf stößt zusätzlich zurück
  t6: {
    outMul(state, e, t, opts) {
      if (opts.sp || opts.dot || !t || t.structure || (e.tl.mvw || 0) < 3) return 1;
      e.tl.mvw = 0; schedule(state, 0, () => { if (!t.dead) setStatus(state, t, e, 'push', 0, { x: e.x, z: e.z }); });
      return 1;
    },
    tick(state, e, dt) { e.tl.mvw = e.moving || e.dash ? Math.min(5, (e.tl.mvw || 0) + e.stats.speed * dt) : Math.max(0, (e.tl.mvw || 0) - dt * 4); },
  },
  // Tauchling – Blasenkrone: jeder Grundangriff-Treffer sammelt eine Blase (bis 3); die nächste Spezialattacke lädt je Blase 0,5 s schneller
  t16: {
    outMul(state, e, t, opts) { if (!opts.sp && !opts.dot && t && !t.structure) e.tl.bub = Math.min(3, (e.tl.bub || 0) + 1); return 1; },
    afterCast(state, e, slot) { if (slot !== 'A' && (e.tl.bub || 0) > 0) { e.cds[slot] = Math.max(0.3, e.cds[slot] - 0.5 * e.tl.bub); e.tl.bub = 0; } },
  },
  // Mooshase – Farnohren: ist ein Gegner in 4 m, lädt der Haken (W) 25 % schneller
  t21: { tick(state, e, dt) { if (e.cds.W > 0 && nearestEnemy(state, e, 4)) e.cds.W = Math.max(0, e.cds.W - dt * 0.25); } },
  // Wirbelwicht – Wirbelkern: höchstens alle 5 s lenkt ein Wirbel ein Geschoss ab (halber Schaden)
  t34: { inMul(state, e, by, opts) { if (!opts.projectile || state.time < (e.tl.wk || 0)) return 1; e.tl.wk = state.time + 5; emit(state, 'talent', { id: e.id, name: 'Wirbelkern', quiet: true }); return 0.5; } },
  // Schieferkäfer – Schieferfalte: Treffer von der Seite gleiten an den Platten ab (−15 %)
  t45: {
    inMul(state, e, by) {
      if (!by || by === e) return 1;
      let da = Math.atan2(by.z - e.z, by.x - e.x) - e.facing; da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
      return da > Math.PI / 4 && da < Math.PI * 3 / 4 ? 0.85 : 1;
    },
  },
  // Schattenmaske – Maskentausch: fällt sie unter 30 % Leben, bleibt ein Schattenabbild zurück und sie wird kurz schwer erfassbar (alle 20 s)
  t53: {
    onHurt(state, e) {
      if (e.hp <= 0 || e.hp > e.maxHp * 0.3 || state.time < (e.tl.mt || 0)) return;
      e.tl.mt = state.time + 20;
      spawnClone(state, e, { dur: 3, passive: true, hp: 0.1, look: 'shadow' });
      e.status.veil = Math.max(e.status.veil, 1.5);
      emit(state, 'talent', { id: e.id, name: 'Maskentausch' });
    },
  },
  // Akkuhamster – Backenakku: Treffer von Spezialattacken laden die Backen (höchstens 2-mal je Sekunde)
  t69: {
    outMul(state, e, t, opts) {
      if (opts.sp && !opts.dot && t && !t.structure && state.time >= (e.tl.ba || 0)) { e.tl.ba = state.time + 0.5; addCheek(state, e, kitOf(e).A.each?.asStack || { per: 0.04, max: 5, dur: 3 }); }
      return 1;
    },
  },
  // Stachelwyvern – Wyvernstoß: beim Landen nach einem Sprung stößt der Flügelschlag nahe Gegner weg
  t74: {
    onDashEnd(state, e) {
      emit(state, 'fx', { shape: 'circle', fx: 'gale', x: e.x, z: e.z, r: 1.8, element: e.def.element, id: e.id });
      for (const o of enemiesOf(state, e)) if (!o.immobile && !o.structure && len(o.x - e.x, o.z - e.z) <= 1.8 + o.stats.radius) knockback(o, { x: e.x, z: e.z }, 4);
    },
  },
  // Eisrobbe – Frostflosse: auf Eis, Schnee-Feldern und eigenen Eis-Zonen 20 % schneller
  t84: {
    speedMul(state, e) {
      const ice = e.onIce || (ARENA.ponds || []).some((p) => p.ice && ((e.x - p.x) / p.rx) ** 2 + ((e.z - p.z) / p.rz) ** 2 < 1)
        || state.zones.some((z) => z.team === e.team && z.element === 'I' && len(e.x - z.x, e.z - z.z) < z.r);
      return ice ? 1.2 : 1;
    },
  },
  // Stoßgürtler – Panzerboxen: Treffer von vorn fängt die geschlossene Deckung ab (−12 %)
  t97: {
    inMul(state, e, by, opts) {
      if (!by || by === e || opts.dot) return 1;
      let da = Math.atan2(by.z - e.z, by.x - e.x) - e.facing; da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
      return da < Math.PI / 3 ? 0.88 : 1;
    },
  },
};
