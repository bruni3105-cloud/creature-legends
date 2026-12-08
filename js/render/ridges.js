// Felsrücken statt Baum-/Steinreihen (08.12.2026, Wunsch des Nutzers: „Grafik wie LoL“, Punkt 1 „Felsklippen statt Mauern“).
// Die Dschungel-Wände der Klassisch-Karten werden zu erhöhten, moosigen Felskanten (wie in LoL), oben stehen die Bäume.
// Am Spiel ändert sich nichts: Die Hindernisse (Kollision) bleiben genau wie vorher, nur das Aussehen ist neu.
// Reine Zahlen (Punkte, Dreiecke, Farben) – ohne Babylon, damit es sich auch außerhalb des Spiels prüfen lässt.

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
function h3(x, y, z, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise3(x, y, z, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), l = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => h3(xi + i, yi + j, zi + k, s);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const SUN_TO = (() => { const v = [-0.55, 1, -0.3], l = Math.hypot(...v); return v.map((c) => c / l); })();

// Farben je Karte: Fels, Moos/Gras oben, dunkler Fuß
export const RIDGE_LOOK = {
  forest: { rock: ['#948f84', '#a29b8c', '#8a8e94', '#aba08c'], top: '#3d6a32', top2: '#5c8f42', foot: '#4a463e', h: 1.35 },
  temple: { rock: ['#929078', '#a09c82', '#848a78', '#aaa288'], top: '#33602c', top2: '#53863a', foot: '#3e4232', h: 1.4, moss: 0.35 },
  archipel: { rock: ['#90949c', '#9a9ea4', '#868c94', '#a2a09a'], top: '#4a7a40', top2: '#6e9a52', foot: '#444850', h: 1.35 },
  fjord: { rock: ['#7e8a98', '#8a96a4', '#727e8c', '#96a0ac'], top: '#e8f2fa', top2: '#ffffff', foot: '#4a5664', h: 1.4 },
  volcano: { rock: ['#3e383a', '#4a4040', '#36343a', '#524640'], top: '#5a3a2e', top2: '#7a4a32', foot: '#1c1616', h: 1.35, ember: true },
  desert: { rock: ['#b8784c', '#c88a5a', '#a86a42', '#cf9a68'], top: '#e2c090', top2: '#f0d4a6', foot: '#6a4228', h: 2.1 },
};

// Hindernisse der Wände zu Ketten (je eine gerade Wand) zusammenfassen
export function wallChains(obstacles) {
  const pts = obstacles.filter((o) => o.wall && ['tree', 'rock', 'ruinwall', 'canyon', 'pine'].includes(o.kind));
  const n = pts.length, par = pts.map((_, i) => i);
  const find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z) < 1.9) par[find(i)] = find(j);
  const groups = new Map();
  pts.forEach((p, i) => { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(p); });
  const chains = [];
  for (const g of groups.values()) {
    // Richtung der Wand (Hauptachse) → sortieren
    const cx = g.reduce((a, p) => a + p.x, 0) / g.length, cz = g.reduce((a, p) => a + p.z, 0) / g.length;
    let sxx = 0, sxz = 0, szz = 0;
    for (const p of g) { const dx = p.x - cx, dz = p.z - cz; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ax = Math.cos(ang), az = Math.sin(ang);
    g.sort((a, b) => (a.x - cx) * ax + (a.z - cz) * az - ((b.x - cx) * ax + (b.z - cz) * az));
    // doppelte Punkte (gespiegelte Wände) entfernen, bei großen Lücken trennen
    let cur = [];
    for (const p of g) {
      const last = cur[cur.length - 1];
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.3) continue;
      if (last && Math.hypot(p.x - last.x, p.z - last.z) > 2.3) { chains.push(cur); cur = []; }
      cur.push(p);
    }
    if (cur.length) chains.push(cur);
  }
  return chains;
}

