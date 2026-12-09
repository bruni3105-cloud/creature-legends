// Aufbau eines 3v3-Matches auf der Smaragd-Riss-Karte: Teams, Lanes, KI, Dschungel.
import { ARENA } from '../data/config.js';
import { KADER_IDS, CREATURES } from '../data/creatures.js';
import { RARITY_POINTS } from '../data/wave1.js';
import { spawnEntity, recalcStats } from './state.js';
import { setupLane } from './lane.js';
import { setupJungle } from './jungle.js';
import { createAI } from './ai.js';
import { createRiftAI } from './rift-ai.js';
import { setupBridge } from './bridge.js';
import { setupDesert } from './desert.js';
import { setupTemple } from './temple.js';
import { setupArchipel } from './archipel.js';
import { setupFjord } from './fjord.js';
import { setupLava } from './lava.js';
import { GOLD } from '../data/items.js';

export const LANES = ['top', 'mid', 'bot'];
export const LANE_NAMES = { top: 'Top', mid: 'Mid', bot: 'Bot' };

// picks: { me, foe, lane } – me = deine Kreatur (oder null = alles KI), foe = Gegner auf deiner Lane
export function setupRift(state, picks, difficulty = 0.6) {
  setupLane(state);
  setupJungle(state);
  state.rift = true;
  state.xpMul = picks.size === 5 ? 1.8 : 1.6; // 5v5: mehr Kreaturen teilen sich die Erfahrung
  const bridge = !!ARENA.bridge;
  setupLava(state); setupDesert(state); setupTemple(state); setupArchipel(state); setupFjord(state); // Vulkan-Krater
  if (bridge) { state.bridge = true; state.xpMul = picks.size === 5 ? 1.8 : 1.5; setupBridge(state); }
  const used = new Set([picks.me, picks.foe].filter(Boolean));
  // Seltenheits-Punkte (Häufig 1, Selten 2, Episch 3): beide Teams sollen gleich viele haben
  const pts = (id) => RARITY_POINTS[CREATURES[id].rarity] || 1;
  const free = (want = null, left = 1) => {
    let pool = KADER_IDS.filter((id) => !used.has(id));
    if (want !== null) { // passend zum Rest des Teams wählen
      const fit = pool.filter((id) => { const r = want - pts(id); return r >= (left - 1) && r <= (left - 1) * 3; });
      if (fit.length) pool = fit;
      else { const best = Math.min(...pool.map((id) => Math.abs(want / left - pts(id)))); pool = pool.filter((id) => Math.abs(want / left - pts(id)) === best); }
    }
    const id = pool[Math.floor(Math.random() * pool.length)];
    used.add(id);
    return id;
  };
  const myLane = bridge ? 'mid' : picks.lane || 'mid';
  const size = picks.size === 5 ? 5 : 3;
  // 3v3: eine Kreatur pro Lane. 5v5: Top, Mid, zwei auf Bot und eine im Dschungel (wie in LoL)
  // Brücken-Arena: alle auf der einen Lane
  const all = bridge ? Array(size).fill('mid') : size === 5 ? (ARENA.lanes.mid2 ? ['top', 'mid', 'mid2', 'bot', 'jungle'] : ['top', 'mid', 'bot', 'bot', 'jungle']) : [...LANES]; // Glutkrater: zwei Mid-Lanes
  const otherLanes = all.slice(); otherLanes.splice(otherLanes.indexOf(myLane), 1);
  state.teamSize = size;
  // 09.12.: 5 gegen 5 dauerte bis zu 36 Min → Gebäude etwas schwächer (mehr Angreifer pro Turm)
  if (size === 5 && !bridge) for (const u of state.entities) if (u.structure || u.kind === 'nexus') { u.maxHp = Math.round(u.maxHp * 0.85); u.hp = u.maxHp; }
  const team = { blue: [], red: [] };
  const ais = [];
  const add = (id, side, lane, controller) => {
    const e = spawnEntity(state, id, side, controller);
    const k = team[side].length; // nebeneinander am Startpunkt
    const off = (k - (size - 1) / 2) * 1.3 * (side === 'blue' ? 1 : -1);
    e.x = e.px = e.x + off; e.z = e.pz = e.z - off;
    e.lane = lane;
    team[side].push(e);
    if (controller === 'ai') {
      const ai = createRiftAI(createAI(e.id, difficulty), lane, side);
      ai.noRecall = true;
      ais.push(ai);
    }
    return e;
  };
  const me = add(picks.me || free(), 'blue', myLane, picks.me ? 'player' : 'ai');
  for (const l of otherLanes) add(free(), 'blue', l, 'ai');
  let want = team.blue.reduce((n, e) => n + pts(e.creatureId), 0);
  const foe = add(picks.foe || free(want, size), 'red', myLane, 'ai');
  want -= pts(foe.creatureId);
  otherLanes.forEach((l, i) => { const e = add(free(want, otherLanes.length - i), 'red', l, 'ai'); want -= pts(e.creatureId); });
  // Brücken-Arena: alle starten auf Level 3 mit mehr Gold
  if (bridge) for (const e of [...team.blue, ...team.red]) { e.level = 3; recalcStats(e); e.hp = e.maxHp; e.gold = GOLD.start + 900; }
  state.rarityPts = { blue: team.blue.reduce((n, e) => n + pts(e.creatureId), 0), red: team.red.reduce((n, e) => n + pts(e.creatureId), 0) };
  return { me, foe, ais, team };
}

// Kills je Team (für die Anzeige)
export function teamKills(state, side) {
  return state.entities.filter((e) => e.kind === 'creature' && e.team === side).reduce((n, e) => n + e.kills, 0);
}

