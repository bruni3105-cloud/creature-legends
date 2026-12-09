// Schadensberechnung und Statuseffekte – nach den Regeln der Insel-Arena
// (Element, Kraft, Härte, Block/Parade, Raubtier-Bonus, Rollen-Eigenschaften, Talente).
import { CONFIG, ARENA } from '../data/config.js';
import { effectiveness, STATUS, ELEMENT_STATUS, BASE_STATUS_CHANCE } from '../data/elements.js';
import { emit, roleOf, resetStatus, kitOf } from './state.js';
import { addXp } from './progression.js';
import { TALENTS, schedule, counterSuccess, shieldEnded, linkShare, w2DamageMul, penOf, storePrevented, depotTake, w2AfterHit, execCheck, shieldBurn, w3DamageMul, w3BeforeHit, w3AfterHit, w3Bond, w3Lethal, w3OnKill, cloneGone } from './abilities.js';
import { entityById } from './state.js';
import { isProtected, onUnitDeath, towerRange } from './lane.js';
import { siegeMul, onJungleHurt } from './jungle.js';
import { goldOnKill } from './shop.js';
import { onRoyaleDeath } from './royale.js';

const talentOf = (e) => TALENTS[e.def.talent?.id];

// opts: { projectile, sp (Fähigkeit), status:[art, dauer], statusChance, kb, pull, from:{x,z}, noBlock }
export function hit(state, attacker, target, baseDamage, opts = {}) {
  if (!target || target.dead || target === attacker) return 0;
  if (target.structure && isProtected(state, target)) { emit(state, 'avoid', { id: target.id, by: attacker.id, shielded: true }); return 0; }
  // Wie in LoL: Fähigkeiten treffen keine Türme und keinen Nexus – nur Grundangriffe (A)
  if (target.structure && attacker.kind === 'creature' && (opts.sp || opts.dot)) return 0;
  // Türme nur aus ihrer eigenen Reichweite angreifbar (sonst könnte man sie gefahrlos von außen beschießen)
  if (target.kind === 'tower' && (attacker.kind === 'creature' || attacker.kind === 'clone') && Math.hypot(attacker.x - target.x, attacker.z - target.z) > towerRange() + 0.3 && !TALENTS[attacker.def.talent?.id]?.siegeRange) { // 09.12.: gleiche Messung wie der Turm selbst (Mitte zu Mitte) – sonst konnte man knapp außerhalb schießen, ohne beschossen zu werden
    emit(state, 'avoid', { id: target.id, by: attacker.id, shielded: true }); return 0;
  }
  // Battle Royale: in der Sammelphase (erste 60 s) können sich Kreaturen nicht gegenseitig verletzen
  if (state.royale && state.time < (state.royale.peace ?? 0) && target.kind === 'creature' && (attacker.kind === 'creature' || attacker.kind === 'clone')) { emit(state, 'avoid', { id: target.id, by: attacker.id, shielded: true }); return 0; }
  // Wer eine gegnerische Kreatur angreift, zieht den Zorn von Türmen und Minions auf sich
  if (attacker.kind === 'creature' && target.kind === 'creature') attacker.hurtChampT = state.time;

  // Ausweichen / unverwundbar → verfehlt
  if (target.invulT > 0) {
    const dodged = state.time <= (target.dodgeUntil || 0);
    emit(state, 'avoid', { id: target.id, by: attacker.id, dodged });
    if (dodged) talentOf(target)?.onAvoid?.(state, target, attacker);
    return 0;
  }
  // Schieferbollwerk: alle direkten Treffer werden abgeblockt (Brennen/Gift/Zonen wirken weiter)
  if (target.w3parade > state.time && !opts.dot) { emit(state, 'avoid', { id: target.id, by: attacker.id, shielded: true }); return 0; }
  if (attacker.kind === 'creature') opts = w3BeforeHit(state, attacker, target, opts); // Glutanlauf/Panzerjagd: Rückstoß

  const eff = effectiveness(attacker.def.element, target.def.element);
  let d = baseDamage * attacker.stats.power * eff * CONFIG.hpScale;
  // Brücken-Arena: Bauwerke werden mit der Zeit schwächer (ab 7 Min: +100 % je 2,5 Min), damit Matches nach 10–15 Min enden
  if (state.bridge && target.structure && state.time > 420) d *= 1 + (state.time - 420) / 150;
  else if (state.rift && target.structure && state.time > CONFIG.lateStart) d *= 1 + (state.time - CONFIG.lateStart) / 120; // ab Minute 20 werden Gebäude brüchig → kein endloses Patt

  // Kreatur gegen Kreatur (Klassisch/Brücke): weniger Schaden, damit Duelle nicht nach 1–2 Treffern vorbei sind (Wunsch 23.11.)
  if ((state.rift || state.royale) && target.kind === 'creature' && (attacker.kind === 'creature' || attacker.kind === 'companion' || attacker.kind === 'clone')) d *= (CONFIG.pvpMul ?? 1) * (state.royale ? 0.38 : 1); // Battle Royale: Kämpfe länger, Flucht möglich (Match soll 8–10 Min dauern)
  const role = roleOf(attacker);
  if (role.execute && target.hp / target.maxHp < role.execute.below) d *= 1 + role.execute.bonus;
  if (attacker.status.weak > 0) d *= STATUS.weak.outgoing;
  if (target.status.vul > 0) d *= STATUS.vul.incoming;
  if (target.status.shred > 0) d *= 1.1; // Seelenklinge: Rüstung geschwächt
  if (opts.projectile && target.kind === 'creature') { // Schneestille: Geschosse gedämpft
    for (const z of state.zones) if (z.projShield && z.team === target.team && Math.hypot(target.x - z.x, target.z - z.z) < z.r + target.stats.radius) { d *= 1 - z.projShield; break; }
  }
  if (target.status.haunt > 0 && target.hauntBy === attacker.id) d *= 1.25; // Seelenkette: mehr Schaden vom Nebelgeist
  if (attacker.kind === 'creature' && (state.buffs?.[attacker.team] || 0) > state.time) d *= 1.2; // Boss-B-Bonus
  if (attacker.stormT > state.time && target.kind !== undefined) d *= 1.1; // Sturmarchipel: Sturmmacht (+10 % Schaden)
  if (target.shrineArmT > state.time) d *= 0.85; // Sturmarchipel: Sturmhaut (−15 % Schaden)
  if (state.monsoon?.on && attacker.def?.element === 'F' && !target.structure) d *= 0.85; // Dschungeltempel: im Monsun-Regen brennt Feuer schlechter
  if (attacker.kind === 'creature' && ARENA.home) d *= ARENA.home[attacker.def.element]?.pow ?? 1; // Heimvorteil der Karte (Glutkrater: Feuer +4 %, Pflanze/Eis −3 %)
  d *= siegeMul(attacker, target); // Boss-Begleiter: dreifacher Schaden an Türmen

  if (attacker.nextHitMul > 1 && !opts.dot) { d *= attacker.nextHitMul; attacker.nextHitMul = 1; }
  d *= w2DamageMul(state, attacker, target, opts); // Welle 2: Glutsegen, Schwächungen, Kranichschwur
  d *= w3DamageMul(state, attacker, target, opts); // Welle 3: Wyvernrausch
  const pen2 = penOf(attacker, opts);              // Welle 2: Obsidiansplitter/-horn
  // Ausrüstung: Effekte der Grundangriffe
  const ifx = attacker.stats?.fx;
  let burnNow = false;
  if (ifx && attacker.kind === 'creature' && !opts.sp && !opts.dot) {
    attacker.ifxHits = (attacker.ifxHits || 0) + 1;
    const third = attacker.ifxHits % 3 === 0;
    if (third && ifx.third) d *= 1 + ifx.third;      // Sturmbogen
    if (third && ifx.burn3) burnNow = true;          // Glutklinge
    if (ifx.hpHit) d += ifx.hpHit * attacker.maxHp;  // Titanenherz
  }
  // Ausrüstung (neu 23.11.): Henkersbeil, Riesenbrecher, Belagerungshorn, Kristallstab
  if (ifx && attacker.kind === 'creature' && !opts.dot) {
    if (ifx.exec && !target.structure && target.hp / target.maxHp < 0.35) d *= 1 + ifx.exec;
    if (ifx.giant && !target.structure && target.maxHp > attacker.maxHp) d *= 1 + ifx.giant;
    if (ifx.siegeItem && target.structure) d *= 1 + ifx.siegeItem;
    if (ifx.abil && opts.sp) d *= 1 + ifx.abil;
  }
  const om = talentOf(attacker)?.outMul?.(state, attacker, target, opts);
  if (om) d *= om;

  // Konterhaltung (Kickfuchs): Treffer wird abgeschwächt, dann folgt ein Gegentritt
  let blocked = false;
  if (target.counterT > 0 && target.counter && !opts.dot) {
    const c = target.counter;
    const blockedAmt = d * (1 - c.mul) / (target.stats?.tough || 1);
    d *= c.mul; blocked = true;
    target.counterT = 0;
    emit(state, 'counter', { id: target.id, by: attacker.id });
    counterSuccess(state, target, attacker, blockedAmt);
    if (c.damage > 0 && attacker.kind && Math.hypot(attacker.x - target.x, attacker.z - target.z) <= c.radius + (attacker.stats?.radius || 0)) {
      schedule(state, 0.08, () => { if (!target.dead && !attacker.dead) hit(state, target, attacker, c.damage, { sp: true, kb: 4, from: { x: target.x, z: target.z } }); });
    }
  }
  // Schutz (Block, Rindenhaut, Riffsegen …): weniger Schaden
  const near = !opts.projectile && !opts.dot && Math.hypot(attacker.x - target.x, attacker.z - target.z) < 3.5; // Nahkampf-Treffer
  const fr = target.guardFx?.front; // Frontpanzer: schützt nur von vorn
  const inFront = !fr || (() => { let da = Math.atan2(attacker.z - target.z, attacker.x - target.x) - target.facing; da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da))); return da <= fr; })();
  if (target.guardT > 0 && inFront) {
    storePrevented(state, target, d); // Waldbrandbogen sammelt abgefangenen Schaden
    d *= target.guardMul + (1 - target.guardMul) * pen2; blocked = true;
    const th = target.guardFx?.thorns; // Hitzeschild: Nahkampf-Angreifer verbrennen
    if (th && near && attacker.kind === 'creature') {
      setStatus(state, attacker, target, th.status[0], th.status[1]);
      if (th.dmg) applyDamage(state, target, attacker, Math.round(th.dmg * CONFIG.hpScale), { dot: true });
    }
    const rf = target.guardFx?.reflect; // Leerpanzer: Rückschlag
    if (rf && attacker.kind === 'creature' && (near || target.guardFx.reflectAll)) {
      const back = Math.round(d * rf / Math.max(0.5, attacker.stats.tough));
      if (back > 0) schedule(state, 0.05, () => { if (!attacker.dead && !target.dead) applyDamage(state, target, attacker, back, { dot: true }); });
    }
  }
  if (near) shieldBurn(state, target, attacker); // Flammenschild
  // Ladungspanzer: Schild wirft einen Teil des Nahkampfschadens zurück
  if (target.shieldHp > 0 && target.shieldFx?.reflect && near && attacker.kind === 'creature') {
    const back = Math.round(d * target.shieldFx.reflect / Math.max(0.5, attacker.stats.tough));
    if (back > 0) schedule(state, 0.05, () => { if (!attacker.dead && !target.dead) applyDamage(state, target, attacker, back, { dot: true }); });
  }

  // Block und Parade (alte Insel-Arena-Fähigkeit, wird von den neuen Kreaturen nicht mehr benutzt)
  if (target.blockT > 0 && !opts.noBlock) {
    if (target.parryT > 0) {
      emit(state, 'parry', { id: target.id, by: attacker.id });
      if (!opts.projectile && Math.hypot(attacker.x - target.x, attacker.z - target.z) < 3.2) {
        setStatus(state, target, attacker, 'stun', 0.5);
      }
      return 0;
    }
    d *= 0.35;
    blocked = true;
  }
  const im = talentOf(target)?.inMul?.(state, target, attacker, opts);
  if (im) d *= im;

  const tg = target.stats.tough, pen = Math.min(0.8, (attacker.kind === 'creature' ? attacker.stats?.fx?.pen || 0 : 0) + pen2); // Panzerbrecher
  d /= pen && tg > 1 ? 1 + (tg - 1) * (1 - pen) : tg;
  // Klassisch/Brücke: ein einzelner Treffer einer Kreatur nimmt höchstens 12 % der Lebenspunkte → kein Besiegen mit 1–2 Attacken
  if ((state.rift || state.royale) && target.kind === 'creature' && (attacker.kind === 'creature' || attacker.kind === 'clone') && !opts.dot) d = Math.min(d, target.maxHp * (CONFIG.pvpHitCap ?? 1));
  if (target.depot) d = depotTake(state, target, d); // Kumuluspolster
  d = Math.max(1, Math.round(d));
  // Dornenpanzer: Nahkampf-Angreifer erleiden einen Teil selbst
  const th = target.stats?.fx?.thorns;
  if (th && near && attacker.kind === 'creature') {
    const back = Math.round(d * th);
    if (back > 0) schedule(state, 0.05, () => { if (!attacker.dead && !target.dead) applyDamage(state, target, attacker, back, { dot: true }); });
  }
  const done = applyDamage(state, attacker, target, d, { ...opts, eff, blocked });
  if (done > 0 && !target.structure) { w2AfterHit(state, attacker, target, opts); w3AfterHit(state, attacker, target, opts, done); }
  if (done > 0 && !target.dead && !target.structure) {
    if (burnNow) setStatus(state, target, attacker, 'burn', 2);
    if (ifx?.chill && opts.sp && !opts.dot) setStatus(state, target, attacker, 'slow', ifx.chill); // Frostkern
  }
  return done;
}