// Ein Felsrücken entlang einer Kette. Gibt Geometrie (flach schattiert, wie die Felsen) und eine Höhen-Abfrage zurück.
export function ridgeGeo(chain, look, seed = 1) {
  const L = look, H0 = L.h;
  // Mittellinie: Kette etwas verlängern, alle 0,45 m ein Ring
  const a = chain[0], b = chain[chain.length - 1];
  let dx = b.x - a.x, dz = b.z - a.z; const len0 = Math.hypot(dx, dz) || 1; dx /= len0; dz /= len0;
  const ext = 0.9, total = len0 + ext * 2, step = 0.45, nR = Math.max(3, Math.round(total / step) + 1);
  const nx = -dz, nz = dx; // seitlich
  // Querschnitt (seitlicher Abstand, Höhe) vom linken Fuß über die Kuppe zum rechten Fuß
  const prof = [[-1.6, 0], [-1.42, 0.3], [-1.28, 0.62], [-1.12, 0.9], [-0.92, 1.0], [-0.45, 1.06], [0, 1.09], [0.45, 1.06], [0.92, 1.0], [1.12, 0.9], [1.28, 0.62], [1.42, 0.3], [1.6, 0]];
  const nP = prof.length;
  const P = [];
  for (let i = 0; i < nR; i++) {
    const t = i / (nR - 1), s = -ext + t * total;
    // Enden rund abfallen lassen
    const e = Math.min(s + ext, total - ext - s) / (ext + 0.5);
    const endK = clamp01(e), endS = Math.sqrt(Math.max(0, Math.sin(Math.min(1, endK) * Math.PI / 2)));
    const wob = (noise3(s * 0.28, 7, seed * 3.1, seed + 21) - 0.5) * 0.55; // Kante leicht geschwungen statt schnurgerade
    const cx = a.x + dx * s + nx * wob, cz = a.z + dz * s + nz * wob;
    const hVar = 1 + (noise3(cx * 0.35, 0, cz * 0.35, seed) - 0.5) * 0.45;
    const wVar = 1 + (noise3(cx * 0.5, 3, cz * 0.5, seed + 1) - 0.5) * 0.25;
    const ring = [];
    for (let k = 0; k < nP; k++) {
      const [lat, hy] = prof[k];
      const H = H0 * hVar * endS;
      let x = cx + nx * lat * wVar * (0.55 + 0.45 * endS), z = cz + nz * lat * wVar * (0.55 + 0.45 * endS), y = hy * H;
      // Felsstruktur: Kanten und Bänder (Schichten), am Fuß nicht in den Boden schneiden
      if (y > 0.02) {
        const n1 = noise3(x * 1.3, y * 1.8, z * 1.3, seed + 7) - 0.5, n2 = noise3(x * 3.1, y * 3.1, z * 3.1, seed + 9) - 0.5;
        x += nx * Math.sign(lat) * (n1 * 0.32 + n2 * 0.12); z += nz * Math.sign(lat) * (n1 * 0.32 + n2 * 0.12);
        y += (n2 * 0.12 + n1 * 0.1) * (hy > 0.95 ? 0.6 : 1);
      } else { x += nx * Math.sign(lat) * (noise3(x, 0, z, seed + 5) - 0.5) * 0.3; z += nz * Math.sign(lat) * (noise3(x, 0, z, seed + 5) - 0.5) * 0.3; y = -0.06; }
      ring.push([x, y, z]);
    }
    P.push({ ring, cx, cz, H: H0 * hVar * endS });
  }
  const { pos, nor, col, ind } = meshRings(P, nR, nP, L, seed, H0);
  // Höhe der Kuppe an einer Stelle (für die Bäume oben drauf)
  const topAt = (x, z) => {
    const s = (x - a.x) * dx + (z - a.z) * dz, lat = Math.abs((x - a.x) * nx + (z - a.z) * nz);
    if (s < -ext || s > len0 + ext || lat > 1.0) return 0;
    const i = Math.max(0, Math.min(nR - 1, Math.round((s + ext) / total * (nR - 1))));
    return P[i].H * 1.0;
  };
  return { positions: pos, normals: nor, colors: col, uvs: new Array((pos.length / 3) * 2).fill(0), indices: ind, topAt }; // UVs nur, damit es sich mit den Felsen zusammenfassen lässt
}


