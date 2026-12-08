// Kleine Details für den Boden als reine Zahlen (ohne Babylon): Farne, Blattpflanzen,
// Pilze, Baumstümpfe. arena.js macht daraus 3D-Objekte; so lassen sie sich auch einzeln prüfen.

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
function h1(n) { let h = Math.imul(n | 0, 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
const SUN_TO = (() => { const v = [-0.55, 1, -0.3], l = Math.hypot(...v); return v.map((c) => c / l); })();
const lam = (n) => Math.max(0, n[0] * SUN_TO[0] + n[1] * SUN_TO[1] + n[2] * SUN_TO[2]);

export function emptyGeo() { return { positions: [], normals: [], uvs: [], colors: [], indices: [] }; }

function normalsOf(pos, ind, upwards = true) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < ind.length; i += 3) {
    const a = ind[i] * 3, b = ind[i + 1] * 3, c = ind[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (upwards && ny < 0) { nx = -nx; ny = -ny; nz = -nz; } // flache Blätter: Normale immer nach oben
    for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

function finishPart(geo, pos, ind, colorFn, outward = null) {
  let nor = normalsOf(pos, ind, !outward);
  if (outward) { // geschlossene Körper: Normalen nach außen drehen
    const [cx, cy, cz] = outward;
    let s = 0;
    for (let i = 0; i < pos.length; i += 3) s += nor[i] * (pos[i] - cx) + nor[i + 1] * (pos[i + 1] - cy) + nor[i + 2] * (pos[i + 2] - cz);
    if (s < 0) for (let i = 0; i < nor.length; i++) nor[i] = -nor[i];
  }
  const o = geo.positions.length / 3;
  for (let i = 0; i < pos.length / 3; i++) {
    const n = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]];
    const c = colorFn(i, n, pos[i * 3 + 1]);
    geo.positions.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    geo.normals.push(n[0], n[1], n[2]);
    geo.uvs.push(0, 0);
    geo.colors.push(c[0], c[1], c[2], 1);
  }
  for (const i of ind) geo.indices.push(i + o);
}

// Blatt/Wedel als gebogener Streifen. serrate = gezackter Rand (Farn), sonst glatter Blattrand
function leafStrip(geo, x, z, ang, len, width, rise, droop, seg, pal, seed, serrate) {
  const pos = [], ind = [], tval = [];
  const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const along = len * t;
    const y = rise * Math.sin(t * Math.PI * 0.62) - droop * t * t;
    let w = width * Math.sin(Math.min(1, t * 1.15) * Math.PI) * (1 - t * 0.35);
    if (serrate) w *= i % 2 ? 0.55 : 1.15;
    const cx = x + dx * along, cz = z + dz * along;
    const curl = width * 0.25 * Math.sin(t * Math.PI); // Mittelrippe etwas höher → Blatt gewölbt
    pos.push(cx + px * w, y, cz + pz * w);       // links
    pos.push(cx, y + curl, cz);                  // Mitte
    pos.push(cx - px * w, y, cz - pz * w);       // rechts
    tval.push(t, t, t);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 3, b = a + 3;
    ind.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  finishPart(geo, pos, ind, (i, n) => {
    const t = tval[i], mid = i % 3 === 1;
    const k = clamp01(0.15 + t * 0.45 + lam(n) * 0.4 + (mid ? 0.08 : 0) + (h1(seed + i) - 0.5) * 0.08);
    return k < 0.5 ? mix(pal[0], pal[1], k * 2) : mix(pal[1], pal[2], (k - 0.5) * 2);
  });
}

const FERN = [rgb('#173d1e'), rgb('#3f8a35'), rgb('#9fd35a')];
export function fernGeo(geo, x, z, s, seed) {
  const n = 7 + Math.floor(h1(seed) * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + h1(seed + i) * 0.6;
    const len = s * (0.75 + h1(seed * 3 + i) * 0.35);
    leafStrip(geo, x, z, a, len, s * 0.13, s * 0.42, s * 0.32, 10, FERN, seed * 31 + i * 7, true);
  }
}

const BROAD = [rgb('#13361f'), rgb('#2f7a3f'), rgb('#8ccf6a')];
const BROAD_TEAL = [rgb('#0f3130'), rgb('#25705e'), rgb('#7fd0b0')];
export function broadPlantGeo(geo, x, z, s, seed) {
  const n = 5 + Math.floor(h1(seed) * 3), pal = h1(seed + 9) < 0.4 ? BROAD_TEAL : BROAD;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + h1(seed + i) * 0.8;
    const len = s * (0.55 + h1(seed * 5 + i) * 0.3);
    leafStrip(geo, x, z, a, len, s * 0.22, s * 0.5, s * 0.36, 6, pal, seed * 17 + i, false);
  }
}