// Direkter Schaden (auch für Brennen, Gift und Zonen)
export function applyDamage(state, attacker, target, d, info = {}) {
  if (target.dead || d <= 0) return 0;
  if (target.structure && isProtected(state, target)) return 0;
  if (target.structure && attacker?.kind === 'creature' && info.dot) return 0; // Zonen/Brennen schaden Türmen nicht
  if (state.bonds?.length && target.kind === 'creature' && !info.linked) { d = Math.round(w3Bond(state, attacker, target, d)); if (d <= 0) return 0; } // Starkstromband
  // Schild fängt Schaden zuerst ab
  let absorbed = 0;
  if (target.shieldHp > 0) {
    absorbed = Math.min(target.shieldHp, d);
    target.shieldHp -= absorbed;
    if (target.shieldHp <= 0.5) { target.shieldHp = 0; target.shieldT = 0; emit(state, 'shieldBreak', { id: target.id }); shieldEnded(state, target, true); }
  }
  target.hp -= d - absorbed;
  target.lastHitT = state.time;
  if (target.kind === 'creature' && d - absorbed > 0) { const lg = (target.dmgLog ||= []); lg.push({ t: state.time, d: d - absorbed }); while (lg.length && state.time - lg[0].t > 5) lg.shift(); } // Gletscherwalze
  if (target.execMark && target.hp > 0) execCheck(state, target); // Zickzack-Donner
  if (attacker && attacker.kind === 'creature') {
    if (target.kind === 'creature') (target.dmgBy ||= {})[attacker.id] = state.time; // für Mithilfe-Gold
    const st = attacker.stats?.fx?.steal; // Vampirzahn: leise Heilung
    if (st && !attacker.dead && (target.kind === 'creature' || target.jungle)) attacker.hp = Math.min(attacker.maxHp, attacker.hp + d * st);
  }
  // Lebensretter: Schild bei wenig Leben
  const sv = target.stats?.fx?.saver;
  if (sv && target.hp > 0 && target.hp < 0.3 * target.maxHp && state.time >= (target.saverT || 0)) {
    target.saverT = state.time + 60;
    target.shieldHp = Math.max(target.shieldHp || 0, sv * target.maxHp); target.shieldT = Math.max(target.shieldT || 0, 3);
    emit(state, 'shield', { id: target.id, amount: Math.round(sv * target.maxHp) });
    emit(state, 'talent', { id: target.id, name: 'Lebensretter' });
  }
  if (target.jungle) onJungleHurt(state, target, attacker);
  emit(state, 'hit', { id: target.id, by: attacker ? attacker.id : null, amount: d, eff: info.eff || 1, blocked: !!info.blocked || absorbed > 0, shielded: absorbed > 0, dot: !!info.dot });
  talentOf(target)?.onHurt?.(state, target, d, attacker);
  if (target.kind === 'creature' && attacker && attacker !== target) { const oh = kitOf(target)?.A?.each?.onHurt; if (oh) target.tl.ohT = state.time + oh.dur; } // Felsdeckung
  if (!info.linked && target.kind === 'creature') linkShare(state, attacker, target, d);
  if (attacker && attacker !== target && target.kind === 'creature') addXp(state, attacker, d * CONFIG.xpPerDamage);

  if (!info.dot && !info.blocked && attacker) {
    if (info.from && (info.kb || info.pull)) {
      if (info.kb) knockback(target, info.from, info.kb);
      if (info.pull) knockback(target, info.from, -info.pull);
    }
    // Statuseffekt der Fähigkeit oder des Elements
    let chance = info.statusChance ?? (info.status ? 1 : BASE_STATUS_CHANCE);
    chance *= roleOf(attacker).statusChance || 1;
    if (chance > 0 && Math.random() < chance) {
      const [kind, dur] = info.status || ELEMENT_STATUS[attacker.def.element];
      setStatus(state, target, attacker, kind, dur, info.from);
    }
  }

  // Glutkrater: Roter Buff – Treffer kurz nach einem Grundangriff lassen brennen und verlangsamen
  if (attacker?.buffRedT > state.time && attacker.tl?.lastA > state.time - 0.9 && !info.dot && target.hp > 0 && (target.kind === 'creature' || target.jungle)) {
    setStatus(state, target, attacker, 'burn', 1.5);
    setStatus(state, target, attacker, 'slow', 0.8);
  }
  if (target.hp <= 0 && target.kind === 'creature' && w3Lethal(state, target)) return d; // Glutfrist / Frühlingserwachen
  if (target.hp <= 0) kill(state, target, attacker);
  return d;
}

