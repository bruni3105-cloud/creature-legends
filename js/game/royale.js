// Battle Royale (23.11.2026, Entscheidungen des Nutzers): Solo / Duo / Trio wählbar, zufällige Kreaturen (1× neu würfeln),
// Matches ca. 8–10 Minuten, große „Kreatur-Insel“ mit sechs Gebieten.
// Regeln: kein Wiederbeleben · Sturmring zieht sich in 5 Stufen zusammen · Truhen mit Ausrüstung · Heilbeeren · wilde Monster
// · Wer besiegt wird, lässt eine Beute-Truhe fallen · Das letzte Team gewinnt, alle anderen bekommen eine Platzierung.
import { ARENA, CONFIG } from '../data/config.js';
import { KADER_IDS, CREATURES } from '../data/creatures.js';
import { ITEMS, SLOTS } from '../data/items.js';
import { emit, spawnEntity, recalcStats } from './state.js';
import { setupJungle, jungleTick, setMiniBossHook } from './jungle.js';
import { setupLava } from './lava.js';
import { setupDesert } from './desert.js';
import { addXp } from './progression.js';
import { kill } from './combat.js';

export const ROYALE = {
  teams: { 1: 20, 2: 10, 3: 7 },   // Solo 20 · Duo 10×2 · Trio 7×3 (Wunsch des Nutzers 23.11. abends: 20 Spieler)
  chestR: 1.3,                     // so nah heran, dann geht die Truhe auf
  chestHeal: 0.1,                  // Truhe heilt zusätzlich 10 %
  killHeal: 0.1,                   // Sieg über eine Kreatur heilt 10 %
  xpMul: 1.0,                      // schnelles Leveln (Match nur 8–10 Minuten)
  peace: 60,
  jumpR: 1.2,                      // Sprungplattform: so nah heran, dann fliegt man los
  jumpDur: 1.15,                   // Flugzeit (s)                       // Sammelphase: die ersten 60 s keine Kämpfe zwischen Kreaturen
  // Sturmring: warten bis „hold“, dann bis „end“ auf Radius r schrumpfen; Schaden außerhalb in % der Leben pro Sekunde
  phases: [
    // f = Größe des neuen Kreises im Verhältnis zum Insel-Radius
    { hold: 90, end: 140, f: 0.73, dps: 0.02 },
    { hold: 220, end: 270, f: 0.5, dps: 0.03 },
    { hold: 340, end: 390, f: 0.31, dps: 0.05 },
    { hold: 450, end: 495, f: 0.155, dps: 0.07 },
    { hold: 545, end: 600, f: 0.01, dps: 0.1 },
  ],
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const royaleTeamName = (t, myTeam) => (t === myTeam ? 'Dein Team' : 'Team ' + t.replace(/^t/, ''));

// picks: { me (Kreatur), size (1/2/3) }
export function setupRoyale(state, picks, difficulty, createAIFn) {
  const size = [1, 2, 3].includes(picks.brSize) ? picks.brSize : 1;
  const nTeams = ROYALE.teams[size];
  state.royale = { size, nTeams, out: [], kills: {}, peace: ROYALE.peace };
  state.xpMul = ROYALE.xpMul;
  setupJungle(state); setupLava(state); setupDesert(state);
  // Mini-Bosse an den Gefahren-Zonen (kommen nicht wieder)
  (ARENA.minibosses || []).forEach((b, i) => state.jungle.camps.push({ id: 'b' + i, x: b.x, z: b.z, type: b.type, mini: true, entityId: null, nextT: 20 }));
  setMiniBossHook(onMiniBossDeath);
  state.jumpPads = (ARENA.jumpPads || []).map((j) => ({ ...j }));
  state.packs = (ARENA.healPacks || []).map((p, i) => ({ id: i, x: p.x, z: p.z, nextT: 10 }));
  state.chests = (ARENA.chests || []).map((c) => ({ ...c, open: false }));
  // Teams rund um die Insel verteilen (Startpunkte am Rand, Blick zur Mitte)
  const teams = ['blue', ...Array.from({ length: nTeams - 1 }, (_, i) => 't' + (i + 2))];
  state.royale.teams = teams;
  const off = Math.random() * Math.PI * 2;
  teams.forEach((t, i) => {
    const a = off + (i / nTeams) * Math.PI * 2, r = (ARENA.radius || 52) - 8;
    const p = freeSpot(Math.cos(a) * r, Math.sin(a) * r);
    ARENA.spawns[t] = { x: p.x, z: p.z, facing: Math.atan2(-p.z, -p.x) };
  });
  // Kreaturen: zufällig, jede höchstens einmal (bei 12 Plätzen reichen die 20 Kreaturen)
  const pool = KADER_IDS.filter((id) => id !== picks.me).sort(() => Math.random() - 0.5);
  const ais = [], all = [];
  let me = null;
  teams.forEach((t) => {
    for (let k = 0; k < size; k++) {
      const isMe = t === 'blue' && k === 0;
      const id = isMe ? picks.me : pool.pop() ?? KADER_IDS[Math.floor(Math.random() * KADER_IDS.length)];
      const e = spawnEntity(state, id, t, isMe ? 'player' : 'ai');
      const sp = ARENA.spawns[t], side = (k - (size - 1) / 2) * 1.6;
      e.x = e.px = sp.x - Math.sin(sp.facing) * side; e.z = e.pz = sp.z + Math.cos(sp.facing) * side;
      e.facing = sp.facing;
      all.push(e);
      if (isMe) me = e;
      else { const ai = createAIFn(e.id, difficulty); ai.noRecall = true; ai.royale = true; ai.lead = k > 0; ais.push(ai); }
    }
  });
  state.teamSize = size;
  // Sturmring: anfangs die ganze Insel
  const R0 = (ARENA.radius || 52) + 2;
  state.zone = { x: 0, z: 0, r: R0, from: { x: 0, z: 0, r: R0 }, to: { x: 0, z: 0, r: R0 }, phase: -1, dps: 0, hurtT: 0 };
  nextPhase(state);
  return { me, ais, all };
}

// freier Platz in der Nähe (nicht in Häusern, Fluss, Lava, Felsen)
function freeSpot(x, z) {
  const ok = (px, pz) => !(ARENA.minibosses || []).some((b) => Math.hypot(b.x - px, b.z - pz) < 13) && !(ARENA.obstacles || []).some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + 2.4) && !(ARENA.ponds || []).some((q) => (q.lava || q.harbor) && Math.hypot(q.x - px, q.z - pz) < Math.max(q.rx, q.rz) + 2) && Math.hypot(px, pz) < (ARENA.radius || 52) - 3;
  for (let k = 0; k < 200; k++) {
    const a = k * 2.39996, d = Math.sqrt(k) * 1.2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (ok(px, pz)) return { x: +px.toFixed(2), z: +pz.toFixed(2) };
  }
  return { x, z };
}

