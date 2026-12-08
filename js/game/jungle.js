// Dschungel der 3v3-Karte: wilde Kreaturen in Lagern und zwei Bosse.
// Boss A (ab 8:00): Wer ihn besiegt, bekommt ihn als Begleiter – er läuft über die Mid-Lane zum gegnerischen Nexus (ohne Zeitlimit).
// Boss B (ab 15:00): Wer ihn besiegt, bekommt 2 Minuten lang mehr Schaden und stärkere Minions.
import { ARENA, CONFIG } from '../data/config.js';
import { ROSTER } from '../data/roster.js';
import { LOOKS } from '../data/creatures.js';
import { emit, newId, freshStatus } from './state.js';
import { hit } from './combat.js';
import { addXp } from './progression.js';
import { schedule } from './abilities.js';
import { isProtected, followPath } from './lane.js';
import { canSee } from './vision.js';
import { onMonumentDeath, archipelTick } from './archipel.js';

// Werte auf 100er-Basis (im Spiel × 5). xp = Erfahrung für den Sieger
export const MONSTERS = {
  kroete: { roster: 43, body: 12, scale: 1.25, hp: 170, dmg: 9, cd: 1.3, range: 2.2, speed: 3.2, xp: 60, colors: { body: '#9a8a6a', belly: '#d8c9a0', dark: '#5a4a32', accent: '#c9a46a', extra: '#e8d8b0', eye: '#1a1408', iris: '#d89a20' } },
  luchs: { roster: 81, body: 1, scale: 1.1, hp: 125, dmg: 11, cd: 1.0, range: 2.0, speed: 4.2, xp: 55, colors: { body: '#cfe6f2', belly: '#ffffff', dark: '#6a8aa8', accent: '#8fdcff', eye: '#16202c', iris: '#3a9aff', tails: [1, 1] } },
  motte: { roster: 23, body: 31, scale: 1.05, hp: 105, dmg: 8, cd: 1.4, range: 5.5, ranged: true, speed: 3.4, xp: 50, colors: { body: '#d68ad8', belly: '#fbe6ff', dark: '#6a2a7a', accent: '#8de05a', extra: '#ffd0f0', eye: '#1a1020', iris: '#6a2ab8' } },
  // Glutkrater (Skizze des Nutzers): zwei Buff-Lager je Team – wer sie besiegt, bekommt 90 s einen Bonus
  blueBuff: { roster: 51, body: 24, scale: 1.45, hp: 230, dmg: 10, cd: 1.5, range: 2.4, speed: 2.8, xp: 80, name: 'Blauer Wächter', buff: 'blue', colors: { body: '#3a5a9a', belly: '#9ac0ff', dark: '#1a2a4a', accent: '#5ab8ff', extra: '#d8ecff', eye: '#0a1020', iris: '#5ad0ff' } },
  redBuff: { roster: 72, body: 71, scale: 1.35, hp: 210, dmg: 12, cd: 1.3, range: 2.3, speed: 3.0, xp: 80, name: 'Roter Glutwurm', buff: 'red', colors: { body: '#9a2a1a', belly: '#ffb07a', dark: '#3a0e08', accent: '#ff6a2a', extra: '#ffd07a', eye: '#1a0804', iris: '#ffb02a' } },
  // Sturmarchipel: Sturmwächter auf dem Sturm-Monument (bewegt sich nicht, schießt Blitze) – wer ihn besiegt, bekommt die Sturmmacht
  monument: { roster: 34, body: 51, scale: 2.1, hp: 700, dmg: 12, cd: 1.7, range: 6.5, ranged: true, speed: 0.01, xp: 140, name: 'Sturmwächter', colors: { body: '#3a8ab8', belly: '#bff0ff', dark: '#14304a', accent: '#5affff', extra: '#e8fbff', eye: '#0a1420', iris: '#9affff' } },
  // Battle Royale (Insel der Legenden): Mini-Bosse an den Gefahren-Zonen – bleiben in ihrem Revier, greifen an, wer zu nah kommt; Sieg = Beute-Truhe
  klippenboss: { roster: 36, body: 83, scale: 1.9, hp: 420, dmg: 11, cd: 1.3, range: 2.6, speed: 3.4, xp: 220, boss: true, mini: true, name: 'Klippenhirsch', colors: { body: '#7a8a96', belly: '#d8e4ec', dark: '#2a3440', accent: '#8fdcff', extra: '#eaf6ff', eye: '#0a1420', iris: '#5ad0ff' } },
  frostboss: { roster: 86, body: 24, scale: 1.9, hp: 460, dmg: 11, cd: 1.5, range: 2.6, speed: 2.8, xp: 220, boss: true, mini: true, name: 'Hagelriese', colors: { body: '#bfe0f2', belly: '#ffffff', dark: '#4a6a8a', accent: '#7fd8ff', extra: '#e8fbff', eye: '#0a1420', iris: '#3a9aff' } },
  kraterboss: { roster: 6, body: 71, scale: 1.9, hp: 440, dmg: 12, cd: 1.4, range: 2.6, speed: 3.0, xp: 220, boss: true, mini: true, name: 'Glutwyrm', colors: { body: '#6a1a10', belly: '#ff9a4a', dark: '#2a0804', accent: '#ff5a1a', extra: '#ffd07a', eye: '#1a0804', iris: '#ffb02a' } },
  fabrikboss: { roster: 62, body: 58, scale: 1.9, hp: 440, dmg: 11, cd: 1.4, range: 5.5, ranged: true, speed: 2.8, xp: 220, boss: true, mini: true, name: 'Rostkoloss', colors: { body: '#7a5a3a', belly: '#c8a06a', dark: '#2a1e14', accent: '#ffd23a', extra: '#ffe88a', eye: '#1a1408', iris: '#ffe03a' } },
  hafenboss: { roster: 14, body: 12, scale: 1.9, hp: 440, dmg: 11, cd: 1.3, range: 2.6, speed: 3.2, xp: 220, boss: true, mini: true, name: 'Hafenkrake', colors: { body: '#2a5a8a', belly: '#9ad0ff', dark: '#0a1a30', accent: '#5affe0', extra: '#d8f6ff', eye: '#0a1020', iris: '#5affff' } },
  wuestenboss: { roster: 42, body: 42, scale: 1.9, hp: 440, dmg: 12, cd: 1.4, range: 2.6, speed: 3.2, xp: 220, boss: true, mini: true, name: 'Sandschlinger', colors: { body: '#c8a060', belly: '#f2dca8', dark: '#5a3a1a', accent: '#e8a03a', extra: '#fff0c8', eye: '#1a1208', iris: '#ff9a2a' } },
  bossA: { roster: 50, body: 42, scale: 2.4, hp: 1000, dmg: 24, cd: 1.6, range: 3.2, speed: 3.0, xp: 200, boss: true, colors: { body: '#7a6a58', belly: '#b8a080', dark: '#3a2e22', accent: '#c9a46a', eye: '#1c1208', iris: '#ff9a3a' } },
  bossB: { roster: 80, body: 71, scale: 2.4, hp: 1150, dmg: 26, cd: 1.5, range: 3.4, speed: 3.0, xp: 220, boss: true, colors: { body: '#3a2a6a', belly: '#8a6ac8', dark: '#140c2a', accent: '#ff7ad6', extra: '#ffb36b', eye: '#ffd23a', iris: '#ff5a3a' } },
  companion: { roster: 50, body: 42, scale: 2.2, hp: 2000, dmg: 36, cd: 1.5, range: 3.2, speed: 3.2, xp: 150, boss: true, siege: 3, aggro: 6.5 },
};
export const JUNGLE = {
  firstCamps: 25,     // Sekunden bis die Lager besetzt sind
  campRespawn: 75,
  leash: 9,           // so weit folgt ein Monster, dann kehrt es zurück
  bossA: 480, bossARespawn: 300,  // 8:00, danach alle 5 Minuten nach dem Sieg
  bossB: 900, bossBRespawn: 360,  // 15:00
  buffTime: 120,
  growEvery: 300, growBy: 0.1,
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function wildDef(type) {
  const m = MONSTERS[type];
  const r = ROSTER.find((x) => x.id === m.roster);
  const look = { ...LOOKS[m.body], ...(m.colors || MONSTERS.bossA.colors) };
  return {
    id: m.roster, bodyId: LOOKS[m.body]?.bodyId ?? m.body, key: 'w' + type, name: m.name || (type === 'companion' ? r.name + ' (Begleiter)' : r.name), element: r.element,
    role: m.boss ? 'BOSS' : 'MONSTER', talent: { id: 'none' }, look, model: null, wild: true,
    kit: { A: { range: m.range, speed: 9, cd: m.cd } },
    stages: [{ scale: m.scale, power: 1, tough: 1, speed: 1, area: 1, ability: 1, finisher: 1, label: r.name, img: `img/evo/${m.roster}_1.webp` }],
  };
}

export function makeWild(state, type, x, z, team = 'neutral', extra = {}) {
  const m = MONSTERS[type];
  const grow = 1 + JUNGLE.growBy * Math.floor(state.time / JUNGLE.growEvery);
  const hp = m.hp * CONFIG.hpScale * grow;
  const def = wildDef(type);
  const e = {
    id: newId(state), kind: type === 'bossA' || type === 'bossB' ? type : type === 'companion' ? 'companion' : 'monster', type, team, controller: 'jungle', creatureId: null, jungle: true, boss: !!m.boss,
    def, kit: def.kit,
    x, z, px: x, pz: z, facing: Math.random() * 6.28, kx: 0, kz: 0,
    hp, maxHp: hp, level: 1, xp: 0, stage: 0, dead: false, respawnT: 0,
    cds: { A: 0, Q: 0, W: 0, E: 0, R: 0 }, status: freshStatus(), dotBy: {}, buffs: { speed: 0, speedMul: 1 },
    blockT: 0, parryT: 0, invulT: 0, castLockT: 0, noclipT: 0, dash: null, shieldHp: 0, shieldT: 0, guardT: 0, guardMul: 1, counterT: 0,
    move: { mode: null, x: 0, z: 0, target: null }, nextHitMul: 1, lastHitT: -99, moving: false, tl: {}, kills: 0, deaths: 0,
    stats: { power: grow, tough: 1, speed: m.speed, radius: 0.55 * m.scale },
    home: { x, z }, atkT: 0, windT: 0, aggroId: null, aggroT: -99, slamT: 4, siege: m.siege || 0,
    ...extra,
  };
  state.entities.push(e);
  emit(state, 'spawn', { id: e.id });
  return e;
}

export function setupJungle(state) {
  state.jungle = {
    camps: (ARENA.camps || []).map((c) => ({ ...c, entityId: null, nextT: JUNGLE.firstCamps })),
    bosses: ARENA.bosses ? { A: { entityId: null, nextT: JUNGLE.bossA }, B: { entityId: null, nextT: JUNGLE.bossB } } : { A: { entityId: null, nextT: -1 }, B: { entityId: null, nextT: -1 } }, // Brücken-Arena: keine Bosse
  };
  state.buffs = { blue: 0, red: 0 };
}

// Wiederbelebung eines Monsters an seinem Lager (gleiche Figur, neue Werte)
function revive(state, e) {
  const grow = 1 + JUNGLE.growBy * Math.floor(state.time / JUNGLE.growEvery);
  e.dead = false; e.maxHp = MONSTERS[e.type].hp * CONFIG.hpScale * grow; e.hp = e.maxHp; e.stats.power = grow;
  e.x = e.px = e.home.x; e.z = e.pz = e.home.z; e.aggroId = null; e.status = freshStatus();
  emit(state, 'respawn', { id: e.id });
}

export function jungleTick(state, dt) {
  const J = state.jungle;
  for (const c of J.camps) {
    const e = c.entityId ? state.entities.find((o) => o.id === c.entityId) : null;
    if ((!e || e.dead) && state.time >= c.nextT && c.nextT >= 0) {
      if (e) revive(state, e); else c.entityId = makeWild(state, c.type, c.x, c.z, 'neutral', { camp: c.id }).id;
      c.nextT = -1;
    }
  }
  for (const k of ['A', 'B']) {
    const b = J.bosses[k];
    const e = b.entityId ? state.entities.find((o) => o.id === b.entityId) : null;
    if ((!e || e.dead) && b.nextT >= 0 && state.time >= b.nextT) {
      const p = ARENA.bosses[k];
      if (e) revive(state, e); else b.entityId = makeWild(state, 'boss' + k, p.x, p.z, 'neutral', { bossKey: k }).id;
      b.nextT = -1;
      emit(state, 'bossSpawn', { which: k });
    }
  }
  if (state.shrines || state.monument) archipelTick(state, dt, makeWild, revive); // Sturmarchipel
  for (const e of state.entities) {
    if (!e.jungle || e.dead) continue;
    if (e.kind === 'companion') companionTick(state, e, dt);
    else monsterTick(state, e, dt);
  }
}

// Zeit bis zum nächsten Boss (für Anzeige und KI)
export function bossInfo(state, k) {
  const b = state.jungle?.bosses[k];
  if (!b) return null;
  const e = b.entityId ? state.entities.find((o) => o.id === b.entityId) : null;
  return { alive: !!(e && !e.dead), entity: e && !e.dead ? e : null, in: b.nextT >= 0 ? Math.max(0, b.nextT - state.time) : null };
}

// Angriff eines Monsters/Bosses (Nahkampf oder Geschoss), nach kurzem Ausholen
function attack(state, e, t) {
  const m = MONSTERS[e.type];
  e.atkT = m.cd; e.windT = 0.3;
  e.facing = Math.atan2(t.z - e.z, t.x - e.x);
  emit(state, 'cast', { id: e.id, slot: 'A', kind: m.ranged ? 'projectile' : 'melee', dx: Math.cos(e.facing), dz: Math.sin(e.facing) });
  schedule(state, 0.3, () => {
    if (e.dead || t.dead || dist(e, t) > m.range + t.stats.radius + e.stats.radius + 1) return;
    if (m.ranged) {
      const d = dist(e, t) || 1, dx = (t.x - e.x) / d, dz = (t.z - e.z) / d;
      state.projectiles.push({ id: newId(state), owner: e.id, team: e.team, element: e.def.element, x: e.x + dx * 0.6, z: e.z + dz * 0.6, dx, dz,
        speed: 11, range: m.range + 2, traveled: 0, radius: 0.3, damage: m.dmg, statusChance: 0.15, fx: 'soul', minor: true });
    } else {
      emit(state, 'fx', { shape: 'melee', fx: e.boss ? 'punch' : 'kick', element: e.def.element, id: e.id, x: t.x, z: t.z, dx: Math.cos(e.facing), dz: Math.sin(e.facing), hit: true, strong: e.boss });
      hit(state, e, t, m.dmg, { statusChance: 0.15, from: { x: e.x, z: e.z } });
    }
  });
}

// Boss-Stampfer: Vorwarnung, dann Schaden im Kreis
function slam(state, e) {
  const r = 4.2;
  emit(state, 'fx', { shape: 'warn', x: e.x, z: e.z, r, dur: 0.9, element: e.def.element, id: e.id });
  (state.warnings ||= []).push({ team: e.team, x: e.x, z: e.z, r, until: state.time + 0.9 });
  const cx = e.x, cz = e.z;
  schedule(state, 0.9, () => {
    if (e.dead) return;
    emit(state, 'fx', { shape: 'circle', fx: 'quake', x: cx, z: cz, r, element: e.def.element, id: e.id });
    for (const o of state.entities) {
      if (o.dead || o.team === e.team || o.structure || dist(o, { x: cx, z: cz }) > r + o.stats.radius) continue;
      hit(state, e, o, MONSTERS[e.type].dmg * 1.4, { kb: 5, from: { x: cx, z: cz }, statusChance: 0 });
    }
  });
}

function monsterTick(state, e, dt) {
  const m = MONSTERS[e.type];
  e.atkT -= dt;
  let t = e.aggroId ? state.entities.find((o) => o.id === e.aggroId) : null;
  // Ziel verloren, zu weit weg vom Lager oder lange nicht mehr angegriffen → zurück nach Hause
  if (t && (t.dead || dist(e.home, t) > JUNGLE.leash + 3 || dist(e.home, e) > JUNGLE.leash || state.time - e.aggroT > 6)) { e.aggroId = null; t = null; }
  if (!t && state.royale && e.status.stun <= 0) {
    // Battle Royale: Revier – wer zu nah kommt, wird angegriffen (Mini-Bosse schon von weiter weg)
    const R = m.mini ? 4.5 : 3.0;
    for (const o of state.entities) {
      if (o.kind !== 'creature' || o.dead || dist(o, e) > R || dist(o, e.home) > 7) continue;
      e.aggroId = o.id; e.aggroT = state.time; t = o; break;
    }
  }
  if (!t) {
    const d = dist(e, e.home);
    if (state.royale && d < (m.mini ? 3 : 5) && e.hp >= e.maxHp * 0.98) { // umherstreifen im Revier
      if (!e.roam || dist(e, e.roam) < 0.5 || state.time > e.roamT) {
        const a = Math.random() * Math.PI * 2, rr = Math.random() * (m.mini ? 2.5 : 4.5);
        e.roam = { x: e.home.x + Math.cos(a) * rr, z: e.home.z + Math.sin(a) * rr }; e.roamT = state.time + 3 + Math.random() * 4;
      }
      e.move = dist(e, e.roam) > 0.5 && state.time > e.roamT - 2.2 ? { mode: 'to', x: e.roam.x, z: e.roam.z, target: null } : { mode: null, x: 0, z: 0, target: null };
      return;
    }
    if (d > 0.6) e.move = { mode: 'to', x: e.home.x, z: e.home.z, target: null };
    else e.move.mode = null;
    if (e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * (e.boss ? 0.04 : 0.35) * dt); // erholt sich, wenn in Ruhe (Bosse langsam)
    return;
  }
  if (e.status.stun > 0 || e.status.freeze > 0) return;
  if (e.boss) { e.slamT -= dt; if (e.slamT <= 0 && dist(e, t) < 4.5) { e.slamT = 6; slam(state, e); return; } }
  const reach = m.range + t.stats.radius + e.stats.radius * 0.5;
  if (dist(e, t) <= reach) { e.move.mode = null; if (e.atkT <= 0) attack(state, e, t); }
  else e.move = { mode: 'to', x: t.x, z: t.z, target: null };
}

// Boss-Begleiter: läuft die Mid-Lane zum gegnerischen Nexus und greift alles Gegnerische an
function companionTick(state, e, dt) {
  const m = MONSTERS.companion;
  e.atkT -= dt;
  if (e.status.stun > 0 || e.status.freeze > 0) return;
  let best = null, bs = Infinity;
  for (const o of state.entities) {
    if (o.dead || o.team === e.team || o.team === 'neutral' || !canSee(e, o)) continue;
    if (o.structure && isProtected(state, o)) continue;
    const d = dist(e, o);
    if (d > m.aggro + o.stats.radius) continue;
    const score = d - (o.structure ? 3 : 0); // Bauwerke bevorzugt
    if (score < bs) { bs = score; best = o; }
  }
  if (best) {
    const reach = m.range + best.stats.radius + e.stats.radius * 0.5;
    if (dist(e, best) <= reach) { e.move.mode = null; if (e.atkT <= 0) attack(state, e, best); }
    else e.move = { mode: 'to', x: best.x, z: best.z, target: null };
    e.slamT -= dt;
    if (e.slamT <= 0 && !best.structure && dist(e, best) < 4) { e.slamT = 7; slam(state, e); }
    return;
  }
  followPath(e);
}

// Sieg über ein Monster oder einen Boss
// Battle Royale hängt sich hier ein (Beute-Truhe des Mini-Bosses) – wird von royale.js gesetzt
let onMiniBossDeath = null;
export const setMiniBossHook = (fn) => { onMiniBossDeath = fn; };
export function onJungleDeath(state, e, attacker) {
  const team = attacker && attacker.team !== 'neutral' ? attacker.team : null;
  const xp = MONSTERS[e.type].xp;
  if (attacker && attacker.kind === 'creature') addXp(state, attacker, xp);
  if (team) for (const c of state.entities) if (c.kind === 'creature' && !c.dead && c.team === team && c !== attacker && dist(c, e) < 12) addXp(state, c, xp * (e.boss ? 1 : 0.5));
  const J = state.jungle;
  if (e.type === 'monument') { onMonumentDeath(state, e, team); return; } // Sturmarchipel
  if (e.kind === 'monster') {
    const c = J.camps.find((q) => q.entityId === e.id); if (c) c.nextT = c.mini ? -1 : state.time + JUNGLE.campRespawn; // Mini-Bosse kommen nicht wieder
    if (state.royale && MONSTERS[e.type].mini) onMiniBossDeath?.(state, e, attacker);
    // Buff-Lager: Blau = Fähigkeiten laden 25 % schneller, Rot = Grundangriffe lassen brennen und verlangsamen (je 90 s)
    const bf = MONSTERS[e.type].buff;
    if (bf && attacker && attacker.kind === 'creature') {
      attacker[bf === 'blue' ? 'buffBlueT' : 'buffRedT'] = state.time + 90;
      emit(state, 'campBuff', { id: attacker.id, buff: bf, x: attacker.x, z: attacker.z });
    }
    return;
  }
  if (e.kind === 'companion') { emit(state, 'bossSlain', { which: 'C', team: e.team, by: team }); return; }
  const k = e.bossKey;
  J.bosses[k].nextT = state.time + (k === 'A' ? JUNGLE.bossARespawn : JUNGLE.bossBRespawn);
  emit(state, 'bossSlain', { which: k, team, x: e.x, z: e.z });
  if (!team) return;
  if (k === 'A') {
    // Boss wird zum Begleiter des Siegerteams: erscheint am eigenen Nexus und läuft die Mid-Lane hinunter (Wunsch 23.11.)
    // Glutkrater: die Mid-Hälfte (Nord/Süd), die näher am besiegten Boss liegt
    const near = (path) => Math.min(...path.map((p) => Math.hypot(p[0] - e.x, p[1] - e.z)));
    const lane = ['mid', 'mid2'].filter((l) => ARENA.lanes[l]).sort((a, b) => near(ARENA.lanes[a]) - near(ARENA.lanes[b]))[0];
    const path = team === 'blue' ? ARENA.lanes[lane] : [...ARENA.lanes[lane]].reverse();
    const nx = state.entities.find((o) => o.kind === 'nexus' && o.team === team);
    const sx = nx ? nx.x + (path[1][0] - nx.x) * 0.25 : path[0][0], sz = nx ? nx.z + (path[1][1] - nx.z) * 0.25 : path[0][1];
    schedule(state, 1.2, () => { const c = makeWild(state, 'companion', sx, sz, team, { path, wp: 1 }); emit(state, 'companionOut', { id: c.id, team, x: sx, z: sz }); });
  } else {
    state.buffs[team] = state.time + JUNGLE.buffTime;
    for (const c of state.entities) if (c.kind === 'creature' && c.team === team) emit(state, 'fx', { shape: 'buff', x: c.x, z: c.z, id: c.id });
  }
}

// Schaden der Bosse an Bauwerken (Begleiter: ×3) – wird von combat.hit gefragt
export const siegeMul = (attacker, target) => (attacker.siege && target.structure ? attacker.siege : 1);
// Aggro: Wer ein Monster angreift, wird verfolgt
export function onJungleHurt(state, target, attacker) {
  if (!attacker || attacker.team === target.team) return;
  if (!target.aggroId || state.time - target.aggroT > 2) target.aggroId = attacker.id;
  target.aggroT = state.time;
}