export function setStatus(state, target, attacker, kind, dur, from) {
  if (target.dead || target.structure) return;
  // Frostschutz (Wintersegen): immun gegen Verlangsamung und Einfrieren
  if (target.status.frostres > 0 && (kind === 'slow' || kind === 'mire' || kind === 'freeze' || kind === 'gust')) return;
  // Hochwerfen = kurz betäubt (eigene Anzeige)
  let shown = kind;
  if ((kind === 'knockup' || kind === 'push' || kind === 'shock') && target.kbImmT > 0) return; // Leerpanzer
  if ((kind === 'stun' || kind === 'knockup' || kind === 'shock') && target.stunImmT > 0) return;
  if (kind === 'root' && target.rootImmT > 0) return;
  if (kind === 'knockup') { kind = 'stun'; }
  const cc = kind === 'stun' || kind === 'root' || kind === 'freeze' || kind === 'slow' || kind === 'mire';
  const sfx = target.shieldHp > 0 ? target.shieldFx : null;
  // Kronengeweih: Schild blockt einmal eine Verlangsamung
  if (sfx?.slowBlock && (kind === 'slow' || kind === 'mire')) { sfx.slowBlock = false; emit(state, 'avoid', { id: target.id, by: attacker?.id, dodged: false }); return; }
  // Basiliskenpanzer/Reifgeweih: erster Kontroll-Effekt nur halb so lang
  if (sfx?.ccHalf && cc) { dur *= 0.5; sfx.ccHalf = false; }
  // Kolossrinde: Abwehr hält nach einem Kontroll-Effekt noch etwas an
  if (target.guardT > 0 && target.guardFx?.keepOnCC && (kind === 'stun' || kind === 'root' || kind === 'freeze')) target.guardT = Math.max(target.guardT, dur + target.guardFx.keepOnCC);
  const aRole = attacker ? roleOf(attacker) : {};
  const tRole = roleOf(target);
  if (kind === 'push') { knockback(target, from || attacker, STATUS.push.knockback); emit(state, 'status', { id: target.id, kind }); return; }
  if (kind === 'shock') {
    knockback(target, from || attacker, STATUS.shock.knockback);
    kind = 'stun';
  }
  let d = dur * (aRole.statusDuration || 1);
  if (kind !== 'burn' && kind !== 'poison' && kind !== 'weak' && kind !== 'vul') d *= tRole.statusTaken || 1;
  const before = target.status[kind];
  target.status[kind] = Math.max(target.status[kind] || 0, d);
  if (attacker && (kind === 'slow' || kind === 'gust' || kind === 'mire' || kind === 'freeze' || kind === 'root')) target.slowBy = attacker.id; // Eisklatscher
  if (kind === 'fear' && attacker) { target.fearFrom = { x: attacker.x, z: attacker.z }; target.move.mode = null; }
  if (kind === 'burn' || kind === 'poison') target.dotBy[kind] = attacker ? attacker.id : null;
  if (before <= 0 && kind !== 'gust') emit(state, 'status', { id: target.id, kind: shown === 'knockup' ? 'knockup' : kind });
}