// nächsten Kreis zufällig innerhalb des jetzigen festlegen
function nextPhase(state) {
  const Z = state.zone, P = ROYALE.phases[Z.phase + 1];
  if (!P) return;
  Z.phase++;
  const R = ARENA.radius || 52, pr = Math.max(0.5, P.f * R);
  const room = Math.max(0, Math.min(Z.r, R) - pr - 1);
  const cr = ARENA.crater;
  let cx = Z.x, cz = Z.z;
  for (let k = 0; k < 40; k++) { // Mittelpunkt nicht im Krater und nicht im Meer
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * room * 0.85;
    cx = Z.x + Math.cos(a) * d; cz = Z.z + Math.sin(a) * d;
    const inCrater = cr && Math.hypot(cx - cr.x, cz - cr.z) < cr.r + 2.5 + Math.max(0, 6 - pr);
    if (!inCrater && Math.hypot(cx, cz) + Math.min(pr, 4) < R - 3) break;
  }
  if (pr < 8) { const p = freeSpot(cx, cz); cx = p.x; cz = p.z; } // Endkreis: auf begehbarem Boden
  Z.from = { x: Z.x, z: Z.z, r: Z.r };
  Z.to = { x: +cx.toFixed(2), z: +cz.toFixed(2), r: pr };
  const tm = ARENA.zoneTime || 1; // große Insel: alle Sturm-Zeiten länger
  Z.hold = P.hold * tm; Z.end = P.end * tm; Z.nextDps = P.dps;
  emit(state, 'zoneNext', { phase: Z.phase, x: Z.to.x, z: Z.to.z, r: Z.to.r, at: Z.hold });
}

