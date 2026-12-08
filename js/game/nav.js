// Wegfindung um Hindernisse (Dschungel-Wände): ein grobes Netz aus freien Punkten,
// verbunden, wenn die gerade Strecke frei ist. Dijkstra liefert den nächsten Zwischenpunkt.
import { ARENA } from '../data/config.js';

const STEP = 5;      // Abstand der Netzpunkte (Meter)
const LINK = 8.5;    // so weit dürfen verbundene Punkte auseinanderliegen
let net = null, netId = null;

// Hindernisse für die Wegplanung: Bäume/Felsen – und auf dem Vulkan-Krater die Lava-Becken (KI läuft drumherum)
let blk = null, blkId = null;
function navBlockers() {
  if (blkId !== ARENA.id) { blkId = ARENA.id; blk = [...ARENA.obstacles, ...(ARENA.ponds || []).filter((p) => p.lava).map((p) => ({ x: p.x, z: p.z, r: Math.max(p.rx, p.rz) + 0.3 }))]; }
  return blk;
}

// Ist die gerade Strecke a→b frei? (pad = halbe Körperbreite)
export function clearLine(a, b, pad = 0.6) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
  for (const o of navBlockers()) {
    let t = ((o.x - a.x) * dx + (o.z - a.z) * dz) / l2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + dx * t - o.x, pz = a.z + dz * t - o.z;
    if (px * px + pz * pz < (o.r + pad) ** 2) return false;
  }
  return true;
}

// 08.12.2026: Abkürzungen für die KI – Kristallhöhlen (Wüste/Insel: kurz stillstehen → anderes Ende) und
// Sprungplattformen (Insel: drauflaufen → fliegt zum Ziel). Werden im Wegnetz als gerichtete Kanten eingetragen.
function shortcuts() {
  const out = [];
  for (const c of ARENA.caves || []) { out.push({ a: c.a, b: c.b, cost: 5, link: 'cave' }); out.push({ a: c.b, b: c.a, cost: 5, link: 'cave' }); }
  for (const j of ARENA.jumpPads || []) out.push({ a: { x: j.x, z: j.z }, b: { x: j.tx, z: j.tz }, cost: 4, link: 'pad', id: j.id });
  return out;
}

function build() {
  netId = ARENA.id;
  const ext = ARENA.shape === 'rect' ? ARENA.hx - 1.5 : (ARENA.radius || 18) - 1.5;
  const pts = [];
  for (let x = -ext; x <= ext + 0.01; x += STEP) for (let z = -ext; z <= ext + 0.01; z += STEP) {
    if (ARENA.shape !== 'rect' && Math.hypot(x, z) > ext) continue;
    if (navBlockers().some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1)) continue;
    pts.push({ x, z });
  }
  // Wege der Lanes als zusätzliche Punkte (dort laufen alle entlang)
  for (const lane of Object.values(ARENA.lanes || {})) for (const [x, z] of lane) pts.push({ x, z });
  const sc = shortcuts(), scIdx = [];
  for (const k of sc) { scIdx.push([pts.length, pts.length + 1]); pts.push({ x: k.a.x, z: k.a.z }, { x: k.b.x, z: k.b.z }); }
  const adj = pts.map(() => []);
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const d = Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z);
    if (d <= LINK && clearLine(pts[i], pts[j])) { adj[i].push([j, d]); adj[j].push([i, d]); }
  }
  sc.forEach((k, n) => { const [ia, ib] = scIdx[n]; adj[ia].push([ib, k.cost, k]); });
  net = { pts, adj, hasShortcuts: sc.length > 0 };
}

// Nächster Zwischenpunkt auf dem Weg von „from“ nach „to“ (oder „to“ selbst, wenn frei)
export function nextWaypoint(from, to) {
  if (!net || netId !== ARENA.id) build();
  const direct = clearLine(from, to) ? Math.hypot(to.x - from.x, to.z - from.z) : Infinity;
  if (direct < Infinity && (!net.hasShortcuts || direct < 22)) return to;
  const { pts, adj } = net;
  const n = pts.length;
  const near = (p) => {
    const out = [];
    for (let i = 0; i < n; i++) { const d = Math.hypot(pts[i].x - p.x, pts[i].z - p.z); if (d <= LINK * 1.3 && clearLine(p, pts[i])) out.push([i, d]); }
    return out;
  };
  const starts = near(from), ends = new Map(near(to).map(([i, d]) => [i, d]));
  if (!starts.length || !ends.size) return to;
  // Dijkstra
  const dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), first = new Int32Array(n).fill(-1), done = new Uint8Array(n), link = new Array(n).fill(null);
  for (const [i, d] of starts) { dist[i] = d; first[i] = i; }
  let bestEnd = -1, bestTotal = direct * 0.8; // gerader Weg frei? Dann nur eine deutlich kürzere Abkürzung nehmen
  for (;;) {
    let u = -1, ud = Infinity;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i] < ud) { ud = dist[i]; u = i; }
    if (u < 0 || ud >= bestTotal) break;
    done[u] = 1;
    if (ends.has(u) && ud + ends.get(u) < bestTotal) { bestTotal = ud + ends.get(u); bestEnd = u; }
    for (const [v, w, k] of adj[u]) if (ud + w < dist[v]) { dist[v] = ud + w; prev[v] = u; first[v] = first[u]; link[v] = k || null; }
  }
  if (bestEnd < 0) return to;
  // ersten Punkt des Weges nehmen; ist der schon fast erreicht, den nächsten
  const path = [];
  for (let i = bestEnd; i >= 0; i = prev[i]) path.unshift(i);
  // Abkürzung auf dem Weg? Dann nur bis zu ihrem Eingang planen – dort stehen bleiben (Höhle) bzw. drauflaufen (Plattform)
  const ci = path.findIndex((v, k) => k > 0 && link[v]);
  if (ci > 0) {
    const ent = pts[path[ci - 1]], k = link[path[ci]];
    if (Math.hypot(ent.x - from.x, ent.z - from.z) <= 1.4 || clearLine(from, ent)) return { x: ent.x, z: ent.z, link: k.link, id: k.id };
    path.length = ci; // Weg bis zum Eingang
  }
  // den am weitesten entfernten Wegpunkt nehmen, der schon direkt sichtbar ist (glattere Wege)
  for (let k = path.length - 1; k >= 0; k--) {
    const p = pts[path[k]];
    if (Math.hypot(p.x - from.x, p.z - from.z) > 1.4 && clearLine(from, p)) return p;
  }
  return pts[path[path.length - 1]];
}
