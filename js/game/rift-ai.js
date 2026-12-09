// KI für die 3v3-Karte: Jede KI hat ihre Lane, entscheidet aber nach Spielsituation selbst:
// heilen gehen, Basis verteidigen, beim Boss helfen, Mitspielern helfen, kämpfen, Dschungel räumen oder Lane spielen.
// Sie „drückt“ dieselben Befehle wie ein Spieler (Cmd), nichts wird geschummelt.
import { packReady } from './bridge.js';
import { eruptingAt } from './lava.js';
import { avalAt } from './fjord.js';
import { Cmd, sendCommand } from './commands.js';
import { ARENA } from '../data/config.js';
import { canSee } from './vision.js';
import { kitOf } from './state.js';
import { canCast } from './abilities.js';
import { isProtected, UNITS, towerRange } from './lane.js';
import { bossInfo } from './jungle.js';
import { updateAI } from './ai.js';
import { nextWaypoint, clearLine } from './nav.js';

const TR = () => towerRange(); // Turm-Reichweite der aktuellen Karte
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Zum Ziel laufen – Wände werden über das Wegnetz umgangen (nav.js)
function goTo(state, e, x, z) {
  // Zwischenpunkt kurz merken, damit die KI nicht zwischen zwei gleich guten Umwegen hin und her springt
  const c = e._wp;
  let p;
  if (c && Math.hypot(c.gx - x, c.gz - z) < 3 && state.time - c.t < 1.2 && Math.hypot(c.x - e.x, c.z - e.z) > 1.4 && clearLine(e, c)) p = c;
  else { p = nextWaypoint(e, { x, z }); e._wp = { x: p.x, z: p.z, gx: x, gz: z, t: state.time, link: p.link, id: p.id }; }
  // 08.12.: Abkürzung – an der Höhle kurz stillstehen (dann geht es durch), auf die Sprungplattform drauflaufen
  e.wantCave = p.link === 'cave';
  if (p.link === 'cave' && Math.hypot(p.x - e.x, p.z - e.z) < 0.8) { if (e.move?.mode) sendCommand(state, Cmd.stop(e.id)); return; }
  e.wantPad = p.link === 'pad' ? p.id : undefined;
  sendCommand(state, Cmd.moveTo(e.id, p.x, p.z));
}

// Fortschritt eines Punkts entlang eines Weges (Index des nächsten Wegpunkts + Rest)
function progress(path, p) {
  let bi = 0, bd = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / l2));
    const d = Math.hypot(a[0] + dx * t - p.x, a[1] + dz * t - p.z);
    if (d < bd) { bd = d; bi = i + t; }
  }
  return { s: bi, off: bd };
}
const pointAt = (path, s) => {
  const i = Math.max(0, Math.min(path.length - 2, Math.floor(s))), t = Math.max(0, Math.min(1, s - i));
  return { x: path[i][0] + (path[i + 1][0] - path[i][0]) * t, z: path[i][1] + (path[i + 1][1] - path[i][1]) * t };
};

// Weg-Position um „m“ Meter verschieben (positiv = Richtung Gegner). Die Wegabschnitte sind unterschiedlich lang
// (Mid hat nur wenige, sehr lange Abschnitte) – darum in Metern rechnen, nicht in Abschnitten.
const shiftS = (path, s, m) => {
  const dir = Math.sign(m); let left = Math.abs(m), cur = s;
  while (left > 0.01) {
    const i = Math.max(0, Math.min(path.length - 2, dir > 0 ? Math.floor(cur + 1e-6) : Math.ceil(cur - 1e-6) - 1));
    const L = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]) || 1;
    const room = dir > 0 ? (i + 1 - cur) * L : (cur - i) * L;
    if (room <= 1e-6) { if ((dir > 0 && i >= path.length - 2) || (dir < 0 && i <= 0)) break; cur = dir > 0 ? i + 1 + 1e-6 : i - 1e-6; continue; }
    const take = Math.min(room, left); cur += dir * take / L; left -= take;
    if ((dir > 0 && cur >= path.length - 1) || (dir < 0 && cur <= 0)) break;
  }
  return Math.max(0, Math.min(path.length - 1, cur));
};