// Ringe (Querschnitte) zu flach schattierten, eingefärbten Dreiecken. closed = Ring-Kette schließt sich (Kartenrand)
function meshRings(P, nR, nP, L, seed, H0, closed = false) {
  // Dreiecke (jede Fläche eigene Punkte → flach schattiert, kantiger Fels)
  const pos = [], nor = [], col = [], ind = [];
  const rocks = L.rock.map(rgb), top = rgb(L.top), top2 = rgb(L.top2), foot = rgb(L.foot), ember = rgb('#ff6a2a');
  const tri = (p0, p1, p2, ccx, ccz) => {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    const mx = (p0[0] + p1[0] + p2[0]) / 3, my = (p0[1] + p1[1] + p2[1]) / 3, mz = (p0[2] + p1[2] + p2[2]) / 3;
    if (fx * (mx - ccx) + fy * (my + 0.6) + fz * (mz - ccz) < 0) { fx = -fx; fy = -fy; fz = -fz; [p1, p2] = [p2, p1]; } // nach außen/oben
    const nse = noise3(mx * 0.9, my * 2.2, mz * 0.9, seed + 11);
    let c = rocks[Math.floor(h3(Math.floor(mx * 1.5), Math.floor(my * 3), Math.floor(mz * 1.5), seed) * rocks.length) % rocks.length].map((k) => k * (0.82 + nse * 0.3));
    const band = 0.92 + 0.12 * Math.sin(my * 9 + nse * 3); c = c.map((k) => k * band); // Gesteinsschichten
    const grassT = clamp01((fy - 0.55) * 3.2) * clamp01((my - 0.45 * H0) * 3);
    c = mix(c, mix(top, top2, clamp01(nse * 1.4 - 0.1)), grassT);
    if (L.moss) c = mix(c, top, clamp01((fy - 0.1) * 1.5) * L.moss * clamp01(nse * 2 - 0.4));
    c = mix(c, foot, clamp01(1 - my / 0.5) * 0.55); // dunkler Fuß
    if (L.ember && fy < 0.5) { const em = clamp01((noise3(mx * 2.5, my * 4, mz * 2.5, seed + 13) - 0.72) * 6); c = mix(c, ember, em); }
    const lit = Math.max(0, fx * SUN_TO[0] + fy * SUN_TO[1] + fz * SUN_TO[2]);
    c = mix(c.map((k) => k * (0.86 + 0.14 * lit) * (1 + (1 - lit) * 0.35 * (1 - grassT))), [0.55, 0.58, 0.72], (1 - lit) * 0.14 * (1 - grassT)); // Schattenseite leicht bläulich statt schwarz
    const o = pos.length / 3;
    for (const p of [p0, p1, p2]) { pos.push(p[0], p[1], p[2]); nor.push(fx, fy, fz); col.push(c[0], c[1], c[2], 1); }
    ind.push(o, o + 1, o + 2);
  };
  for (let i = 0; i < nR - 1; i++) for (let k = 0; k < nP - 1; k++) {
    const A = P[i].ring[k], B = P[i].ring[k + 1], C = P[i + 1].ring[k], D = P[i + 1].ring[k + 1];
    const ccx = (P[i].cx + P[i + 1].cx) / 2, ccz = (P[i].cz + P[i + 1].cz) / 2;
    tri(A, C, B, ccx, ccz); tri(B, C, D, ccx, ccz);
  }
  if (closed) for (let k = 0; k < nP - 1; k++) {
    const A = P[nR - 1].ring[k], B = P[nR - 1].ring[k + 1], C = P[0].ring[k], D = P[0].ring[k + 1];
    const ccx = (P[nR - 1].cx + P[0].cx) / 2, ccz = (P[nR - 1].cz + P[0].cz) / 2;
    tri(A, C, B, ccx, ccz); tri(B, C, D, ccx, ccz);
  }
  return { pos, nor, col, ind };
}

