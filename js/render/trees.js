// Baum-Formen als reine Zahlen (Punkte, Dreiecke, Farben) – ohne Babylon.
// So lassen sie sich auch außerhalb des Spiels prüfen. arena.js macht daraus 3D-Objekte.

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
function h1(n) { let h = Math.imul(n | 0, 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, s) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i * 7 + s * 131) * (1 - u) + h1((i + 1) * 7 + s * 131) * u; }

// Licht kommt von links vorne oben (wie im Spiel) – so sieht man die beleuchtete Seite
const SUN_TO = (() => { const v = [-0.55, 1, -0.3], l = Math.hypot(...v); return v.map((c) => c / l); })();

export const PINE_PALETTES = [
  [rgb('#0b2219'), rgb('#1d5a36'), rgb('#5fae52'), rgb('#a6dd6e')], // Tannengrün
  [rgb('#0b2124'), rgb('#1b5147'), rgb('#4f9e86'), rgb('#9fe0bf')], // Blaugrün
  [rgb('#10291a'), rgb('#27622f'), rgb('#6dab48'), rgb('#b9e07a')], // helles Grün
];
const ramp = (p, k) => (k < 0.4 ? mix(p[0], p[1], k / 0.4) : k < 0.8 ? mix(p[1], p[2], (k - 0.4) / 0.4) : mix(p[2], p[3], (k - 0.8) / 0.2));

export function createGeo() { return { positions: [], normals: [], uvs: [], colors: [], indices: [] }; }

// Normalen selbst berechnen und so drehen, dass sie nach außen zeigen
function computeNormals(pos, ind) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < ind.length; i += 3) {
    const a = ind[i] * 3, b = ind[i + 1] * 3, c = ind[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

function append(geo, part) {
  const o = geo.positions.length / 3;
  geo.positions.push(...part.positions); geo.normals.push(...part.normals); geo.uvs.push(...part.uvs); geo.colors.push(...part.colors);
  for (const i of part.indices) geo.indices.push(i + o);
}

// Eine „Etage“ der Tanne: gewölbter Kegel mit hängenden, gezackten Zweigspitzen
function pineTier(cx, by, cz, R, h, seg, pal, seed, light) {
  // Profil von der Spitze (t=0) bis zum Rand (t=1), danach die Unterseite
  const prof = [0, 0.2, 0.42, 0.62, 0.8, 0.92, 1.0];
  const lobes = Math.max(5, Math.round(R * 4.2)); // Zweigbüschel rund um die Etage
  const pos = [], uv = [], ind = [], meta = [];
  const w = seg + 1, rot = h1(seed) * 6.283;
  prof.forEach((t, ri) => {
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2 + rot;
      const kk = k % seg;
      let rr = R * Math.pow(t, 0.72);
      let yy = h * (1 - t) - h * 0.22 * Math.pow(t, 3);           // nach außen hängend
      if (t >= 0.8) {
        // runde, hängende Zweigbüschel statt Zacken
        const lobe = 0.5 + 0.5 * Math.cos(a * lobes + seed);
        const amt = (t - 0.8) / 0.2;
        const wob = 0.85 + 0.3 * vnoise(kk * 0.9, seed);
        rr *= 1 + (lobe - 0.4) * 0.24 * amt * wob;
        yy -= h * 0.27 * amt * lobe * wob;
      } else if (t > 0) {
        rr *= 0.94 + 0.12 * vnoise(kk * 1.3 + ri * 5, seed + 3);
      }
      pos.push(cx + Math.cos(a) * rr, by + yy, cz + Math.sin(a) * rr);
      uv.push((k / seg) * Math.max(3, Math.round(R * 2.6)), 1 - t * 0.98); // unten am Rand = fransige Spitzen der Textur
      meta.push({ t, tip: t >= 0.92 ? 0.5 + 0.5 * Math.cos(a * lobes + seed) : 0, under: false });
    }
  });
  // Unterseite (dunkel), schließt die Etage nach innen
  for (let k = 0; k <= seg; k++) {
    const a = (k / seg) * Math.PI * 2 + rot;
    pos.push(cx + Math.cos(a) * R * 0.35, by + h * 0.12, cz + Math.sin(a) * R * 0.35);
    uv.push((k / seg) * 3, 0.5);
    meta.push({ t: 1, tip: false, under: true });
  }
  const rings = prof.length + 1;
  for (let i = 0; i < rings - 1; i++) for (let k = 0; k < seg; k++) {
    const a0 = i * w + k, b0 = (i + 1) * w + k;
    ind.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
  }
  let nor = computeNormals(pos, ind);
  // Kontrolle: am Rand muss die Normale nach außen zeigen, sonst Wickelrichtung drehen
  const e = 2 * w * 3; // ein Punkt mitten auf der Oberseite: Normale muss nach oben zeigen
  if (nor[e + 1] < 0) {
    for (let i = 0; i < ind.length; i += 3) { const tt = ind[i + 1]; ind[i + 1] = ind[i + 2]; ind[i + 2] = tt; }
    nor = computeNormals(pos, ind);
  }
  // Spitzen und oberste Ringe: gleiche Normale (weich gewölbt), Spitze zeigt nach oben
  for (let k = 0; k <= seg; k++) { nor[k * 3] = 0; nor[k * 3 + 1] = 1; nor[k * 3 + 2] = 0; }
  const col = [];
  meta.forEach((m, i) => {
    const nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2];
    const lam = Math.max(0, nx * SUN_TO[0] + ny * SUN_TO[1] + nz * SUN_TO[2]);
    let k;
    if (m.under) k = 0.02;
    else k = 0.16 + lam * 0.62 + (1 - m.t) * 0.1 + m.tip * 0.12 + light;
    k += (h1(i * 13 + seed) - 0.5) * 0.08;
    const c = ramp(pal, clamp01(k));
    col.push(c[0], c[1], c[2], 1);
  });
  return { positions: pos, normals: Array.from(nor), uvs: uv, colors: col, indices: ind };
}

