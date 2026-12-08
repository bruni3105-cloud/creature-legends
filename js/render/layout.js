// Wo steht was? Plant Felskante, Wald, Büsche, Ruinen, Teiche, Laternen und Feuerschalen –
// für jede Kartenform (runde Arena oder lange Lane). Reine Daten, immer gleich dank festem Zufalls-Startwert.
import { ARENA } from '../data/config.js';
import { edgeDist, boundaryPoint, perimeter } from '../data/maps.js';
import { rng } from './paint.js';

export function buildLayout() {
  const r = rng(42);
  const map = ARENA;
  const W = map.worldSize || 80;
  const L = {
    map, worldSize: W,
    R: map.radius || map.hz,             // nur für alte Stellen, die einen Radius erwarten
    spawns: map.spawns,
    obstacles: map.obstacles,
    structures: map.structures || [],
    brush: map.brush || [],
    ringRocks: [], forest: [], bushes: [], pillars: [], ponds: [], braziers: [], pebbles: [], cliffs: [], lanterns: [],
    // Abstand zum Kartenrand (negativ = innen) und Punkte auf dem Rand
    edge: (x, z) => edgeDist(map, x, z),
    bp: (t, off) => boundaryPoint(map, t, off),
    perim: perimeter(map),
  };
  // zufälliger Punkt innerhalb der Karte (mit Abstand zum Rand)
  L.randInside = (margin = 0, rand = r) => {
    const ext = map.shape === 'rect' ? [map.hx, map.hz] : [map.radius, map.radius];
    for (let i = 0; i < 60; i++) {
      const x = (rand() * 2 - 1) * ext[0], z = (rand() * 2 - 1) * ext[1];
      if (edgeDist(map, x, z) < -margin) return [x, z];
    }
    return [0, 0];
  };
  const lim = W / 2 - 2;
  const inWorld = (x, z) => Math.abs(x) < lim && Math.abs(z) < lim;

  // Hauptweg zwischen den Startfeldern (geschwungen)
  if (map.lanes) {
    L.paths = [...Object.values(map.lanes), ...(map.roads || [])]; // Dschungeltempel: dazu der Ost-West-Weg
    L.path = map.lanes.mid;
  } else if (map.roads) { // Kreatur-Insel: Ring um die Mitte und Wege in jedes Gebiet
    L.paths = map.roads;
    L.path = map.roads[0];
  } else if (map.shape === 'rect') {
    L.path = [];
    for (let x = map.spawns.blue.x; x <= map.spawns.red.x + 0.01; x += 4) L.path.push([x, Math.sin(x * 0.15) * 1.3]);
  } else {
    L.path = [[-13, 0], [-9.5, 1.3], [-6, -0.6], [-3, 0.7], [0, 0], [3, -0.7], [6, 0.6], [9.5, -1.3], [13, 0]];
  }
  L.paths ||= [L.path];
  // Teiche: flach und begehbar (in der Arena fest, sonst aus der Karte)
  if (map.ponds) L.ponds.push(...map.ponds);
  else if (map.shape !== 'rect') L.ponds.push({ x: -1.5, z: 15.6, rx: 2.6, rz: 1.6 }, { x: 1.5, z: -15.6, rx: 2.6, rz: 1.6 });

  // Felskante rundherum: kantige Steinblöcke in 2–3 Reihen, nach außen höher
  const N = Math.round(L.perim / 2.6);
  for (let i = 0; i < N; i++) {
    const rows = r() < 0.55 ? 3 : 2;
    for (let row = 0; row < rows; row++) {
      const t = (i + (row % 2) * 0.5 + (r() - 0.5) * 0.08) / N;
      const p = L.bp(t, 1.55 + row * 1.15 + (r() - 0.5) * 0.3);
      const a = Math.atan2(p.nz, p.nx);
      L.cliffs.push({ x: p.x, z: p.z, a, w: (L.perim / N) * (1.15 + r() * 0.3), d: 1.2 + r() * 0.4, h: 0.8 + row * 0.85 + r() * 0.6 });
    }
  }
  // Ecken der Lane mit großen Blöcken schließen
  if (map.shape === 'rect') for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (let k = 0; k < 3; k++) L.cliffs.push({ x: sx * (map.hx + 1.6 + k * 0.9), z: sz * (map.hz + 1.6 + k * 0.9), a: Math.atan2(sz, sx), w: 2.6, d: 2.2, h: 1.2 + k * 0.8 });
  }
  // einzelne Felsbrocken vor der Kante
  const nRocks = Math.round(L.perim / 7.5);
  for (let i = 0; i < nRocks; i++) { const p = L.bp(r(), 1.0); L.ringRocks.push({ x: p.x, z: p.z, s: 0.5 + r() * 0.45 }); }
  // Laternen am Rand (warmer Lichtschein)
  const nLan = Math.max(8, Math.round(L.perim / 10));
  for (let i = 0; i < nLan; i++) { const p = L.bp((i + 0.5) / nLan, 0.55); L.lanterns.push({ x: p.x, z: p.z }); }
  // Ruinen-Säulen außen
  for (const t of [0.1, 0.35, 0.6, 0.85]) { const p = L.bp(t, 6.2); if (inWorld(p.x, p.z)) L.pillars.push({ x: p.x, z: p.z, h: 1.6 + r() * 2.2, rot: r() * 3 }); }
  // Büsche hinter der Felskante
  const nBush = Math.round(L.perim / 4);
  for (let i = 0; i < nBush; i++) { const p = L.bp(r(), 4.4 + r() * 1.4); if (inWorld(p.x, p.z)) L.bushes.push({ x: p.x, z: p.z, s: 0.7 + r() * 0.6 }); }
  // dichter Tannenwald (wie eine dunkle Wand), dazwischen wenige runde Laubbäume
  const tooClose = (x, z, list, min) => list.some((q) => Math.hypot(q.x - x, q.z - z) < min);
  const want = Math.round(Math.max(150, L.perim) * (map.forestScale || 1));
  let tries = 0;
  while (L.forest.length < want && tries++ < want * 30) {
    const p = L.bp(r(), 4.8 + Math.pow(r(), 0.9) * 16);
    if (!inWorld(p.x, p.z) || L.edge(p.x, p.z) < 4.5) continue;
    if (tooClose(p.x, p.z, L.forest, 1.9) || tooClose(p.x, p.z, L.pillars, 2.2)) continue;
    L.forest.push({ x: p.x, z: p.z, s: 0.85 + r() * 0.6, v: r(), pine: r() < 0.84 });
  }
  // Ecken außerhalb der quadratischen Karte ebenfalls bewalden (dort stehen die Basen)
  if (map.lanes) {
    let n = 0, t2 = 0;
    while (n < 70 && t2++ < 4000) {
      const sx = r() < 0.5 ? -1 : 1, sz = r() < 0.5 ? -1 : 1;
      const x = sx * (map.hx + 4.8 + r() * (lim - map.hx - 4.8)), z = sz * (map.hz + 4.8 + r() * (lim - map.hz - 4.8));
      if (tooClose(x, z, L.forest, 2.1)) continue;
      L.forest.push({ x, z, s: 0.85 + r() * 0.6, v: r(), pine: r() < 0.84 });
      n++;
    }
  }
  // Feuerschalen an den Startfeldern
  for (const k of map.royale ? [] : ['blue', 'red']) {
    const sp = map.spawns[k];
    for (const dz of [-2.6, 2.6]) L.braziers.push({ x: sp.x + (k === 'blue' ? -1.4 : 1.4), z: sp.z + dz });
  }
  // kleine Steine am Rand der Hindernisse
  for (const o of map.obstacles) {
    if (o.kind !== 'rock') continue;
    for (let i = 0; i < 3; i++) { const a = r() * Math.PI * 2, d = o.r * 1.1 + r() * 0.8; L.pebbles.push({ x: o.x + Math.cos(a) * d, z: o.z + Math.sin(a) * d, s: 0.15 + r() * 0.2 }); }
  }
  // Brücken-Arena: zwei Ufer (mit den Basen) und dazwischen eine Steinbrücke über Wasser.
  // Auf dem Wasser steht nichts; Felskante nur an den Enden, Laternen auf dem Geländer.
  if (map.bridge) {
    const SX = map.shoreX, HZ = map.hz + 0.6;
    L.shoreX = SX; L.deckHZ = HZ;
    L.water = (x, z) => Math.abs(x) < SX + 0.3 && Math.abs(z) > HZ - 0.2; // über Wasser (oder am Geländer)
    L.onDeck = (x, z) => Math.abs(x) < SX && Math.abs(z) <= HZ;
    const off = (q) => !(Math.abs(q.x) < SX + 1.5); // nur am Ufer
    L.cliffs = L.cliffs.filter((q) => Math.abs(q.x) > SX + 1.2); // Felskante nur auf den Ufern (an der Brücke ist das Geländer)
    L.ringRocks = L.ringRocks.filter(off); L.bushes = L.bushes.filter(off); L.pillars = [];
    L.forest = L.forest.filter((q) => off(q) && Math.abs(q.x) > SX + 2.5);
    // zusätzlicher Wald auf den Ufern (ober- und unterhalb der Basen)
    let n = 0, t3 = 0;
    while (n < 90 && t3++ < 6000) {
      const sx = r() < 0.5 ? -1 : 1;
      const x = sx * (SX + 3 + r() * (lim - SX - 3)), z = (r() * 2 - 1) * lim;
      if (Math.abs(z) < map.hz + 3.5 && Math.abs(x) < map.hx + 2) continue; // nicht auf den Weg
      if (tooClose(x, z, L.forest, 2.1)) continue;
      L.forest.push({ x, z, s: 0.85 + r() * 0.6, v: r(), pine: r() < 0.8 }); n++;
    }
    L.lanterns = [];
    for (let x = -SX + 4; x <= SX - 4 + 0.01; x += 8) for (const sz of [-1, 1]) L.lanterns.push({ x, z: sz * (HZ + 0.15) });
    // Felsen im Wasser
    L.waterRocks = [];
    for (let i = 0; i < 26; i++) { const x = (r() * 2 - 1) * (SX - 2), z = (r() < 0.5 ? -1 : 1) * (HZ + 3 + r() * 16); L.waterRocks.push({ x, z, s: 0.6 + r() * 1.3 }); }
  }
  // Nichts Festes mitten ins Gebüsch stellen
  const inBrush = (q, pad = 0.4) => L.brush.some((b) => ((q.x - b.x) / (b.rx + pad)) ** 2 + ((q.z - b.z) / (b.rz + pad)) ** 2 < 1);
  for (const k of ['pillars', 'lanterns', 'pebbles', 'braziers', 'ringRocks', 'bushes']) L[k] = L[k].filter((q) => !inBrush(q));
  return L;
}
