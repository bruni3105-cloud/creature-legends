// Balance-Labor: Die KI kämpft automatisch gegen sich selbst – jede Kreatur gegen jede andere, viele Male.
// Läuft ohne Grafik im Schnelldurchlauf. Ergebnis: Siegquote je Kreatur und wer gegen wen gewinnt.
// Wichtig: Hier wird nur gemessen. Die Spielwerte selbst stehen in creatures.js (BALANCE) und werden dort angepasst.
import { CONFIG, ARENA, setMap } from '../data/config.js';
import { CREATURES, KADER_IDS } from '../data/creatures.js';
import { ELEMENT_TUNING } from '../data/elements.js';
import { createState, spawnEntity } from './state.js';
import { step } from './sim.js';
import { createAI, updateAI } from './ai.js';
import { levelUp } from './progression.js';

export const LAB_LEVELS = [
  { level: 1, label: 'Lv 1', text: 'Grundform' },
  { level: 4, label: 'Lv 4', text: '1. Entwicklung' },
  { level: 9, label: 'Lv 9', text: '2. Entwicklung' },
  { level: 15, label: 'Lv 15', text: '3. Entwicklung' },
];

const DT = 1 / CONFIG.tickRate;

// Ein Duell bis zum ersten Sieg. Nach maxTime Sekunden gewinnt, wer prozentual mehr Leben hat.
export function runDuel(aId, bId, { level = 1, maxTime = 90, difficulty = 0.8, aBlue = true } = {}) {
  const state = createState();
  const a = spawnEntity(state, aId, aBlue ? 'blue' : 'red', 'ai');
  const b = spawnEntity(state, bId, aBlue ? 'red' : 'blue', 'ai');
  for (const e of [a, b]) {
    while (e.level < level) levelUp(state, e);
    e.hp = e.maxHp; e.invulT = 0; e.castLockT = 0;
  }
  state.events.length = 0;
  const aiA = createAI(a.id, difficulty), aiB = createAI(b.id, difficulty);
  aiA.noRecall = aiB.noRecall = true; // im Labor wird bis zum ersten Sieg gekämpft, ohne Heilpause am Startkreis
  while (state.time < maxTime) {
    updateAI(state, aiA, DT);
    updateAI(state, aiB, DT);
    step(state, DT);
    state.events.length = 0;
    if (a.dead || b.dead) break;
  }
  let winner;
  if (a.dead && b.dead) winner = 'draw';
  else if (b.dead) winner = 'a';
  else if (a.dead) winner = 'b';
  else { // Zeit abgelaufen: mehr Leben (in Prozent) gewinnt
    const fa = a.hp / a.maxHp, fb = b.hp / b.maxHp;
    winner = Math.abs(fa - fb) < 0.02 ? 'draw' : (fa > fb ? 'a' : 'b');
  }
  return { winner, time: state.time, timeout: !a.dead && !b.dead };
}

// Testlauf in kleinen Häppchen, damit das Handy dabei nicht einfriert.
// games = Duelle pro Paarung (je zur Hälfte mit vertauschten Startseiten).
export function createLab({ ids = KADER_IDS, games = 20, level = 1, elementScale = ELEMENT_TUNING.game } = {}) {
  const jobs = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    for (let g = 0; g < games; g++) jobs.push([ids[i], ids[j], g % 2 === 0]);
  }
  const res = { ids, games, level, elementScale, wins: {}, played: {}, pair: {}, timeouts: 0, totalTime: 0, duels: 0 };
  for (const id of ids) { res.wins[id] = 0; res.played[id] = 0; res.pair[id] = {}; for (const o of ids) res.pair[id][o] = { w: 0, n: 0 }; }
  let k = 0;

  function record(aId, bId, r) {
    const wa = r.winner === 'a' ? 1 : r.winner === 'draw' ? 0.5 : 0;
    res.wins[aId] += wa; res.wins[bId] += 1 - wa;
    res.played[aId]++; res.played[bId]++;
    res.pair[aId][bId].w += wa; res.pair[aId][bId].n++;
    res.pair[bId][aId].w += 1 - wa; res.pair[bId][aId].n++;
    res.timeouts += r.timeout ? 1 : 0;
    res.totalTime += r.time;
    res.duels++;
  }

  return {
    total: jobs.length,
    get done() { return k; },
    get finished() { return k >= jobs.length; },
    results: res,
    // Rechnet ungefähr „budgetMs“ Millisekunden und gibt dann die Kontrolle zurück
    run(budgetMs = 30) {
      const prevMap = ARENA.id, prevScale = ELEMENT_TUNING.scale;
      setMap('arena');
      ELEMENT_TUNING.scale = elementScale;
      const t0 = performance.now();
      try {
        while (k < jobs.length && performance.now() - t0 < budgetMs) {
          const [a, b, aBlue] = jobs[k++];
          record(a, b, runDuel(a, b, { level, aBlue }));
        }
      } finally {
        ELEMENT_TUNING.scale = prevScale;
        if (prevMap && prevMap !== 'arena') setMap(prevMap);
      }
      return k >= jobs.length;
    },
  };
}

// Auswertung: Siegquote, schwierigstes und leichtestes Duell, Ampelfarbe
export function summarize(res) {
  const rows = res.ids.map((id) => {
    const rate = res.played[id] ? res.wins[id] / res.played[id] : 0;
    const vs = res.ids.filter((o) => o !== id).map((o) => ({ id: o, rate: res.pair[id][o].n ? res.pair[id][o].w / res.pair[id][o].n : 0.5 }));
    vs.sort((x, y) => x.rate - y.rate);
    return { id, name: CREATURES[id].name, element: CREATURES[id].element, role: CREATURES[id].role, rate, worst: vs[0], best: vs[vs.length - 1], light: rate > 0.55 ? 'hot' : rate < 0.45 ? 'cold' : 'ok' };
  }).sort((x, y) => y.rate - x.rate);
  // Wie oft ist ein Duell sehr einseitig (ein Partner gewinnt über 80 %)?
  let lopsided = 0, pairs = 0;
  for (let i = 0; i < res.ids.length; i++) for (let j = i + 1; j < res.ids.length; j++) {
    const p = res.pair[res.ids[i]][res.ids[j]];
    if (!p.n) continue;
    pairs++;
    const r = p.w / p.n;
    if (r > 0.8 || r < 0.2) lopsided++;
  }
  return {
    rows,
    spread: rows.length ? rows[0].rate - rows[rows.length - 1].rate : 0,
    lopsided, pairs,
    avgTime: res.duels ? res.totalTime / res.duels : 0,
    timeoutShare: res.duels ? res.timeouts / res.duels : 0,
  };
}