// Teamplan für Bosse (alle 2 s neu): Boss lebt → die zwei fittesten, nächsten Team-Kreaturen gehen hin
function teamPlan(state, team) {
  state.teamPlan ||= {};
  const cur = state.teamPlan[team];
  if (cur && state.time - cur.t < 2) return cur.plan;
  let plan = null;
  for (const k of ['B', 'A']) {
    const b = bossInfo(state, k);
    if (!b || !b.alive) continue;
    const boss = b.entity;
    const mates = state.entities.filter((o) => o.kind === 'creature' && !o.dead && o.team === team && o.hp / o.maxHp > 0.6);
    const playerThere = mates.some((o) => o.controller === 'player' && dist(o, boss) < 10);
    const enemiesThere = state.entities.filter((o) => o.kind === 'creature' && !o.dead && o.team !== team && dist(o, boss) < 14).length;
    const ais = mates.filter((o) => o.controller !== 'player').sort((a, c) => dist(a, boss) - dist(c, boss));
    const need = enemiesThere >= 2 ? 3 : 2;
    if (ais.length + (playerThere ? 1 : 0) < need) continue;
    plan = { boss, ids: ais.slice(0, need - (playerThere ? 1 : 0)).map((o) => o.id) };
    break;
  }
  state.teamPlan[team] = { t: state.time, plan };
  return plan;
}

export function createRiftAI(ai, lane, team) {
  ai.lane = lane;
  ai.jungle = lane === 'jungle'; // 5v5: eine KI pro Team räumt den Dschungel und hilft den Lanes
  const path = ARENA.lanes[ai.jungle ? 'mid' : lane];
  ai.path = team === 'blue' ? path : [...path].reverse();
  ai.lt = 0;
  return ai;
}