export const inZone = (state, x, z, pad = 0) => !state.zone || Math.hypot(x - state.zone.x, z - state.zone.z) < state.zone.r - pad;

// Truhen-Beute: am Anfang eher kleine Teile, später große, ganz spät auch Meister-Teile
function lootFor(state, e, rich = false) {
  const own = e.items || [];
  const t = state.time;
  const small = Object.keys(ITEMS).filter((k) => ITEMS[k].tier === 1);
  const big = Object.keys(ITEMS).filter((k) => ITEMS[k].tier === 2);
  const master = own.filter((k) => ITEMS[k + 'M']).map((k) => k + 'M'); // eigenes großes Teil verstärken
  const r = Math.random();
  if ((t > 300 || rich) && master.length && r < (rich ? 0.5 : 0.3)) return { id: master[Math.floor(Math.random() * master.length)], upgrade: true };
  const pBig = rich ? 1 : t < 120 ? 0.35 : t < 240 ? 0.6 : 0.85;
  const list = r < pBig ? big.filter((k) => !own.includes(k) && !(ITEMS[k].boots && own.some((o) => ITEMS[o].boots))) : small;
  return { id: list[Math.floor(Math.random() * list.length)] };
}

function giveItem(state, e, loot) {
  const it = ITEMS[loot.id];
  if (!it) return false;
  e.items ||= [];
  if (loot.upgrade) { const i = e.items.indexOf(it.from[0]); if (i >= 0) e.items[i] = loot.id; else return false; }
  else if (e.items.length < SLOTS) e.items.push(loot.id);
  else { // alle Plätze voll: billigstes Teil ersetzen, wenn das neue mehr wert ist
    let w = 0; e.items.forEach((k, i) => { if (ITEMS[k].cost < ITEMS[e.items[w]].cost) w = i; });
    if (ITEMS[e.items[w]].cost >= it.cost) return false;
    e.items[w] = loot.id;
  }
  const hpF = e.hp / e.maxHp;
  recalcStats(e);
  e.hp = Math.min(e.maxHp, e.maxHp * hpF);
  return true;
}

export function royaleTick(state, dt) {
  const R = state.royale;
  if (!R || state.over) return;
  if (state.jungle) jungleTick(state, dt);
  // Truhen
  for (const c of state.chests) {
    if (c.open) continue;
    const e = state.entities.find((o) => o.kind === 'creature' && !o.dead && dist(o, c) < ROYALE.chestR + (o.stats?.radius || 0.5));
    if (!e) continue;
    c.open = true;
    const loot = c.loot ? { id: c.loot } : lootFor(state, e, !!c.rich);
    const ok = giveItem(state, e, loot);
    if (!ok) addXp(state, e, 120); // nichts Besseres dabei → Erfahrung
    e.hp = Math.min(e.maxHp, e.hp + e.maxHp * ROYALE.chestHeal);
    emit(state, 'chest', { id: e.id, chest: c.id, item: ok ? loot.id : null, x: c.x, z: c.z, upgrade: !!loot.upgrade });
  }
  // Aufholen: wer unter dem Durchschnitts-Level liegt, bekommt mehr Erfahrung, wer weit vorne ist, weniger (gegen Schneeball)
  if (state.tick % 15 === 0) {
    const cs = state.entities.filter((o) => o.kind === 'creature' && !o.dead);
    const avg = cs.reduce((a, o) => a + o.level, 0) / Math.max(1, cs.length);
    for (const o of cs) o.bonusMul = Math.max(0.45, Math.min(1.6, 1 + (avg - o.level) * 0.18));
  }
  // Sprungplattformen (du – und die KI, wenn sie sie als Abkürzung nimmt, 08.12.)
  for (const j of state.jumpPads || []) {
    for (const e of state.entities) {
      if (e.kind !== 'creature' || e.dead || (e.controller !== 'player' && e.wantPad !== j.id) || e.jump || e.dash || state.time < (e.padCdT || 0)) continue; // KI nur, wenn sie die Plattform als Abkürzung gewählt hat
      if (dist(e, j) > ROYALE.jumpR) continue;
      e.jump = { fx: e.x, fz: e.z, tx: j.tx, tz: j.tz, t: 0, dur: ROYALE.jumpDur, h: 4.5 };
      e.padCdT = state.time + ROYALE.jumpDur + 1.5; e.move = { mode: null, x: 0, z: 0, target: null }; e.wantPad = undefined;
      emit(state, 'jumpPad', { id: e.id, x: j.x, z: j.z, tx: j.tx, tz: j.tz });
    }
  }
  // Sturmring
  const Z = state.zone;
  if (state.time >= Z.hold && state.time < Z.end) {
    if (!Z.shrinking) { Z.shrinking = true; Z.dps = Z.nextDps; emit(state, 'zoneShrink', { phase: Z.phase }); }
    const k = (state.time - Z.hold) / (Z.end - Z.hold);
    Z.x = Z.from.x + (Z.to.x - Z.from.x) * k; Z.z = Z.from.z + (Z.to.z - Z.from.z) * k; Z.r = Z.from.r + (Z.to.r - Z.from.r) * k;
  } else if (state.time >= Z.end && Z.shrinking) {
    Z.shrinking = false; Z.x = Z.to.x; Z.z = Z.to.z; Z.r = Z.to.r;
    nextPhase(state);
  }
  if (!R.peaceDone && state.time >= R.peace) { R.peaceDone = true; emit(state, 'peaceEnd', {}); }
  Z.hurtT -= dt;
  if (Z.hurtT <= 0) {
    Z.hurtT = 0.5;
    const dps = Math.max(Z.dps, 0.01);
    for (const e of state.entities) {
      if (e.kind !== 'creature' || e.dead || inZone(state, e.x, e.z)) continue;
      e.zoneHurtT = state.time;
      const d = Math.max(1, Math.round(e.maxHp * dps * 0.5));
      e.hp -= d; e.lastHitT = state.time;
      emit(state, 'hit', { id: e.id, by: null, amount: d, eff: 1, dot: true, zone: true });
      if (e.hp <= 0) kill(state, e, null); // vom Sturm besiegt
    }
  }
}

