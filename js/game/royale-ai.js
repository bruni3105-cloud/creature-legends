// KI im Battle Royale: im Sturmring bleiben, Truhen und Heilbeeren holen, Monster für Erfahrung,
// kämpfen, wenn sich ein Gegner zeigt (und es sich lohnt), bei wenig Leben fliehen. Im Team: beim Anführer bleiben.
import { ARENA } from '../data/config.js';
import { Cmd, sendCommand } from './commands.js';
import { updateAI } from './ai.js';
import { canSee } from './vision.js';
import { nextWaypoint, clearLine } from './nav.js';
import { packReady } from './bridge.js';
import { eruptingAt } from './lava.js';
import { inZone } from './royale.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function goTo(state, e, x, z) {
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
const power = (o) => o.hp * (o.stats?.tough || 1) * (o.stats?.power || 1);

export function updateRoyaleAI(state, ai, dt) {
  const e = state.entities.find((x) => x.id === ai.id);
  if (!e || e.dead || state.over) return;
  ai.lt = (ai.lt || 0) - dt;
  const hpF = e.hp / e.maxHp;
  const Z = state.zone;
  const fight = (t) => { const step = Math.min(0.5, Math.max(dt, state.time - (ai.fightT ?? state.time - dt))); ai.fightT = state.time; ai.pick = () => t; updateAI(state, ai, step); ai.pick = null; };

  // 0) Lava-Ausbruch → raus
  const boom = state.lavaPools && eruptingAt(state, e.x, e.z);
  if (boom) { const dx = e.x - boom.x, dz = e.z - boom.z, l = Math.hypot(dx, dz) || 1, R = Math.max(boom.rx, boom.rz) + 4.5; goTo(state, e, boom.x + dx / l * R, boom.z + dz / l * R); return; }

  // Sturm: Ziel ist der nächste (kleinere) Kreis, sobald er bald schrumpft
  const target = Z && (state.time > Z.hold - 25 ? Z.to : Z);
  const tr = Math.max(1.5, target.r);
  const outside = Z && !inZone(state, e.x, e.z, 1.5);
  const needMove = Z && Math.hypot(e.x - target.x, e.z - target.z) > tr - 2;

  const foes = state.entities.filter((o) => o.kind === 'creature' && !o.dead && o.team !== e.team && canSee(e, o));
  // Anfangs vorsichtig (erst Beute sammeln), später angriffslustiger – sonst ist das Match nach 2 Minuten vorbei
  const engage = state.time < (state.royale?.peace ?? 0) ? -1 : state.time < 360 ? 1.5 : state.time < 480 ? 4.5 : 11;
  const hitBy = Object.entries(e.dmgBy || {}).filter(([, t]) => state.time - t < 3).map(([id]) => +id);
  const near = foes.filter((o) => dist(o, e) < 12).sort((a, b) => dist(a, e) - dist(b, e));
  const mates = state.entities.filter((o) => o.kind === 'creature' && !o.dead && o.team === e.team && o !== e);
  const easy = (o) => o.hp / o.maxHp < 0.35 && power(o) < power(e) * 0.7;
  const champ = state.time < (state.royale?.peace ?? 0) ? null : near.find((o) => hitBy.includes(o.id) || dist(o, e) < engage || (easy(o) && state.time > 360) || mates.some((m) => (m.dmgBy || {})[o.id] > state.time - 3));

  // 1) Im Sturm: zuerst raus (nur wehren, wenn jemand direkt dran ist)
  if (outside) {
    ai.dbg = 'zone';
    if (champ && dist(champ, e) < 3.5 && hpF > 0.3) { fight(champ); return; }
    if (ai.lt <= 0) { goTo(state, e, target.x, target.z); ai.lt = 0.3; }
    return;
  }
  // 2) Kampf oder Flucht
  if (champ) {
    const allies = mates.filter((o) => dist(o, e) < 12).length + 1, enemies = near.length;
    const weak = (hpF < 0.3 && power(champ) > power(e) * 0.8) || (hpF < 0.55 && champ.hp > e.hp * 1.1 && state.time < 480);
    const outnumbered = enemies > allies + 1 && hpF < 0.7;
    if (weak || outnumbered) {
      ai.dbg = 'flee';
      if (ai.lt <= 0) {
        const dx = e.x - champ.x, dz = e.z - champ.z, l = Math.hypot(dx, dz) || 1;
        let fx = e.x + dx / l * 8, fz = e.z + dz / l * 8;
        if (!inZone(state, fx, fz, 2)) { fx = (fx + target.x) / 2; fz = (fz + target.z) / 2; }
        goTo(state, e, fx, fz); ai.lt = 0.35;
      }
      return;
    }
    ai.dbg = 'fight'; fight(champ); return;
  }
  // Monster, die uns angreifen → wehren
  const attacker = state.entities.find((o) => o.jungle && !o.dead && o.aggroId === e.id && dist(o, e) < 8);
  if (attacker && attacker.boss && (hpF < 0.45 || e.level < 6)) { // Mini-Boss zu stark → weglaufen (aus dem Revier heraus)
    ai.dbg = 'flee'; if (ai.lt <= 0) { const dx = e.x - attacker.home.x, dz = e.z - attacker.home.z, l = Math.hypot(dx, dz) || 1; goTo(state, e, attacker.home.x + dx / l * 13, attacker.home.z + dz / l * 13); ai.lt = 0.35; } return;
  }
  if (attacker) { ai.dbg = 'monster'; fight(attacker); return; }
  if (ai.lt > 0) return;
  ai.lt = 0.3 + Math.random() * 0.15;
  // 3) Ring wird kleiner → rechtzeitig rein
  if (needMove) { ai.dbg = 'rotate'; goTo(state, e, target.x + (Math.random() - 0.5) * 3, target.z + (Math.random() - 0.5) * 3); return; }
  // 4) Team: beim Anführer bleiben
  const leader = mates.find((o) => o.controller === 'player') || mates.filter((o) => o.id < e.id)[0];
  if (leader && ai.lead && dist(leader, e) > 10) { ai.dbg = 'follow'; goTo(state, e, leader.x, leader.z); return; }
  const okSpot = (p) => inZone(state, p.x, p.z, 3) && Math.hypot(p.x - target.x, p.z - target.z) < tr;
  // 5) Wenig Leben → Heilbeere
  if (hpF < 0.6) {
    const pk = (state.packs || []).filter((p) => packReady(state, p) && okSpot(p) && dist(p, e) < 30).sort((a, b) => dist(a, e) - dist(b, e))[0];
    if (pk) { ai.dbg = 'heal'; goTo(state, e, pk.x, pk.z); return; }
  }
  // 6) Truhe in der Nähe
  const bossNear = (p) => e.level < 8 && state.entities.some((o) => o.boss && o.jungle && !o.dead && dist(o.home, p) < 8);
  const ch = (state.chests || []).filter((c) => !c.open && okSpot(c) && dist(c, e) < 34 && !bossNear(c)).sort((a, b) => dist(a, e) - dist(b, e))[0];
  if (ch && !(ai.lead && leader && dist(ch, leader) > 16)) { ai.dbg = 'chest'; goTo(state, e, ch.x, ch.z); return; }
  // 7) Monster für Erfahrung
  if (hpF > 0.55) {
    const mo = state.entities.filter((o) => o.kind === 'monster' && !o.dead && okSpot(o) && dist(o, e) < 26 && (!o.boss || (e.level >= 8 && hpF > 0.8))).sort((a, b) => dist(a, e) - dist(b, e))[0];
    if (mo) { ai.dbg = 'farm'; if (dist(mo, e) < 7) fight(mo); else goTo(state, e, mo.x, mo.z); return; }
  }
  // 8) Herumstreifen im Ring (Gegner suchen)
  if (!ai.roam || dist(ai.roam, e) < 3 || !okSpot(ai.roam) || state.time > ai.roamT) {
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * Math.max(2, tr - 4);
    ai.roam = { x: target.x + Math.cos(a) * d, z: target.z + Math.sin(a) * d }; ai.roamT = state.time + 12;
  }
  ai.dbg = 'roam'; goTo(state, e, ai.roam.x, ai.roam.z);
}
