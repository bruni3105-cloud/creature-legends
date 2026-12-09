// Spielzustand: nur einfache Daten (keine Grafik). So kann ihn später ein Server führen und verschicken.
import { setSightCap } from './vision.js';
import { CONFIG, ARENA } from '../data/config.js';
import { CREATURES, ROLES } from '../data/creatures.js';
import { itemTotals } from './shop.js';
import { GOLD } from '../data/items.js';

export const BLIND_SIGHT = 3; // Sichtweite in der Staubwolke (Meter)
export const VEIL_SIGHT = 4.5; // so nah muss man an ein „verschleiertes“ Ziel heran

export function createState() {
  setSightCap(Infinity); // Sandsturm der Kristallwüste gilt nie im nächsten Match weiter
  return {
    tick: 0,
    time: 0,
    nextId: 1,
    entities: [],
    projectiles: [],
    zones: [],
    scheduled: [],   // verzögerte Aktionen (z. B. einzelne Schläge einer Fähigkeit)
    commands: [],    // Eingaben von Spieler und KI für den nächsten Takt
    events: [],      // was passiert ist – Grafik und Oberfläche reagieren darauf
    arena: ARENA,
  };
}

export function newId(state) {
  return state.nextId++;
}

export function emit(state, type, data) {
  state.events.push({ type, t: state.time, ...data });
}

export const freshStatus = () => ({ burn: 0, poison: 0, slow: 0, gust: 0, stun: 0, freeze: 0, root: 0, weak: 0, vul: 0, blind: 0, mire: 0, frostres: 0, mark: 0, haunt: 0, veil: 0, haste: 0, drag: 0, shred: 0, lag: 0, grounded: 0, fear: 0 });

// Die Attacken der aktuellen Entwicklungsstufe (Minions/Türme haben nur eine)
export const kitOf = (e) => e.kit || e.def.kit;

export function spawnEntity(state, creatureId, team, controller) {
  const def = CREATURES[creatureId];
  const sp = ARENA.spawns[team];
  const e = {
    id: newId(state),
    kind: 'creature',
    creatureId,
    def,
    kit: def.kits ? def.kits[0] : def.kit, // Attacken der aktuellen Stufe
    team,
    controller,          // 'player' oder 'ai'
    x: sp.x, z: sp.z, px: sp.x, pz: sp.z,
    facing: sp.facing,
    kx: 0, kz: 0,        // Rückstoß-Geschwindigkeit
    hp: 0,               // wird gleich in recalcStats() gesetzt
    maxHp: 0,
    level: 1,
    xp: 0,
    stage: 0,
    dead: false,
    respawnT: 0,
    cds: { A: 0, Q: 0, W: 0, E: 0, R: 0 },
    status: freshStatus(),
    dotBy: {},           // wer hat Brennen/Gift verursacht
    buffs: { speed: 0, speedMul: 1 },
    blockT: 0, parryT: 0, invulT: 0, castLockT: 0, noclipT: 0,
    shieldHp: 0, shieldT: 0,   // Schild (fängt Schaden ab)
    guardT: 0, guardMul: 1,    // Schutz (weniger Schaden)
    counterT: 0, counter: null, // Konterhaltung
    aHits: 0,            // Zähler für „jeder dritte Treffer“
    dash: null,
    move: { mode: null, x: 0, z: 0, target: null },
    nextHitMul: 1,
    lastHitT: -99,
    moving: false,
    tl: {},              // Speicher für das Talent
    kills: 0, deaths: 0,
    gold: state.lane ? GOLD.start : 0, goldTotal: 0, items: [], dmgBy: {}, saverT: 0,
    stats: null,
  };
  recalcStats(e);
  state.entities.push(e);
  emit(state, 'spawn', { id: e.id });
  return e;
}

export function resetStatus(e) {
  e.status = freshStatus();
  e.dotBy = {};
}

export function stageOf(e) {
  return e.def.stages[e.stage];
}

export function roleOf(e) {
  return ROLES[e.def.role];
}

export function recalcStats(e) {
  const role = roleOf(e);
  const st = stageOf(e);
  const L = e.level;
  const bal = e.def.bal || {};   // Balancing-Feinwerte je Kreatur (siehe creatures.js → BALANCE)
  // eigener Feinwert für die entwickelten Formen (eine Zahl für alle Stufen oder eine Liste [Stufe 1, 2, 3])
  const evo = e.stage > 0 ? (Array.isArray(bal.evo) ? bal.evo[e.stage - 1] ?? 1 : bal.evo || 1) : 1;
  // Lebenspunkte: Grundwert × Rolle × Level × Entwicklungsstufe × Feinwert der Kreatur
  const it = itemTotals(e); // Ausrüstung
  const rm = e.def.rarityMul || 1; // Seltenheit
  const maxHp = Math.round(CONFIG.baseHp * (role.hp || 1) * (1 + CONFIG.levelHp * (L - 1)) * st.tough * (bal.tough || 1) * evo * rm + it.hp);
  if (maxHp > e.maxHp) e.hp += maxHp - e.maxHp;  // neue Lebenspunkte kommen beim Levelaufstieg dazu (wie in LoL)
  e.maxHp = maxHp;
  e.hp = Math.min(e.hp, maxHp);
  e.stats = {
    power: role.power * (1 + CONFIG.levelPower * (L - 1)) * st.power * (bal.power || 1) * evo * rm * (1 + it.pow),
    tough: role.tough * (1 + it.arm),  // Rüstung der Rolle (+ Ausrüstung); Zähigkeit durch Level/Entwicklung steckt in den Lebenspunkten
    speed: CONFIG.baseSpeed * role.speed * st.speed * (bal.speed || 1) * (1 + it.spd),
    radius: (e.def.look.plan === 'golem' ? 0.65 : 0.55) * st.scale,
    cdr: it.cdr, atkSpd: it.as, healPow: 1 + it.heal, fx: it.fx,
  };
}

export function entityById(state, id) {
  return state.entities.find((e) => e.id === id) || null;
}

export function enemiesOf(state, e) {
  return state.entities.filter((o) => o.team !== e.team && !o.dead);
}

export function nearestEnemy(state, e, maxDist = Infinity) {
  let best = null, bd = maxDist;
  for (const o of enemiesOf(state, e)) {
    if (o.seen && o.seen[e.team] === false) continue; // im Gebüsch versteckt
    const d = Math.hypot(o.x - e.x, o.z - e.z);
    if (e.status?.blind > 0 && d > BLIND_SIGHT) continue; // in der Staubwolke sieht man nur ganz nah
    if (o.status?.veil > 0 && d > VEIL_SIGHT) continue;    // Schleier/Nachbild: aus der Ferne schwer anzuvisieren
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