// Ring-Körper (für Stiele, Hüte, Stümpfe): Profil aus [Radius, Höhe]
function lathe(geo, x, z, profile, seg, colorFn, y0 = 0) {
  const pos = [], ind = [], ring = [];
  profile.forEach(([r, y], j) => {
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      pos.push(x + Math.cos(a) * r, y0 + y, z + Math.sin(a) * r);
      ring.push([j, k]);
    }
  });
  const w = seg + 1;
  for (let j = 0; j < profile.length - 1; j++) for (let k = 0; k < seg; k++) {
    const a = j * w + k, b = (j + 1) * w + k;
    ind.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const midY = y0 + profile.reduce((s2, p) => s2 + p[1], 0) / profile.length;
  finishPart(geo, pos, ind, (i, n, y) => colorFn(ring[i][0], ring[i][1], n, y), [x, midY, z]);
}

const CAPS = [
  [rgb('#7a1d14'), rgb('#d2462c'), rgb('#ff8a5a')],  // rot
  [rgb('#7a4414'), rgb('#d08a2c'), rgb('#ffd27a')],  // orange
];
const GLOW_CAP = [rgb('#0d3b5a'), rgb('#2fa4d8'), rgb('#9ff0ff')];
// Pilzgruppe. glow = leuchtende blaue Pilze (kommen in eine eigene, leuchtende Gruppe)
export function mushroomGeo(geo, x, z, s, seed, glow) {
  const n = 3 + Math.floor(h1(seed) * 3);
  const pal = glow ? GLOW_CAP : CAPS[Math.floor(h1(seed + 1) * CAPS.length)];
  const stem = [rgb('#b9ad94'), rgb('#efe6cf')];
  for (let i = 0; i < n; i++) {
    const a = h1(seed * 7 + i) * Math.PI * 2, d = i === 0 ? 0 : (0.2 + h1(seed * 11 + i) * 0.25) * s;
    const mx = x + Math.cos(a) * d, mz = z + Math.sin(a) * d;
    const sz = 1.6 * s * (i === 0 ? 1 : 0.5 + h1(seed * 13 + i) * 0.4);
    const sh = 0.32 * sz, sr = 0.045 * sz, cr = 0.15 * sz;
    lathe(geo, mx, mz, [[sr * 1.3, 0], [sr, sh * 0.5], [sr * 0.9, sh]], 6, (j, k, n2) => mix(stem[0], stem[1], clamp01(0.6 + lam(n2) * 0.4)));
    lathe(geo, mx, mz, [[cr * 0.3, sh - 0.01], [cr, sh + 0.02 * sz], [cr * 0.92, sh + 0.07 * sz], [cr * 0.6, sh + 0.13 * sz], [0.001, sh + 0.16 * sz]], 10, (j, k, n2) => {
      if (j === 0) return pal[0];
      const spot = !glow && j >= 2 && (k + j * 3) % 4 === 0;
      if (spot) return [0.97, 0.94, 0.86];
      const kk = clamp01(0.25 + lam(n2) * 0.6 + (j >= 3 ? 0.15 : 0));
      return kk < 0.5 ? mix(pal[0], pal[1], kk * 2) : mix(pal[1], pal[2], (kk - 0.5) * 2);
    });
  }
}