export function updateRiftAI(state, ai, dt) {
  const e = state.entities.find((x) => x.id === ai.id);
  if (!e || e.dead || state.over) return;
  ai.lt -= dt;
  const sp = ARENA.spawns[e.team];
  const hpF = e.hp / e.maxHp;
  const enemies = state.entities.filter((o) => !o.dead && o.team !== e.team && canSee(e, o));
  const foes = enemies.filter((o) => o.kind === 'creature' || o.kind === 'companion');
  const allies = state.entities.filter((o) => !o.dead && o.team === e.team && o.kind === 'creature' && o !== e);
  const enemyTowers = enemies.filter((o) => o.kind === 'tower' && !isProtected(state, o));
  const underTower = (p) => enemyTowers.find((t) => dist(t, p) < TR() + 0.8);
  const towerBusy = (t) => { const tg = state.entities.find((o) => o.id === t.targetId); return tg && tg.minion && tg.team === e.team; };
  // Kämpfen: Steht eine Wand dazwischen, erst über das Wegnetz herumlaufen (sonst rennt die KI gegen die Wand)
  const fight = (t) => {
    if (dist(e, t) > 2.5 && !clearLine(e, t, 0.3)) { if (ai.lt <= 0 || ai.navT <= 0) { goTo(state, e, t.x, t.z); ai.navT = 0.3; } return; }
    // Zeit seit dem letzten Kampf-Aufruf weitergeben (sonst laufen Angriffs- und Denk-Timer viel zu langsam ab,
    // wenn fight() nur alle paar Takte aufgerufen wird – dann griff die KI z. B. Monster kaum an)
    const step = Math.min(0.5, Math.max(dt, state.time - (ai.fightT ?? state.time - dt)));
    ai.fightT = state.time;
    ai.pick = () => t; updateAI(state, ai, step); ai.pick = null;
  };
  ai.navT = (ai.navT || 0) - dt;
  // Festlegen statt Hin-und-her: eine Entscheidung (kämpfen / zurückziehen / freilaufen) gilt eine Weile
  const commit = (kind, target, sec) => { ai.commit = { kind, id: target?.id, until: state.time + sec }; };

  // Hängt die KI fest (läuft hin und her, kommt aber nicht vom Fleck)? → kurz frei laufen
  ai.trail ||= [];
  if (!ai.trailT || state.time - ai.trailT > 0.5) {
    ai.trailT = state.time;
    ai.trail.push({ x: e.x, z: e.z }); if (ai.trail.length > 7) ai.trail.shift();
    if (ai.trail.length === 7 && !ai.commit && dist(e, sp) > 6 && !e.recallT) {
      let path = 0; for (let k = 1; k < 7; k++) path += dist(ai.trail[k], ai.trail[k - 1]);
      if (path > 7 && dist(ai.trail[0], ai.trail[6]) < 1.0) {
        // frei laufen: ein paar Meter Richtung eigener Lane-Position bzw. zur Seite
        const back = pointAt(ai.path, Math.max(0.3, shiftS(ai.path, progress(ai.path, e).s, -6)));
        ai.unstick = { x: back.x, z: back.z };
        commit('unstick', null, 1.6); ai.trail.length = 0;
      }
    }
  }
  if (ai.commit) {
    const c = ai.commit;
    const t = c.id != null ? state.entities.find((o) => o.id === c.id) : null;
    if (state.time > c.until || (c.kind === 'fight' && (!t || t.dead || !canSee(e, t) || dist(e, t) > 14 || hpF < 0.28))) ai.commit = null;
    else if (c.kind === 'fight') { ai.dbg = 'fight*'; fight(t); return; }
    else if (c.kind === 'retreat' || c.kind === 'unstick') {
      ai.dbg = c.kind;
      const g = c.kind === 'retreat' ? sp : ai.unstick;
      if (ai.navT <= 0) { goTo(state, e, g.x, g.z); ai.navT = 0.3; }
      return;
    }
  }

  if (ai.lt <= 0) ai.dbg = '?';
  // Vulkan-Krater: gleich bricht ein Lava-Becken aus → raus aus dem Warnkreis (hat Vorrang vor allem anderen)
  const boom = (state.lavaPools && eruptingAt(state, e.x, e.z)) || (state.aval && avalAt(state, e.x, e.z)); // auch Lawinen
  if (boom) {
    const dx = e.x - boom.x, dz = e.z - boom.z, l = Math.hypot(dx, dz) || 1, R = Math.max(boom.rx, boom.rz) + 4.5;
    ai.dbg = 'lava'; goTo(state, e, boom.x + (dx / l) * R, boom.z + (dz / l) * R); ai.lt = 0.25; return;
  }
  // Brücken-Arena: an der Basis heilt man nicht → bei wenig Leben ein freies Heilpaket holen (wenn kein Gegner näher dran ist)
  if (ARENA.bridge) {
    ai.goHome = false;
    if (hpF < 0.45) {
      const pk = (state.packs || []).filter((p) => packReady(state, p) && dist(e, p) < 28 && !foes.some((o) => dist(o, p) < dist(e, p) - 2))
        .sort((a, b) => dist(e, a) - dist(e, b))[0];
      if (pk) { ai.dbg = 'pack'; if (ai.lt <= 0) { goTo(state, e, pk.x, pk.z); ai.lt = 0.3; } return; }
    }
  }
  // 1) Heilen: zurück zur Basis (Rückruf, wenn kein Gegner in der Nähe)
  if (ai.goHome) {
    if (hpF > 0.92) ai.goHome = false;
    else {
      const near = foes.find((o) => dist(o, e) < 9);
      const shot = (e.lastHitT || -9) > state.time - 3.5; // gerade getroffen (Turm, Minion, Fernkämpfer)
      if (e.recallT > 0 && (shot || near)) ai.lt = 0; // Rückruf läuft, aber Gefahr → sofort weglaufen/wehren (Laufen bricht den Rückruf ab)
      ai.dbg = 'home';
      if (dist(e, sp) < 4) { // in der Basis: heilen – aber wehren, wenn jemand reinkommt (nicht einfach stehen bleiben)
        const intr = foes.filter((o) => dist(o, e) < 9).sort((a, b) => dist(a, e) - dist(b, e))[0];
        if (intr) { fight(intr); return; }
        sendCommand(state, Cmd.stop(e.id)); return;
      }
      // Rückruf nur, wenn wirklich Ruhe ist – sonst wird er bei jedem Treffer abgebrochen und die KI steht nur herum
      if (!near && !shot && dist(e, sp) > 18) { if (!e.recallT && ai.lt <= 0) { sendCommand(state, Cmd.recall(e.id)); ai.lt = 0.5; } return; }
      if (near && near.kind === 'creature' && dist(near, e) < 5) { fight(near); return; } // eingeholt: wehren
      if (ai.lt <= 0) { goTo(state, e, sp.x, sp.z); ai.lt = 0.3; }
      return;
    }
  }
  if (hpF < 0.28 && !ARENA.bridge) { ai.goHome = true; ai.lt = 0; return; }
  // Halb leer und gerade nichts los? Dann zum Heilen zurück (Leben wächst sonst nicht nach)
  if (!ARENA.bridge && hpF < 0.5 && dist(e, sp) > 20 && !foes.some((o) => dist(o, e) < 14) && !enemies.some((o) => o.minion && dist(o, e) < 8)) { ai.goHome = true; ai.lt = 0; return; }
  if (e.recallT > 0) return; // Rückruf läuft

  // 2) Gegner-Kreatur in der Nähe → kämpfen, wenn es sich lohnt (nicht unter einem freien gegnerischen Turm)
  const champ = foes.filter((o) => dist(o, e) < 10).sort((a, b) => dist(a, e) - dist(b, e))[0];
  if (champ) {
    const chF = champ.hp / champ.maxHp;
    const safe = !underTower(champ) || chF < 0.2 || champ.kind === 'companion';
    const outnumbered = foes.filter((o) => dist(o, e) < 12).length > allies.filter((o) => dist(o, e) < 12).length + 1;
    // Deutlich stärkerer Gegner (höheres Level/mehr Ausrüstung)? Nicht blind angreifen, sondern zum eigenen Turm zurück
    // (sonst stirbt die KI auf der kurzen Mid-Lane immer wieder und das Match ist nach 10 Minuten entschieden)
    const score = (o) => o.hp * (o.stats.tough || 1) * (o.stats.power || 1);
    const myTower = state.entities.filter((o) => o.kind === 'tower' && !o.dead && o.team === e.team).sort((a, b) => dist(a, e) - dist(b, e))[0];
    const atMyTower = myTower && dist(myTower, e) < TR() - 1;
    if (hpF < 0.45 && score(champ) > score(e) && !atMyTower && !ARENA.bridge) { ai.goHome = true; ai.lt = 0; return; } // rechtzeitig zurück, nicht erst bei 28 %
    if (score(champ) > score(e) * 1.6 && chF > 0.25 && !atMyTower && myTower) {
      ai.dbg = 'avoid';
      const n = Math.hypot(sp.x - myTower.x, sp.z - myTower.z) || 1;
      goTo(state, e, myTower.x + (sp.x - myTower.x) / n * 2.5, myTower.z + (sp.z - myTower.z) / n * 2.5);
      return;
    }
    // Nahkämpfer gegen Fernkämpfer hinter seinen Minions: nicht durch die Welle rennen (wird sonst zerschossen),
    // sondern farmen und erst angreifen, wenn er nah, angeschlagen oder festgehalten ist
    const meleeVsRanged = kitOf(e).A.type === 'melee' && kitOf(champ).A.type !== 'melee';
    const shielded = enemies.filter((o) => o.minion && dist(o, champ) < 5).length >= 2;
    const reachable = dist(e, champ) < 4.5 || chF < 0.45 || champ.status.stun > 0 || champ.status.root > 0 || champ.status.slow > 0;
    const skip = meleeVsRanged && shielded && !reachable;
    if (!skip && safe && (hpF > 0.35 || chF < hpF) && !(outnumbered && hpF < 0.6)) { ai.dbg = 'fight'; commit('fight', champ, 1.5); fight(champ); return; }
    if (outnumbered) { commit('retreat', null, 2); goTo(state, e, sp.x, sp.z); return; } // zurückziehen
  }

  if (ai.lt > 0) return;
  ai.lt = 0.25 + Math.random() * 0.1;
  const kit = kitOf(e);

  // 3) Eigene Basis verteidigen (Gegner an den letzten Türmen oder am Nexus)
  const base = state.entities.filter((o) => o.team === e.team && !o.dead && o.structure && dist(o, sp) < 16);
  for (const b of base) {
    const attacker = enemies.find((o) => !o.structure && o.team !== 'neutral' && dist(o, b) < 9);
    if (attacker && dist(e, b) < 45) { ai.dbg = 'defend'; if (dist(e, attacker) < 9) fight(attacker); else goTo(state, e, attacker.x, attacker.z); return; }
  }

  // 3b) Türme verteidigen: Greift eine gegnerische Kreatur einen eigenen Turm an, kommt die KI dieser Lane
  //     (und jede andere KI in der Nähe) zu Hilfe – auch aus größerer Entfernung
  if (hpF > 0.4) {
    const raiders = state.entities.filter((o) => o.kind === 'creature' && !o.dead && o.team !== e.team);
    for (const t of state.entities) {
      if (t.kind !== 'tower' || t.dead || t.team !== e.team) continue;
      const raider = raiders.find((o) => dist(o, t) < TR() + 2);
      if (!raider) continue;
      const d = dist(e, t);
      if (!(t.laneName === ai.lane ? d < 50 : d < (ai.jungle ? 36 : 24))) continue;
      ai.dbg = 'guard';
      if (dist(e, raider) < 10) fight(raider); else goTo(state, e, raider.x, raider.z);
      return;
    }
  }

  // 4) Boss: Das Team schickt die zwei fittesten Kreaturen, die am nächsten sind (der Spieler zählt mit, wenn er schon dort ist)
  // 3d) Sturmarchipel: Sturmwächter in der Mitte → Mid-/Dschungel-KI und nahe KI greifen ihn an; Sturm-Schrein in der Nähe mitnehmen
  if (state.monument && hpF > 0.5) {
    const g = state.monument.entityId && state.entities.find((o) => o.id === state.monument.entityId && !o.dead);
    if (g) {
      const d = dist(e, g);
      if ((ai.lane === 'mid' || ai.jungle || d < 18) && d < 40) { ai.dbg = 'monument'; if (d < kit.A.range + 3) fight(g); else goTo(state, e, g.x, g.z); return; }
    }
  }
  if (state.shrines && hpF > 0.3) {
    const sh = state.shrines.filter((q) => state.time >= q.readyT && dist(e, q) < 11).sort((a, b) => dist(a, e) - dist(b, e))[0];
    if (sh) { ai.dbg = 'shrine'; goTo(state, e, sh.x, sh.z); return; }
  }
  // 3c) Dschungeltempel: Der Altar ist aktiv → Mid-KI, Dschungel-KI und jede KI in der Nähe holen sich den Tempelsegen
  const A = state.altar;
  if (A?.active && hpF > 0.45) {
    const d = dist(e, A);
    if ((ai.lane === 'mid' || ai.jungle || d < 22) && d < 42) {
      ai.dbg = 'altar';
      const rival = foes.filter((o) => dist(o, A) < A.r + 3).sort((a, b) => dist(a, e) - dist(b, e))[0];
      if (rival && dist(e, rival) < 10) { fight(rival); return; }
      if (d > A.r - 0.7) goTo(state, e, A.x + (Math.random() - 0.5), A.z + (Math.random() - 0.5));
      else sendCommand(state, Cmd.stop(e.id));
      return;
    }
  }
  const plan = teamPlan(state, e.team);
  if (plan && plan.ids.includes(e.id) && hpF > 0.45) { ai.dbg = 'boss';
    const boss = plan.boss;
    if (dist(e, boss) < kit.A.range + 4) fight(boss); else goTo(state, e, boss.x, boss.z);
    return;
  }

  // 5) Einem Mitspieler helfen, der in der Nähe kämpft
  for (const a of allies) {
    if (dist(a, e) > (ai.jungle ? 32 : 18)) continue;
    const threat = foes.find((o) => o.kind === 'creature' && dist(o, a) < 7);
    if (threat && !underTower(threat)) { ai.dbg = 'help'; if (dist(e, threat) < 9) fight(threat); else goTo(state, e, threat.x, threat.z); return; }
  }

  // 6) Lane: Fortschritt der eigenen Minions auf meiner Lane
  const myMinions = state.entities.filter((o) => o.minion && !o.dead && o.team === e.team && o.laneName === ai.lane);
  const laneFoes = enemies.filter((o) => (o.minion && o.laneName === ai.lane) || (o.structure && o.laneName === ai.lane));
  const nearMinion = enemies.filter((o) => o.minion && dist(o, e) < 12);
  // 6a) Dschungel: Lane ist ruhig → ein nahes Lager auf der eigenen Seite räumen
  if ((ai.jungle || !nearMinion.length) && hpF > 0.5) {
    const camp = state.entities.filter((o) => o.kind === 'monster' && !o.dead && dist(o, e) < (ai.jungle ? 90 : 16) && dist(o, sp) < dist(o, ARENA.spawns[e.team === 'blue' ? 'red' : 'blue']))
      .sort((a, b) => dist(a, e) - dist(b, e))[0];
    if (camp && (camp.aggroId == null || camp.aggroId === e.id || allies.some((a) => a.id === camp.aggroId))) {
      ai.dbg = 'camp';
      // Monster bleiben stehen: hinlaufen (um Wände herum), dann stehen bleiben und angreifen – kein Hin-und-her-Tänzeln
      const d = dist(e, camp), reach = kit.A.type === 'melee' ? kit.A.range + camp.stats.radius - 0.2 : Math.min(kit.A.range - 1, 8);
      if (d > reach || !clearLine(e, camp, 0.3)) goTo(state, e, camp.x, camp.z);
      else {
        const a = { x: (camp.x - e.x) / (d || 1), z: (camp.z - e.z) / (d || 1) };
        sendCommand(state, Cmd.stop(e.id));
        if (canCast(e, 'A')) sendCommand(state, Cmd.cast(e.id, 'A', a));
        for (const sl of ['Q', 'W', 'E']) if (kit[sl]?.ai === 'attack' && canCast(e, sl) && Math.random() < 0.3) { sendCommand(state, Cmd.cast(e.id, sl, kit[sl].aim === 'none' ? null : a)); break; }
      }
      return;
    }
  }
  // 6b) Turm angreifen, solange er mit unseren Minions beschäftigt ist (so fallen Türme)
  let best = null, bs = Infinity;
  for (const o of enemyTowers.concat(enemies.filter((q) => (q.kind === 'nexus' || q.kind === 'inhib') && !isProtected(state, q)))) {
    if (dist(o, e) < 12 && (o.kind === 'nexus' || o.kind === 'inhib' || towerBusy(o)) && !foes.some((f) => f.kind === 'creature' && dist(f, e) < 8)) { best = o; break; }
  }
  // 6c) Minions farmen (bevorzugt fast besiegte), nicht unter freien gegnerischen Türmen
  if (!best) bs = Infinity;
  if (!best) for (const o of nearMinion) {
    const tw = underTower(o);
    if (tw && !towerBusy(tw)) continue;
    const s = dist(o, e) + (o.hp / o.maxHp) * 4;
    if (s < bs) { bs = s; best = o; }
  }
  // 6c) Turm/Nexus angreifen, wenn eigene Minions ihn gerade beschäftigen
  if (!best) for (const o of enemyTowers.concat(enemies.filter((q) => (q.kind === 'nexus' || q.kind === 'inhib') && !isProtected(state, q)))) {
    if (dist(o, e) < 13 && (o.kind === 'nexus' || o.kind === 'inhib' || towerBusy(o))) { best = o; break; }
  }
  if (best) { ai.dbg = 'farm:' + best.kind;
    const d = dist(best, e), reach = best.kind === 'tower' ? Math.min(kit.A.range - 0.5 + best.stats.radius, TR() - 0.4) : kit.A.range - 0.5 + (best.stats.radius || 0); // Türme nur aus deren Reichweite angreifbar (Mitte zu Mitte)
    const a = { x: (best.x - e.x) / (d || 1), z: (best.z - e.z) / (d || 1) };
    if (d > reach) sendCommand(state, Cmd.moveTo(e.id, best.x - a.x * (reach - 0.4), best.z - a.z * (reach - 0.4)));
    else {
      sendCommand(state, Cmd.stop(e.id));
      if (canCast(e, 'A')) sendCommand(state, Cmd.cast(e.id, 'A', a));
      const group = enemies.filter((o) => o.minion && dist(o, best) < 3).length;
      if (group >= 3 && kit.Q.ai === 'attack' && canCast(e, 'Q') && Math.random() < 0.25) {
        const k = kit.Q.aim === 'point' ? Math.min(1, d / (kit.Q.castRange || 7)) : 1;
        sendCommand(state, Cmd.cast(e.id, 'Q', kit.Q.aim === 'none' ? null : { x: a.x * k, z: a.z * k }));
      }
    }
    return;
  }
  // 6d) Position halten: etwas hinter den eigenen Minions, sonst beim eigenen vordersten Turm der Lane
  // (nie hinter den vordersten eigenen Turm zurück, nur weil gerade eine neue Welle an der Basis startet)
  const own = state.entities.filter((o) => o.kind === 'tower' && !o.dead && o.team === e.team && o.laneName === ai.lane);
  const towerS = own.length ? shiftS(ai.path, Math.max(...own.map((t) => progress(ai.path, t).s)), 4) : 0.6;
  let s = towerS;
  if (myMinions.length) s = Math.max(towerS, shiftS(ai.path, Math.max(...myMinions.map((m) => progress(ai.path, m).s)), -3.5));
  // Stirbt die vordere Welle, nicht sofort zur nächsten zurücklaufen – langsam zurückweichen (ruhiger, wie ein Spieler)
  if (ai.holdS !== undefined && ai.holdLane === ai.lane && state.time - (ai.holdT || 0) < 2) s = Math.max(s, shiftS(ai.path, ai.holdS, -0.6));
  ai.holdS = s; ai.holdT = state.time; ai.holdLane = ai.lane;
  // nie in die Reichweite eines freien gegnerischen Turms
  for (const t of enemyTowers) {
    if (t.laneName !== ai.lane || towerBusy(t)) continue;
    const ts = shiftS(ai.path, progress(ai.path, t).s, -(TR() + 1.5)); // vor der Turm-Reichweite stehen bleiben (in Metern)
    if (s > ts) s = ts;
  }
  ai.dbg = 'hold:' + s.toFixed(2);
  const p = pointAt(ai.path, Math.max(0.3, s));
  const wob = Math.sin(state.time * 0.5 + e.id) * 1.5;
  if (dist(p, e) > 1.2 || laneFoes.length === 0) goTo(state, e, p.x + wob * 0.3, p.z - wob * 0.3);
  else if (e.move.mode === 'dir') sendCommand(state, Cmd.stop(e.id)); // alte Laufrichtung (z. B. aus einem Kampf) nicht weiterlaufen
}
