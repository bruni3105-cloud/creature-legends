// Sicht und Gebüsch (wie in LoL): Wer im Gebüsch steht, ist für Gegner unsichtbar –
// außer ein Gegner steht im selben Gebüsch, ganz nah daneben, in Turmreichweite,
// oder man hat gerade angegriffen bzw. eine Fähigkeit benutzt (kurz aufgedeckt).
import { ARENA } from '../data/config.js';

// Kristallwüste: Im Sandsturm sieht jeder nur ganz nah (gilt für Spieler und KI gleich)
let SIGHT_CAP = Infinity;
export const setSightCap = (v) => { SIGHT_CAP = v; };
export const sightCap = () => SIGHT_CAP;

export const REVEAL_T = 1.2;    // so lange ist man nach einem Angriff sichtbar (Sekunden)
const NEAR = 1.6;               // so nah sieht man auch ins Gebüsch
const TOWER_SIGHT = 7.8;        // Türme und Nexus sehen ihre ganze Reichweite

export function brushAt(x, z) {
  const list = ARENA.brush || [];
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    if (((x - q.x) / q.rx) ** 2 + ((z - q.z) / q.rz) ** 2 < 1) return i;
  }
  return -1;
}

function visibleTo(state, team, t) {
  if (t.team === team || t.dead || t.brush < 0 || t.revealT > 0) return true;
  for (const o of state.entities) {
    if (o.team !== team || o.dead) continue;
    if (o.brush === t.brush) return true;
    const d = Math.hypot(o.x - t.x, o.z - t.z);
    if (d < NEAR || (o.structure && d < TOWER_SIGHT)) return true;
  }
  return false;
}

// Einmal pro Takt, am Ende von step()
const TEAMS2 = ['blue', 'red'];
export function updateVision(state, dt) {
  if (!(ARENA.brush || []).length) return;
  const byId = new Map(state.entities.map((e) => [e.id, e]));
  for (const ev of state.events) {
    const who = ev.type === 'cast' ? ev.id : ev.type === 'hit' && !ev.dot ? ev.by : null;
    const a = who != null ? byId.get(who) : null;
    if (a) a.revealT = REVEAL_T;
  }
  for (const e of state.entities) {
    e.revealT = Math.max(0, (e.revealT || 0) - dt);
    e.brush = e.dead || e.immobile ? -1 : brushAt(e.x, e.z);
  }
  for (const e of state.entities) {
    e.seen = e.seen || {};
    for (const t of state.royale?.teams || TEAMS2) e.seen[t] = visibleTo(state, t, e); // Battle Royale: jedes Team sieht für sich
  }
}

// Kann ein Wesen (bzw. sein Team) das Ziel gerade sehen?
export const canSee = (viewer, t) => {
  if (t.seen && t.seen[viewer.team ?? viewer] === false) return false;
  // Geblendet (Staubwolke): nur ganz nahe Ziele sind sichtbar
  if (viewer.status?.blind > 0 && Math.hypot(viewer.x - t.x, viewer.z - t.z) > 3) return false;
  if (t.status?.veil > 0 && viewer.x !== undefined && Math.hypot(viewer.x - t.x, viewer.z - t.z) > 4.5) return false;
  if (SIGHT_CAP < 99 && viewer.x !== undefined && !t.structure && t.team !== 'neutral' && Math.hypot(viewer.x - t.x, viewer.z - t.z) > SIGHT_CAP) return false; // Sandsturm
  return true;
};

// Nebel (Klassisch): Ein Gegner ist für ein Team nur sichtbar, wenn jemand aus diesem Team (Kreatur, Minion, Turm)
// in der Nähe ist und er nicht im Gebüsch versteckt ist. Türme, Nexus und Dschungel-Monster sieht man immer.
export const FOG_SIGHT = 13;
export function spotted(state, team, e) {
  if (e.team === team || e.team === 'neutral' || e.structure || e.dead) return true;
  if (e.seen && e.seen[team] === false) return false;
  const R = Math.min(FOG_SIGHT, SIGHT_CAP); // Sandsturm: nur ganz nah
  for (const o of state.entities) if (!o.dead && o.team === team && Math.hypot(o.x - e.x, o.z - e.z) < (o.structure ? Math.max(R, 7.8) : R)) return true;
  return false;
}