// Baumstumpf mit Jahresringen-Farbe oben und Wurzeln
export function stumpGeo(geo, x, z, s, seed) {
  const bark = [rgb('#2e1f15'), rgb('#6d4a31')], wood = [rgb('#8a6440'), rgb('#d9b27a')];
  const r = 0.32 * s, h = (0.35 + h1(seed) * 0.25) * s;
  lathe(geo, x, z, [[r * 1.35, 0], [r * 1.05, h * 0.3], [r, h * 0.85], [r * 0.97, h]], 9, (j, k, n) => mix(bark[0], bark[1], clamp01(0.15 + lam(n) * 0.6 + (k % 3 === 0 ? 0.15 : 0))));
  lathe(geo, x, z, [[r * 0.97, h], [r * 0.6, h + 0.015 * s], [r * 0.3, h + 0.02 * s], [0.001, h + 0.02 * s]], 9, (j) => mix(wood[0], wood[1], j % 2 ? 0.9 : 0.4));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + h1(seed + i);
    const rx = x + Math.cos(a) * r * 1.1, rz = z + Math.sin(a) * r * 1.1;
    lathe(geo, rx + Math.cos(a) * 0.12 * s, rz + Math.sin(a) * 0.12 * s, [[0.09 * s, 0], [0.06 * s, 0.07 * s], [0.001, 0.1 * s]], 5, (j, k, n) => mix(bark[0], bark[1], clamp01(0.2 + lam(n) * 0.6)));
  }
}

// Hohes Gras fürs Versteck-Gebüsch (08.12.2026, wie die Grasbüschel in LoL): ein Büschel = 8 gebogene Halme.
// pal = [Grund, Mitte, Spitze]; h = Höhe; Halme gehen von der Mitte schräg nach außen und biegen sich über.
export function grassTuftGeo(geo, x, z, h, pal, seed) {
  const pos = [], ind = [], uvs = [], col = [], nor = [];
  const nB = 8, segs = 2;
  for (let b = 0; b < nB; b++) {
    const s0 = seed * 13 + b * 7;
    const a = (b / nB) * Math.PI * 2 + (h1(s0) - 0.5) * 0.9;
    const lean = 0.25 + h1(s0 + 1) * 0.45, hh = h * (0.7 + h1(s0 + 2) * 0.45), w = 0.07 + h1(s0 + 3) * 0.05;
    const ox = x + Math.cos(a) * 0.06, oz = z + Math.sin(a) * 0.06;
    const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx;
    const o = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, bend = lean * t * t * hh; // Spitze biegt nach außen über
      const cx = ox + dx * (lean * 0.35 * t * hh + bend * 0.6), cz = oz + dz * (lean * 0.35 * t * hh + bend * 0.6), cy = hh * t * (1 - 0.18 * t * lean);
      const ww = w * (1 - t * 0.92);
      for (const sd of [-1, 1]) {
        pos.push(cx + sx * ww * sd, cy, cz + sz * ww * sd);
        uvs.push(0.5 + sd * 0.05, t * 0.25);
        const n = [dx * 0.45, 0.85, dz * 0.45]; nor.push(...n); // weich nach oben/außen → wirkt flauschig
        const k = clamp01(t * 0.85 + lam(n) * 0.25 + (h1(s0 + 9) - 0.5) * 0.2);
        const c = k < 0.5 ? mix(pal[0], pal[1], k * 2) : mix(pal[1], pal[2], (k - 0.5) * 2);
        col.push(c[0], c[1], c[2], 1);
      }
    }
    for (let i = 0; i < segs; i++) { const p = o + i * 2; ind.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
  }
  const off = geo.positions.length / 3;
  geo.positions.push(...pos); geo.normals.push(...nor); geo.uvs.push(...uvs); geo.colors.push(...col);
  for (const i of ind) geo.indices.push(i + off);
}