export function knockback(target, from, strength) {
  if (!from || target.immobile || target.kbImmT > 0) return;
  const dx = target.x - from.x, dz = target.z - from.z;
  const l = Math.hypot(dx, dz) || 1;
  const k = strength * (roleOf(target).knockbackTaken || 1) * (TALENTS[target.def.talent.id]?.kbMul || 1) * (target.onIce ? 1.8 : 1); // Frostfjord: auf Glatteis rutscht man weiter
  target.kx += (dx / l) * k;
  target.kz += (dz / l) * k;
}

export function kill(state, target, attacker) {
  if (target.dead) return;
  if (target.kind === 'clone') { cloneGone(state, target, true); return; } // Eisdouble / Schattenabbild
  if (attacker?.kind === 'clone') attacker = entityById(state, attacker.copyOf) || attacker; // Kopie besiegt jemanden → zählt für den Besitzer
  target.dead = true;
  target.hp = 0;
  target.deaths++;
  target.respawnT = CONFIG.respawnTime + (state.bridge ? 2.2 * target.level : state.rift ? 2 * target.level + Math.max(0, state.time - CONFIG.lateStart) / 20 /* Spätspiel: ab Minute 20 längere Wartezeit (+3 s je Minute) → Schlussangriffe gelingen */ : state.lane ? 1.5 * target.level : 0);
  target.dash = null; target.blockT = 0;
  target.recallT = 0;
  target.shieldHp = 0; target.shieldT = 0; target.shieldFx = null; target.guardT = 0; target.counterT = 0; target.hot = null;
  resetStatus(target);
  target.move.mode = null;
  emit(state, 'death', { id: target.id, by: attacker ? attacker.id : null, kind: target.kind });
  goldOnKill(state, target, attacker);
  w3OnKill(state, target, attacker); // Welle 3: Wyvernrausch, Kampfruf
  if (target.kind === 'creature') target.dmgBy = {};
  const hunt = attacker?.stats?.fx?.hunt; // Schattendolch
  if (hunt && target.kind === 'creature' && !attacker.dead) for (const k of ['Q', 'W', 'E', 'R']) attacker.cds[k] *= 1 - hunt;
  if (target.kind && target.kind !== 'creature') { onUnitDeath(state, target, attacker); return; }
  if (attacker && attacker !== target && attacker.kind === 'creature') {
    const rw = attacker.tl?.resetWatch; // Brandungsschnitt/Titansatz: sofort wieder bereit
    if (rw && state.time <= rw.until && !attacker.dead) { attacker.cds[rw.slot] = 0; attacker.tl.resetWatch = null; emit(state, 'talent', { id: attacker.id, name: 'Sofort bereit!' }); }
    attacker.kills++;
    addXp(state, attacker, (CONFIG.xpKill + 8 * target.level) * (state.royale ? 0.6 : 1)); // Battle Royale: weniger Schneeball
    const hk = roleOf(attacker).healOnKill;
    if (hk && !attacker.dead) { const heal = Math.round(hk * attacker.maxHp); attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal); emit(state, 'heal', { id: attacker.id, amount: heal }); }
  }
  if (state.royale) onRoyaleDeath(state, target, attacker); // Battle Royale: kein Wiederbeleben, Beute, Platzierung
}

export function respawn(state, e) {
  const sp = ARENA.spawns[e.team];
  e.dead = false;
  e.hp = e.maxHp;
  // Nicht alle auf denselben Punkt (sonst liegen die Lebensbalken übereinander und passen scheinbar nicht zur Anzeige oben links)
  const a = (e.id * 2.39996) % (Math.PI * 2), r = state.rift ? 1.6 : 0;
  e.x = e.px = sp.x + Math.cos(a) * r; e.z = e.pz = sp.z + Math.sin(a) * r;
  e.kx = e.kz = 0;
  e.facing = sp.facing;
  e.invulT = 1.5;
  resetStatus(e);
  emit(state, 'respawn', { id: e.id });
}