// Kreatur besiegt (aus combat.kill): kein Wiederbeleben, Beute-Truhe, Team ausgeschieden?
export function onRoyaleDeath(state, e, attacker) {
  const R = state.royale;
  e.respawnT = 1e9;
  if (attacker && attacker.kind === 'creature' && !attacker.dead && attacker.team !== e.team) {
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + attacker.maxHp * ROYALE.killHeal);
    R.kills[attacker.team] = (R.kills[attacker.team] || 0) + 1;
  }
  // Beute: das wertvollste Teil liegt in einer Truhe am Boden
  const best = (e.items || []).slice().sort((a, b) => ITEMS[b].cost - ITEMS[a].cost)[0];
  if (best) { const c = { id: 'd' + e.id, x: e.x, z: e.z, open: false, loot: best, drop: true }; state.chests.push(c); emit(state, 'chestDrop', { chest: c.id, x: c.x, z: c.z }); }
  const alive = (t) => state.entities.some((o) => o.kind === 'creature' && !o.dead && o.team === t);
  if (!alive(e.team) && !R.out.includes(e.team)) {
    const place = R.teams.length - R.out.length;
    R.out.push(e.team);
    emit(state, 'teamOut', { team: e.team, place, by: attacker?.team || null });
    if (e.team === 'blue' && !state.simAll) { state.over = { winner: null, place }; return; }
    const left = R.teams.filter((t) => !R.out.includes(t));
    if (left.length <= 1) state.over = { winner: left[0] || null, place: left[0] === 'blue' ? 1 : place };
  }
}

// Mini-Boss besiegt: große Beute-Truhe (großes Teil oder Meister-Upgrade für den Sieger)
function onMiniBossDeath(state, e, attacker) {
  const c = { id: 'm' + e.id, x: e.x, z: e.z, open: false, rich: true, drop: true, boss: true };
  state.chests.push(c);
  emit(state, 'chestDrop', { chest: c.id, x: c.x, z: c.z, boss: true });
  emit(state, 'miniBoss', { name: e.def.name, team: attacker?.team || null, x: e.x, z: e.z });
}

export const teamsLeft = (state) => (state.royale ? state.royale.teams.length - state.royale.out.length : 0);
export const creaturesLeft = (state) => state.entities.filter((o) => o.kind === 'creature' && !o.dead).length;