// Blumen-Grüppchen (08.12.2026, Punkt 5 „Deko-Gruppen“): dünne Stiele mit kleinen Blüten (5 Blätter + Mitte).
// pals = Liste von Blütenfarben [dunkel, hell]; pro Grüppchen eine Farbe, ein paar weiße dazwischen.
export function flowerGeo(geo, x, z, s, pals, seed) {
  const n = 8 + Math.floor(h1(seed) * 7), pal = pals[Math.floor(h1(seed + 3) * pals.length) % pals.length];
  const stemC = [rgb('#2e5a24'), rgb('#6a9a3a')], mid = rgb('#ffd84a');
  const off = () => geo.positions.length / 3;
  for (let i = 0; i < n; i++) {
    const a = h1(seed * 5 + i) * Math.PI * 2, d = i === 0 ? 0 : (0.1 + h1(seed * 9 + i) * 0.3) * s;
    const fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d, h = (0.07 + h1(seed * 3 + i) * 0.08) * s;
    const lean = (h1(seed * 7 + i) - 0.5) * 0.08 * s, tx = fx + lean, tz = fz + lean * 0.5;
    // Stiel (schmales Band)
    let o = off();
    geo.positions.push(fx - 0.012 * s, 0, fz, fx + 0.012 * s, 0, fz, tx, h, tz);
    for (let k = 0; k < 3; k++) { geo.normals.push(0, 0.5, -0.86); geo.uvs.push(0.5, 0.5); }
    geo.colors.push(...stemC[0], 1, ...stemC[0], 1, ...stemC[1], 1);
    geo.indices.push(o, o + 1, o + 2);
    // Blüte: kleiner, leicht schräger Stern
    const white = h1(seed * 11 + i) < 0.22, c0 = white ? rgb('#d8d4c8') : pal[0], c1 = white ? rgb('#ffffff') : pal[1];
    const R = (0.06 + h1(seed * 13 + i) * 0.04) * s, tilt = 0.25;
    o = off();
    geo.positions.push(tx, h + 0.01 * s, tz); geo.normals.push(0, 1, 0); geo.uvs.push(0.5, 0.5); geo.colors.push(...mid, 1);
    for (let k = 0; k < 10; k++) {
      const aa = (k / 10) * Math.PI * 2 + a, rr = k % 2 ? R * 0.45 : R;
      geo.positions.push(tx + Math.cos(aa) * rr, h + Math.sin(aa) * rr * tilt, tz + Math.sin(aa) * rr);
      geo.normals.push(0, 1, 0); geo.uvs.push(0.5, 0.5);
      const c = k % 2 ? c0 : c1; geo.colors.push(...c, 1);
    }
    for (let k = 0; k < 10; k++) geo.indices.push(o, o + 1 + k, o + 1 + ((k + 1) % 10));
  }
}

// Umgefallener, moosiger Baumstamm mit Ast-Stummel (liegt in Richtung ang)
export function logGeo(geo, x, z, s, ang, seed) {
  const bark = [rgb('#2e1f15'), rgb('#6d4a31')], wood = [rgb('#8a6440'), rgb('#d9b27a')], moss = rgb('#5a8a36');
  const L = (1.4 + h1(seed) * 0.8) * s, R = (0.17 + h1(seed + 1) * 0.06) * s, seg = 9, rings = 6;
  const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx;
  const pos = [], ind = [], ringInfo = [];
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, rr = R * (1 - t * 0.18) * (1 + 0.06 * Math.sin(j * 2.3 + seed));
    const cx = x + dx * (t - 0.5) * L, cz = z + dz * (t - 0.5) * L;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      pos.push(cx + px * Math.cos(a) * rr, R * 0.85 + Math.sin(a) * rr, cz + pz * Math.cos(a) * rr);
      ringInfo.push([j, k, Math.sin(a)]);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) { const a = j * w + k, b = (j + 1) * w + k; ind.push(a, b, a + 1, a + 1, b, b + 1); }
  finishPart(geo, pos, ind, (i, n) => {
    const [, k, up] = ringInfo[i];
    const c = mix(bark[0], bark[1], clamp01(0.2 + lam(n) * 0.55 + (k % 3 === 0 ? 0.12 : 0)));
    return mix(c, moss, clamp01((up - 0.35) * 2.2) * (0.6 + 0.4 * h1(i + seed))); // Moos oben
  }, [x, R * 0.85, z]);
  // Schnittflächen (Holz mit Ringen)
  for (const end of [-0.5, 0.5]) {
    const t = end + 0.5, rr = R * (1 - t * 0.18), cx = x + dx * end * L, cz = z + dz * end * L, o = geo.positions.length / 3;
    geo.positions.push(cx, R * 0.85, cz); geo.normals.push(dx * Math.sign(end), 0, dz * Math.sign(end)); geo.uvs.push(0.5, 0.5); geo.colors.push(...wood[1], 1);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      geo.positions.push(cx + px * Math.cos(a) * rr, R * 0.85 + Math.sin(a) * rr, cz + pz * Math.cos(a) * rr);
      geo.normals.push(dx * Math.sign(end), 0, dz * Math.sign(end)); geo.uvs.push(0.5, 0.5); geo.colors.push(...wood[0], 1);
    }
    for (let k = 0; k < seg; k++) end > 0 ? geo.indices.push(o, o + 1 + k, o + 2 + k) : geo.indices.push(o, o + 2 + k, o + 1 + k);
  }
}