// Kartenrand als durchgehender, hoher Felsrücken (08.12.2026) statt einzelner Steinblöcke.
// bp(t, off) = Punkt auf dem Kartenrand (t 0..1 rundherum, off = Abstand nach außen) mit Außen-Richtung (nx, nz).
// Zur Karte hin eine steile Felswand, oben Moos/Schnee/Sand, nach außen ein flacher Abhang in den Wald.
export function borderGeo(bp, perim, look, seed = 99) {
  const H0 = look.h * 1.7, nS = Math.max(24, Math.round(perim / 0.55));
  const prof = [[-0.15, 0], [0.08, 0.3], [0.24, 0.62], [0.42, 0.9], [0.75, 1.0], [1.3, 1.06], [2.1, 1.03], [2.9, 0.86], [3.7, 0.56], [4.5, 0.22], [5.1, 0]];
  // Randpunkte; an Ecken (Richtung springt) Zwischen-Ringe mit sich drehender Richtung → runde Ecke statt Falte
  const S = [];
  for (let i = 0; i < nS; i++) {
    const b = bp(i / nS, 0), prev = S[S.length - 1];
    if (prev && prev.nx * b.nx + prev.nz * b.nz < 0.95) {
      const a0 = Math.atan2(prev.nz, prev.nx); let a1 = Math.atan2(b.nz, b.nx);
      while (a1 - a0 > Math.PI) a1 -= Math.PI * 2; while (a1 - a0 < -Math.PI) a1 += Math.PI * 2;
      const cx = (prev.x + b.x) / 2, cz = (prev.z + b.z) / 2;
      for (let k = 1; k <= 6; k++) { const aa = a0 + (a1 - a0) * (k / 7); S.push({ x: cx, z: cz, nx: Math.cos(aa), nz: Math.sin(aa) }); }
    }
    S.push(b);
  }
  { // Ecke am Übergang Ende → Anfang
    const prev = S[S.length - 1], b = S[0];
    if (prev.nx * b.nx + prev.nz * b.nz < 0.95) {
      const a0 = Math.atan2(prev.nz, prev.nx); let a1 = Math.atan2(b.nz, b.nx);
      while (a1 - a0 > Math.PI) a1 -= Math.PI * 2; while (a1 - a0 < -Math.PI) a1 += Math.PI * 2;
      const cx = (prev.x + b.x) / 2, cz = (prev.z + b.z) / 2;
      for (let k = 1; k <= 6; k++) { const aa = a0 + (a1 - a0) * (k / 7); S.push({ x: cx, z: cz, nx: Math.cos(aa), nz: Math.sin(aa) }); }
    }
  }
  const nR = S.length, nP = prof.length, P = [];
  for (let i = 0; i < nR; i++) {
    const b = S[i], mid = { x: b.x + b.nx * 3.6, z: b.z + b.nz * 3.6 };
    const hVar = 1 + (noise3(b.x * 0.22, 0, b.z * 0.22, seed) - 0.5) * 0.5;
    const ring = [];
    for (let k = 0; k < nP; k++) {
      const [lat, hy] = prof[k], off = 1.05 + lat;
      let x = b.x + b.nx * off, z = b.z + b.nz * off, y = hy * H0 * hVar;
      if (y > 0.02) {
        const n1 = noise3(x * 1.1, y * 1.6, z * 1.1, seed + 7) - 0.5, n2 = noise3(x * 2.8, y * 2.8, z * 2.8, seed + 9) - 0.5;
        x += b.nx * (n1 * 0.4 + n2 * 0.14); z += b.nz * (n1 * 0.4 + n2 * 0.14); y += n2 * 0.14 + n1 * 0.12;
      } else y = -0.06;
      ring.push([x, y, z]);
    }
    P.push({ ring, cx: mid.x, cz: mid.z, H: H0 * hVar });
  }
  const { pos, nor, col, ind } = meshRings(P, nR, nP, look, seed, H0, true);
  return { positions: pos, normals: nor, colors: col, uvs: new Array((pos.length / 3) * 2).fill(0), indices: ind };
}