// Stamm (einfacher Zylinder, unten breiter)
export function trunkGeo(cx, cz, height, rBottom, rTop, seg = 7, seed = 1) {
  const pos = [], uv = [], ind = [], col = [];
  const dark = rgb('#2c1d14'), lite = rgb('#6a4630');
  for (let j = 0; j <= 2; j++) {
    const t = j / 2, r = rBottom + (rTop - rBottom) * t;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      pos.push(cx + Math.cos(a) * r, height * t - 0.05, cz + Math.sin(a) * r);
      uv.push(k / seg, t);
      const lam = Math.max(0, Math.cos(a) * SUN_TO[0] + Math.sin(a) * SUN_TO[2]);
      const c = mix(dark, lite, clamp01(0.2 + lam * 0.6 + t * 0.2 + (h1(k + seed) - 0.5) * 0.2));
      col.push(c[0], c[1], c[2], 1);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < 2; j++) for (let k = 0; k < seg; k++) { const a0 = j * w + k, b0 = (j + 1) * w + k; ind.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
  let nor = computeNormals(pos, ind);
  if (nor[0] * (pos[0] - cx) + nor[2] * (pos[2] - cz) < 0) {
    for (let i = 0; i < ind.length; i += 3) { const tt = ind[i + 1]; ind[i + 1] = ind[i + 2]; ind[i + 2] = tt; }
    nor = computeNormals(pos, ind);
  }
  return { positions: pos, normals: Array.from(nor), uvs: uv, colors: col, indices: ind };
}

// Ganze Tanne: Stamm + 4–5 Etagen, unten breit, oben schmal
// s = Größe (1 ≈ 4 m hoch), far = vereinfachte Version für den hinteren Wald
export function pineGeo(x, z, s, opts = {}) {
  const seed = opts.seed ?? 1;
  const pal = PINE_PALETTES[opts.pal ?? 0];
  const far = !!opts.far;
  const foliage = createGeo(), bark = createGeo();
  append(bark, trunkGeo(x, z, 1.1 * s, 0.24 * s, 0.13 * s, 7, seed));
  const tiers = far ? 3 : 4, seg = far ? 16 : 24;
  let y = 0.55 * s;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const R = s * (1.85 - f * 1.15);
    const h = s * (1.15 - f * 0.25);
    const jx = (h1(seed * 17 + i) - 0.5) * 0.14 * s, jz = (h1(seed * 29 + i) - 0.5) * 0.14 * s;
    append(foliage, pineTier(x + jx, y, z + jz, R, h, seg, pal, seed * 10 + i, -0.14 + f * 0.22));
    y += h * 0.55;
  }
  return { foliage, bark, height: y + 0.6 * s };
}
