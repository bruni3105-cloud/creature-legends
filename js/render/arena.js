// Die Fantasy-Arena im Wild-Rift-Stil: handgemalter Boden, Gras im Wind, Felsen mit Moos,
// Bäume mit weichen Kronen, Teiche, Ruinen, leuchtende Runen und Feuerschalen.
// Alles wird per Code erzeugt (keine Bilddateien). Felsen und Bäume lassen sich später durch Modelle ersetzen.
import * as P from './paint.js';
import { buildLayout } from './layout.js';
import { islandBiome, caveRockSpots } from '../data/maps.js';
import { makePlugins } from './plugins.js';
import { pineGeo } from './trees.js';
import { emptyGeo, fernGeo, broadPlantGeo, mushroomGeo, stumpGeo, grassTuftGeo, flowerGeo, logGeo } from './props.js';
import { treesReady, buildModelTrees, treeKind } from './model-trees.js';
import { bakeShadows } from './ground-bake.js';
import { wallChains, ridgeGeo, borderGeo, RIDGE_LOOK } from './ridges.js';

const BJ = () => window.BABYLON;
const col = (hex) => BJ().Color3.FromHexString(hex);
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// 3D-Rauschen für unregelmäßige Formen
function h3(x, y, z, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise3(x, y, z, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => h3(xi + i, yi + j, zi + k, s);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

export function createArena(scene, engine, effects, notify = () => {}) {
  const B = BJ();
  const VB = B.VertexBuffer;
  const { SplatPlugin, WindPlugin } = makePlugins(B);
  const L = buildLayout();
  const W = L.worldSize;
  const PF = L.perim / 119; // wie viel länger der Rand ist als in der runden Arena (für Mengen)
  const r = P.rng(4242);
  const noGlow = [];
  const VOLC = L.map.theme === 'volcano'; // Vulkan-Krater: Asche, verkohlte Bäume, Lava statt Wasser
  const FJD = L.map.theme === 'fjord'; // Frostfjord: Schnee, verschneite Tannen, Eis
  const ARC = L.map.theme === 'archipel'; // Sturmarchipel: Inseln mit Nadelwald und grauen Klippen, Seekanäle, Brücken
  const TMP = L.map.theme === 'temple'; // Dschungeltempel: üppiger Wald, moosige Tempelruinen, Tempelplatz in der Mitte
  const DES = L.map.theme === 'desert'; // Kristallwüste: Sand, Sandstein-Canyon, Ruinen, violette Kristalle
  const ISL = L.map.theme === 'island'; // Kreatur-Insel (Battle Royale): sechs Gebiete – Boden, Felsen und Bäume je nach Gebiet
  const bio = (x, z) => (ISL ? islandBiome(x, z) : null);
  // Farbe eines gemalten Bildes umrechnen (für andere Karten-Stimmungen)
  const tint = (cv, fn) => {
    const g = cv && cv.getContext && cv.getContext('2d');
    if (!g) return cv;
    const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const o = fn(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); d[i] = o[0] * 255; d[i + 1] = o[1] * 255; d[i + 2] = o[2] * 255; }
    g.putImageData(im, 0, 0);
    return cv;
  };
  const lum = (r0, g0, b0) => 0.3 * r0 + 0.59 * g0 + 0.11 * b0;
  const ASH = (r0, g0, b0) => { const l = lum(r0, g0, b0); return [0.1 + l * 0.62, 0.085 + l * 0.52, 0.08 + l * 0.46]; };

  // ---------- Himmel, Nebel, Licht ----------
  const fogCol = col(VOLC ? '#3a1f18' : DES ? '#8a6a4a' : TMP ? '#1a3a26' : ARC ? '#26404a' : FJD ? '#6a8098' : '#1e3530');
  scene.clearColor = new B.Color4(fogCol.r, fogCol.g, fogCol.b, 1);
  scene.fogMode = B.Scene.FOGMODE_EXP2;
  scene.fogDensity = VOLC ? 0.0095 : DES ? 0.0065 : FJD ? 0.007 : 0.008;
  scene.fogColor = fogCol;

  const hemi = new B.HemisphericLight('hemi', new B.Vector3(0, 1, 0), scene);
  hemi.intensity = 0.6;
  hemi.diffuse = col(VOLC ? '#ffd6c0' : DES ? '#fff0dc' : ARC ? '#d8ecff' : FJD ? '#eef6ff' : '#cfe2ff');
  hemi.groundColor = col(VOLC ? '#5a2a1c' : DES ? '#9a7048' : FJD ? '#8a9ab4' : '#4b5a3c');
  hemi.specular = B.Color3.Black();
  // Sonne von links vorne → man sieht die beleuchtete Seite von Bäumen und Felsen
  const sun = new B.DirectionalLight('sun', new B.Vector3(0.55, -1, 0.3), scene);
  sun.position = new B.Vector3(-18, 34, -10);
  sun.intensity = 1.2;
  sun.diffuse = col(VOLC ? '#ffcfa0' : DES ? '#fff0cc' : '#fff0d4');
  sun.specular = col('#ffe6bf');
  const rimLight = new B.DirectionalLight('rim', new B.Vector3(-0.5, -0.45, -0.8), scene);
  rimLight.intensity = 0.28;
  rimLight.diffuse = col(VOLC ? '#ff6a3a' : DES ? '#c890ff' : FJD ? '#a8d8ff' : '#86a8ff');
  if (VOLC) rimLight.intensity = 0.45;
  rimLight.specular = B.Color3.Black();

  const shadowGen = new B.ShadowGenerator((matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window) ? 1024 : 2048, sun); // Handy: kleinere Schattenkarte (Speicher)
  shadowGen.bias = 0.0006;
  shadowGen.normalBias = 0.02;
  shadowGen.darkness = 0.12;
  if (engine.webGLVersion >= 2) {
    shadowGen.usePercentageCloserFiltering = true;
    shadowGen.filteringQuality = B.ShadowGenerator.QUALITY_LOW;
  } else {
    shadowGen.usePoissonSampling = true;
  }
  sun.shadowMinZ = 1; sun.shadowMaxZ = 90;
  sun.autoCalcShadowZBounds = true;

  // ---------- Texturen ----------
  const makeTex = (name, cv, { wrap = true, mips = true, alpha = false } = {}) => {
    const t = new B.DynamicTexture(name, cv, scene, mips);
    t.wrapU = t.wrapV = wrap ? B.Texture.WRAP_ADDRESSMODE : B.Texture.CLAMP_ADDRESSMODE;
    t.hasAlpha = alpha;
    t.anisotropicFilteringLevel = 4;
    t.update();
    return t;
  };
  const tiles = { grass: P.paintGrassTile(), dirt: P.paintDirtTile(), stone: P.paintStoneTile() };
  if (VOLC) { // Asche statt Gras, verbrannte Erde, Basalt
    tint(tiles.grass, ASH);
    tint(tiles.dirt, (a, b, c) => { const l = lum(a, b, c); return [0.08 + l * 0.95, 0.05 + l * 0.5, 0.04 + l * 0.38]; });
    tint(tiles.stone, (a, b, c) => { const l = lum(a, b, c); return [0.05 + l * 0.55, 0.05 + l * 0.52, 0.06 + l * 0.55]; });
  }
  if (FJD) { // Schnee statt Gras, festgetretener grauer Schnee auf den Wegen, blaugrauer Stein
    tint(tiles.grass, (a, b, c) => { const l = lum(a, b, c); return [0.74 + l * 0.24, 0.79 + l * 0.2, 0.86 + l * 0.14]; });
    tint(tiles.dirt, (a, b, c) => { const l = lum(a, b, c); return [0.52 + l * 0.38, 0.57 + l * 0.38, 0.64 + l * 0.34]; });
    tint(tiles.stone, (a, b, c) => { const l = lum(a, b, c); return [0.4 + l * 0.48, 0.45 + l * 0.48, 0.52 + l * 0.46]; });
  }
  if (DES) { // Sand statt Gras, festgetretener Ocker-Boden auf den Wegen, heller Sandstein
    tint(tiles.grass, (a, b, c) => { const l = lum(a, b, c); return [0.5 + l * 0.5, 0.38 + l * 0.44, 0.22 + l * 0.32]; });
    tint(tiles.dirt, (a, b, c) => { const l = lum(a, b, c); return [0.42 + l * 0.5, 0.3 + l * 0.42, 0.18 + l * 0.3]; });
    tint(tiles.stone, (a, b, c) => { const l = lum(a, b, c); return [0.42 + l * 0.52, 0.36 + l * 0.48, 0.3 + l * 0.42]; });
  }
  const phone = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  const maps = P.paintArenaMaps(L, W > 120 ? (phone ? 1536 : 2048) : (phone ? 1024 : 1536)); // große Karte: feineres Bodenbild (08.12.: jetzt mit gemalten Wegrändern und eingebrannten Schatten → mehr Auflösung)
  if (VOLC) tint(maps.macro, (a, b, c) => { const l = lum(a, b, c); return [0.2 + l * 0.75, 0.14 + l * 0.6, 0.12 + l * 0.52]; });
  if (FJD) tint(maps.macro, (a, b, c) => { const l = lum(a, b, c); return [0.62 + l * 0.38, 0.68 + l * 0.34, 0.76 + l * 0.28]; });
  if (DES) tint(maps.macro, (a, b, c) => { const l = lum(a, b, c); return [0.42 + l * 0.62, 0.32 + l * 0.52, 0.2 + l * 0.4]; });
  if (ISL) { // Kreatur-Insel: Gras-Kachel neutral grau (nur Struktur), die Farbe kommt pro Gebiet aus dem großen Bodenbild
    const gl = lum(...P.avgColor(tiles.grass)) || 0.4;
    tint(tiles.grass, (a, b, c) => { const l = lum(a, b, c) / gl * 0.62; return [l, l, l * 0.97]; });
    const BC = { forest: [0.36, 0.56, 0.25], temple: [0.2, 0.47, 0.22], archipel: [0.42, 0.58, 0.42], desert: [0.88, 0.71, 0.46], fjord: [0.9, 0.93, 0.98], volcano: [0.36, 0.28, 0.26], cliffs: [0.46, 0.52, 0.44], crystal: [0.36, 0.42, 0.42], swamp: [0.27, 0.36, 0.2], factory: [0.46, 0.42, 0.36], harbor: [0.62, 0.6, 0.52] };
    const N = 96, half = W / 2, grid = new Float32Array(N * N * 3);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { // weiche Übergänge: Farbe über ein paar Meter mitteln
      const x = (i + 0.5) / N * W - half, z = half - (j + 0.5) / N * W, acc = [0, 0, 0];
      for (const dx of [-3.5, 0, 3.5]) for (const dz of [-3.5, 0, 3.5]) { const c = BC[islandBiome(x + dx, z + dz)]; acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; }
      grid.set(acc.map((v) => v / 9), (j * N + i) * 3);
    }
    const g = maps.macro.getContext('2d'), w = maps.macro.width, h = maps.macro.height, im = g.getImageData(0, 0, w, h), d = im.data;
    let ml = 0; for (let k = 0; k < d.length; k += 64) ml += lum(d[k], d[k + 1], d[k + 2]) / 255; ml /= d.length / 64;
    for (let y = 0; y < h; y++) {
      const gy = Math.min(N - 1.001, Math.max(0, y / h * N - 0.5)), j0 = Math.floor(gy), fy = gy - j0;
      for (let x = 0; x < w; x++) {
        const gx = Math.min(N - 1.001, Math.max(0, x / w * N - 0.5)), i0 = Math.floor(gx), fx = gx - i0;
        const k = (y * w + x) * 4, f = Math.min(1.4, Math.max(0.6, lum(d[k], d[k + 1], d[k + 2]) / 255 / (ml || 0.5))) * 1.008 * 255;
        for (let ch = 0; ch < 3; ch++) {
          const a = grid[(j0 * N + i0) * 3 + ch], b = grid[(j0 * N + i0 + 1) * 3 + ch], c = grid[((j0 + 1) * N + i0) * 3 + ch], e = grid[((j0 + 1) * N + i0 + 1) * 3 + ch];
          d[k + ch] = Math.min(255, ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy) * f);
        }
      }
    }
    g.putImageData(im, 0, 0);
  }

  // ---------- Boden ----------
  const ground = B.MeshBuilder.CreateGround('ground', { width: W, height: W, subdivisions: 2 }, scene);
  ground.receiveShadows = true;
  ground.isPickable = true;
  noGlow.push(ground);
  const macroTex = makeTex('macroTex', maps.macro, { wrap: false });
  const splatTex = makeTex('splatTex', maps.splat, { wrap: false });
  const gm = new B.StandardMaterial('groundMat', scene);
  gm.diffuseTexture = macroTex;
  gm.specularColor = B.Color3.Black();
  let splat = null;
  const groundParts = []; // Brücken-Arena: Ufer-Stücke mit demselben Boden-Material
  const useFallbackGround = (why) => {
    if (ground.material && ground.material.name === 'groundFallback') return;
    console.warn('Boden-Shader nicht verfügbar:', why);
    const avg = { grass: P.avgColor(tiles.grass), dirt: P.avgColor(tiles.dirt), stone: P.avgColor(tiles.stone) };
    const fm = new B.StandardMaterial('groundFallback', scene);
    fm.diffuseTexture = makeTex('groundFallbackTex', P.compositeFallback(maps, avg), { wrap: false });
    fm.specularColor = B.Color3.Black();
    ground.material = fm;
    for (const gp of groundParts) gp.material = fm;
    notify('Einfacher Boden aktiv (Boden-Shader auf diesem Gerät nicht möglich)');
  };
  try {
    splat = new SplatPlugin(gm, {
      splat: splatTex,
      grass: makeTex('grassTile', tiles.grass),
      dirt: makeTex('dirtTile', tiles.dirt),
      stone: makeTex('stoneTile', tiles.stone),
      cloud: makeTex('cloudTex', P.paintCloud()),
      tiles: [W / 4.2, W / 5, W / 3.6, 1.6],
    });
    gm.onError = (effect, errors) => useFallbackGround(errors);
    ground.material = gm;
  } catch (e) {
    useFallbackGround(e.message);
  }

  // ---------- Formen-Werkzeuge ----------
  const groups = {};
  const put = (key, mesh) => { (groups[key] ||= []).push(mesh); };
  let seedN = 1;
  const displace = (m, amp, freq) => {
    const pos = m.getVerticesData(VB.PositionKind);
    const s = seedN++;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const n = noise3(x * freq + s * 7.1, y * freq, z * freq, s) * 0.7 + noise3(x * freq * 2.3, y * freq * 2.3, z * freq * 2.3, s + 9) * 0.3;
      const d = 1 + (n - 0.5) * 2 * amp;
      pos[i] = x * d; pos[i + 1] = y * d; pos[i + 2] = z * d;
    }
    m.setVerticesData(VB.PositionKind, pos);
    const nrm = [];
    B.VertexData.ComputeNormals(pos, m.getIndices(), nrm);
    m.setVerticesData(VB.NormalKind, nrm);
  };
  const colorize = (m, fn) => {
    const pos = m.getVerticesData(VB.PositionKind), nor = m.getVerticesData(VB.NormalKind);
    const n = pos.length / 3, out = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const c = fn(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]);
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 1;
    }
    m.setVerticesData(VB.ColorKind, out);
  };
  const finish = (m, { x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0 } = {}) => {
    m.scaling.set(sx, sy, sz); m.rotation.set(rx, ry, rz); m.position.set(x, y, z);
    m.bakeCurrentTransformIntoVertices();
  };

  // ---------- Felsen ----------
  const ROCK_TONES = (VOLC ? ['#4a4448', '#3e3a3e', '#57504c', '#45403f', '#5a4a44'] : DES ? ['#c49a6c', '#b48a5e', '#d0a878', '#a87c54', '#bf9468'] : FJD ? ['#8a96a6', '#7c8898', '#9aa6b4', '#86909e', '#a0aab8'] : ['#9a958a', '#8d8b86', '#a39a88', '#8a8f96', '#9c9180']).map(rgb);
  const MOSS = rgb(VOLC ? '#8a4a2a' : DES ? '#e2c898' : FJD ? '#f4f8ff' : '#5e9440'), MOSS_DARK = rgb(VOLC ? '#3a2420' : DES ? '#a07850' : FJD ? '#c8d6e6' : '#3f6e33'); // Frostfjord: Schneehauben // Wüste: Sandstaub statt Moos // Vulkan: Glut-Kruste statt Moos
  const ROCK_BIO = ISL ? { volcano: ['#4a4448', '#3e3a3e', '#57504c', '#45403f'], desert: ['#c49a6c', '#b48a5e', '#d0a878', '#a87c54'], fjord: ['#8a96a6', '#7c8898', '#9aa6b4', '#a0aab8'] } : {};
  const MOSS_BIO = { volcano: ['#8a4a2a', '#3a2420'], desert: ['#e2c898', '#a07850'], fjord: ['#f4f8ff', '#c8d6e6'] };
  for (const k in ROCK_BIO) ROCK_BIO[k] = ROCK_BIO[k].map(rgb);
  for (const k in MOSS_BIO) MOSS_BIO[k] = MOSS_BIO[k].map(rgb);
  const rock = (x, z, s, opts = {}) => {
    const bb = bio(x, z), tones = ROCK_BIO[bb] || ROCK_TONES, MO = MOSS_BIO[bb] && ISL ? MOSS_BIO[bb][0] : MOSS, MOD = MOSS_BIO[bb] && ISL ? MOSS_BIO[bb][1] : MOSS_DARK;
    const m = B.MeshBuilder.CreateIcoSphere('rock', { radius: 1, subdivisions: opts.small ? 1 : 2 }, scene);
    displace(m, opts.small ? 0.18 : 0.26, 1.5);
    const hs = opts.fit ? () => 0.92 + r() * 0.08 : () => 1 + r() * 0.35; // fit: nicht breiter als das Hindernis (08.12.)
    finish(m, { x, y: s * (opts.sink ?? 0.28), z, sx: s * hs(), sy: s * (opts.flat ?? (0.62 + r() * 0.45)), sz: s * hs(), rx: (r() - 0.5) * 0.4, ry: r() * 6.3, rz: (r() - 0.5) * 0.4 });
    m.convertToFlatShadedMesh();
    const tone = tones[Math.floor(r() * tones.length)];
    const mossy = opts.moss ?? 0.85;
    colorize(m, (px, py, pz, nx, ny) => {
      const nse = noise3(px * 1.4, py * 1.4, pz * 1.4, 5);
      let c = tone.map((k) => k * (0.82 + nse * 0.3));
      const mo = sstep(0.42, 0.75, ny + (nse - 0.5) * 0.5) * mossy;
      c = mix(c, mix(MOD, MO, nse), mo);
      const ao = clamp01(py / (s * 0.9));
      return c.map((k) => k * (0.48 + 0.52 * ao));
    });
    put(opts.group || 'rock', m);
  };

  // ---------- Bäume & Büsche ----------
  const TREE_PAL = DES ? [
    [rgb('#4a4a1e'), rgb('#7a7a32'), rgb('#bdb860')],  // dürres Olivgrün
    [rgb('#5a4a22'), rgb('#9a7a3a'), rgb('#d8b870')],  // trocken
    [rgb('#3a4a2a'), rgb('#6a8a4a'), rgb('#a8c070')],  // Akazie
  ] : VOLC ? [
    [rgb('#2a1a16'), rgb('#5a2e20'), rgb('#c0582a')],  // verkohlt mit Glut
    [rgb('#221c1c'), rgb('#4a3a36'), rgb('#8a6a58')],  // Asche
    [rgb('#3a1a10'), rgb('#a8401a'), rgb('#ffb04a')],  // glühend
  ] : [
    [rgb('#1b4228'), rgb('#3b873b'), rgb('#a8d85e')],  // sattes Grün
    [rgb('#163d38'), rgb('#2e7d62'), rgb('#90d8a4')],  // Blaugrün
    [rgb('#4a3a16'), rgb('#a8872a'), rgb('#f2d36e')],  // Goldbaum
  ];
  const TREE_BIO = {
    volcano: [[rgb('#2a1a16'), rgb('#5a2e20'), rgb('#c0582a')], [rgb('#221c1c'), rgb('#4a3a36'), rgb('#8a6a58')], [rgb('#3a1a10'), rgb('#a8401a'), rgb('#ffb04a')]],
    desert: [[rgb('#4a4a1e'), rgb('#7a7a32'), rgb('#bdb860')], [rgb('#5a4a22'), rgb('#9a7a3a'), rgb('#d8b870')], [rgb('#3a4a2a'), rgb('#6a8a4a'), rgb('#a8c070')]],
    fjord: [[rgb('#1a3a3a'), rgb('#4a7a7a'), rgb('#e8f6ff')], [rgb('#1a3a3a'), rgb('#5a8a8a'), rgb('#f4fbff')], [rgb('#2a4a4a'), rgb('#6a9a9a'), rgb('#ffffff')]],
    crystal: [[rgb('#241a46'), rgb('#5a42a8'), rgb('#c8a8ff')], [rgb('#1a2a4a'), rgb('#3a6ab0'), rgb('#a8d8ff')], [rgb('#2a1a46'), rgb('#7a4ab8'), rgb('#e8c8ff')]],
    swamp: [[rgb('#1f2a14'), rgb('#4a5a2a'), rgb('#8a9a4a')], [rgb('#1a2618'), rgb('#3a5030'), rgb('#7a9058')], [rgb('#2a2a16'), rgb('#5a5a2a'), rgb('#9a9450')]],
    temple: [[rgb('#0f3a1c'), rgb('#2a7a32'), rgb('#8ad04a')], [rgb('#123a30'), rgb('#2a7a58'), rgb('#80d09a')], [rgb('#1b4228'), rgb('#3b873b'), rgb('#a8d85e')]],
  };
  const BARK = VOLC ? [rgb('#1a1414'), rgb('#3a2a24')] : DES ? [rgb('#5a4030'), rgb('#8a6a4a')] : [rgb('#3e281b'), rgb('#6f4b31')];
  const SUN_TO = [-0.55, 1, -0.3];
  const ramp = (pal, k) => (k < 0.5 ? mix(pal[0], pal[1], k * 2) : mix(pal[1], pal[2], (k - 0.5) * 2));
  const barkColor = (s) => (px, py, pz) => {
    const st = noise3(px * 6, py * 0.8, pz * 6, 3);
    return mix(BARK[0], BARK[1], clamp01(st * 0.8 + py / (2.5 * s) * 0.4)).map((k) => k * (0.75 + 0.25 * clamp01(py / 1.2)));
  };
  const foliage = (cx, cy, cz, rad, pal, sub, group, sx = 1, sy = 0.86) => {
    const m = B.MeshBuilder.CreateIcoSphere('leaf', { radius: rad, subdivisions: sub }, scene);
    displace(m, 0.2, 1.8 / rad);
    finish(m, { x: cx, y: cy, z: cz, sx, sy, sz: sx, ry: r() * 6.3 });
    const uvs = m.getVerticesData(VB.UVKind);
    for (let i = 0; i < uvs.length; i++) uvs[i] *= 2.6 * rad;
    m.setVerticesData(VB.UVKind, uvs);
    const bottom = cy - rad * sy, height = rad * sy * 2;
    colorize(m, (px, py, pz, nx, ny, nz) => {
      const t = clamp01((py - bottom) / height);
      const sunT = Math.max(0, nx * SUN_TO[0] + ny * SUN_TO[1] + nz * SUN_TO[2]) / 1.5;
      const leaf = noise3(px * 2.4, py * 2.4, pz * 2.4, 11);
      return ramp(pal, clamp01(0.08 + t * 0.42 + sunT * 0.42 + (leaf - 0.5) * 0.4));
    });
    put(group, m);
  };
  // Gestufte Tanne (Form kommt aus trees.js)
  const geoMesh = (geo, name) => {
    const m = new B.Mesh(name, scene);
    const vd = new B.VertexData();
    vd.positions = geo.positions; vd.normals = geo.normals; vd.uvs = geo.uvs; vd.colors = geo.colors; vd.indices = geo.indices;
    vd.applyToMesh(m);
    return m;
  };
  const VOLC0 = VOLC, FJD0 = FJD, DES0 = DES;
  const pine = (x, z, s, v, far) => {
    const g = pineGeo(x, z, s, { seed: seedN++, pal: v < 0.55 ? 0 : v < 0.8 ? 1 : 2, far });
    const bb = bio(x, z), VOLC = VOLC0 || bb === 'volcano', FJD = FJD0 || bb === 'fjord', DES = DES0 || bb === 'desert';
    if (VOLC) { // Nadeln verkohlt: dunkle Asche mit glühenden Spitzen
      const c = g.foliage.colors;
      for (let i = 0; i < c.length; i += 4) { const l = lum(c[i], c[i + 1], c[i + 2]); const hot = Math.max(0, l - 0.45) * 2.2; c[i] = 0.1 + l * 0.35 + hot * 0.9; c[i + 1] = 0.08 + l * 0.25 + hot * 0.35; c[i + 2] = 0.07 + l * 0.2 + hot * 0.08; }
      const b = g.bark.colors;
      for (let i = 0; i < b.length; i += 4) { const l = lum(b[i], b[i + 1], b[i + 2]); b[i] = 0.06 + l * 0.5; b[i + 1] = 0.05 + l * 0.4; b[i + 2] = 0.05 + l * 0.38; }
    }
    if (FJD) { // verschneite Tannen: dunkles Grün, die hellen (oberen/sonnigen) Stellen werden zu Schnee
      const c = g.foliage.colors;
      for (let i = 0; i < c.length; i += 4) { const l = lum(c[i], c[i + 1], c[i + 2]); const sn = Math.max(0, l - 0.5) * 2.4; c[i] = 0.08 + l * 0.2 + sn * 0.85; c[i + 1] = 0.2 + l * 0.3 + sn * 0.7; c[i + 2] = 0.18 + l * 0.28 + sn * 0.75; }
    }
    if (DES) { // dürre Nadeln: oliv-gelb
      const c = g.foliage.colors;
      for (let i = 0; i < c.length; i += 4) { const l = lum(c[i], c[i + 1], c[i + 2]); c[i] = 0.2 + l * 0.75; c[i + 1] = 0.2 + l * 0.65; c[i + 2] = 0.06 + l * 0.3; }
    }
    put(far ? 'barkFar' : 'bark', geoMesh(g.bark, 'trunk'));
    put(far ? 'foliageFar' : 'foliage', geoMesh(g.foliage, 'pine'));
  };
  // Baum-Modelle (models/trees, je nach Karte bzw. Insel-Gebiet), unten gesammelt aufgestellt. Fehlen sie → alte Bäume
  const modelTrees = treesReady(L.map) ? [] : null;
  const tree = (x, z, s, v, far, isPine, wall = false, y = 0) => {
    if (modelTrees) { modelTrees.push({ x, z, y, s, far, wall, kind: treeKind(L.map, ISL ? bio(x, z) : null) }); return; }
    if (isPine) { pine(x, z, s, v, far); return; }
    const TP = ISL ? (TREE_BIO[bio(x, z)] || TREE_PAL) : TREE_PAL;
    const pal = v < 0.72 ? TP[0] : v < 0.88 ? TP[1] : TP[2];
    const lean = (r() - 0.5) * 0.12;
    const trunk = B.MeshBuilder.CreateCylinder('trunk', { height: 2.5 * s, diameterTop: 0.26 * s, diameterBottom: 0.5 * s, tessellation: 8, subdivisions: 2 }, scene);
    finish(trunk, { x, y: 1.2 * s, z, rz: lean });
    colorize(trunk, barkColor(s));
    put(far ? 'barkFar' : 'bark', trunk);
    if (!far) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + r();
        const root = B.MeshBuilder.CreateIcoSphere('root', { radius: 0.22 * s, subdivisions: 1 }, scene);
        finish(root, { x: x + Math.cos(a) * 0.28 * s, y: 0.05, z: z + Math.sin(a) * 0.28 * s, sx: 2.1, sy: 0.55, sz: 0.8, ry: -a });
        colorize(root, barkColor(s));
        put('bark', root);
      }
    }
    const top = 2.6 * s, sub = far ? 1 : 2, grp = 'broad';
    foliage(x + lean * -2, top + 0.35 * s, z, 1.3 * s, pal, sub, grp);
    const n = far ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.8;
      foliage(x + Math.cos(a) * 0.85 * s, top - 0.15 * s + r() * 0.5 * s, z + Math.sin(a) * 0.85 * s, (0.75 + r() * 0.3) * s, pal, sub, grp);
    }
  };
  const bush = (x, z, s) => {
    const pal = VOLC ? [rgb('#2a1a16'), rgb('#5a3024'), rgb('#b0602e')] : FJD ? [rgb('#1a3a3a'), rgb('#4a7a7a'), rgb('#e8f6ff')] : DES ? [rgb('#4a4a1e'), rgb('#8a8a36'), rgb('#d0c870')] : [rgb('#1a3f26'), rgb('#36803a'), rgb('#9bd05a')];
    for (let i = 0; i < 3; i++) {
      const a = r() * 6.3;
      foliage(x + Math.cos(a) * 0.4 * s, 0.35 * s, z + Math.sin(a) * 0.4 * s, (0.5 + r() * 0.25) * s, pal, 1, 'broad', 1.15, 0.75);
    }
  };

  // ---------- Steinbauten ----------
  const STONE = rgb(VOLC ? '#6a605a' : DES ? '#dcc4a0' : TMP ? '#a8a68e' : FJD ? '#b8c4d2' : '#b3a994');
  const stoneColor = (h) => (px, py, pz, nx, ny) => {
    const nse = noise3(px * 2, py * 2, pz * 2, 21);
    let c = STONE.map((k) => k * (0.8 + nse * 0.28));
    c = mix(c, MOSS, sstep(0.5, 0.85, ny + (nse - 0.5) * 0.4) * 0.8);
    return c.map((k) => k * (0.6 + 0.4 * clamp01(py / Math.max(0.6, h * 0.5))));
  };
  const pillar = (p) => {
    const base = B.MeshBuilder.CreateBox('pbase', { width: 1.3, height: 0.4, depth: 1.3 }, scene);
    finish(base, { x: p.x, y: 0.2, z: p.z, ry: p.rot });
    base.convertToFlatShadedMesh();
    colorize(base, stoneColor(0.4)); put('prop', base);
    const col1 = B.MeshBuilder.CreateCylinder('pcol', { height: p.h, diameterTop: 0.7, diameterBottom: 0.85, tessellation: 9 }, scene);
    finish(col1, { x: p.x, y: 0.4 + p.h / 2, z: p.z, rz: (r() - 0.5) * 0.08 });
    col1.convertToFlatShadedMesh();
    colorize(col1, stoneColor(p.h)); put('prop', col1);
    // umgestürztes Stück daneben
    const a = p.rot;
    const fallen = B.MeshBuilder.CreateCylinder('pfall', { height: 1.3, diameter: 0.72, tessellation: 9 }, scene);
    finish(fallen, { x: p.x + Math.cos(a) * 1.5, y: 0.3, z: p.z + Math.sin(a) * 1.5, rz: Math.PI / 2, ry: a + 0.6 });
    fallen.convertToFlatShadedMesh();
    colorize(fallen, stoneColor(0.6)); put('prop', fallen);
  };
  const brazier = (b) => {
    const foot = B.MeshBuilder.CreateCylinder('bfoot', { height: 1.0, diameterTop: 0.45, diameterBottom: 0.75, tessellation: 8 }, scene);
    finish(foot, { x: b.x, y: 0.5, z: b.z });
    foot.convertToFlatShadedMesh();
    colorize(foot, (px, py, pz, nx, ny) => mix(rgb('#5a5560'), rgb('#7d7684'), clamp01(py)).map((k) => k * (0.85 + ny * 0.15)));
    put('prop', foot);
    const bowl = B.MeshBuilder.CreateCylinder('bbowl', { height: 0.32, diameterTop: 1.0, diameterBottom: 0.5, tessellation: 10 }, scene);
    finish(bowl, { x: b.x, y: 1.15, z: b.z });
    bowl.convertToFlatShadedMesh();
    colorize(bowl, () => rgb('#6e6676'));
    put('prop', bowl);
  };

  // ---------- Felskante aus kantigen Blöcken ----------
  const CLIFF = (VOLC ? ['#3e383a', '#4a4040', '#36343a', '#524640'] : DES ? ['#b8784c', '#c88a5a', '#a86a42', '#cf9a68'] : FJD ? ['#8a96a4', '#7e8a98', '#96a2b0', '#8690a0'] : ['#8d8a86', '#958e80', '#82868e', '#9a927f']).map(rgb), CLIFF_TOP = rgb(VOLC ? '#5a2a1c' : DES ? '#e2c090' : FJD ? '#f2f8ff' : '#4d8a3a');
  const cliff = (q) => {
    const m = B.MeshBuilder.CreateBox('cliff', { width: q.w, height: q.h, depth: q.d }, scene);
    // Ecken leicht verschieben (gleiche Ecke = gleicher Versatz), damit es wie behauener Fels wirkt
    const pos = m.getVerticesData(VB.PositionKind), key = new Map();
    for (let i = 0; i < pos.length; i += 3) {
      const id = pos[i].toFixed(3) + pos[i + 1].toFixed(3) + pos[i + 2].toFixed(3);
      if (!key.has(id)) key.set(id, [(r() - 0.5) * 0.3, (r() - 0.5) * 0.25, (r() - 0.5) * 0.3]);
      const o = key.get(id);
      pos[i] += o[0]; pos[i + 1] += pos[i + 1] > 0 ? o[1] : 0; pos[i + 2] += o[2];
    }
    m.setVerticesData(VB.PositionKind, pos);
    finish(m, { x: q.x, y: q.h / 2 - 0.08, z: q.z, ry: Math.PI / 2 - q.a, rx: (r() - 0.5) * 0.06, rz: (r() - 0.5) * 0.08 });
    m.convertToFlatShadedMesh();
    const tone = CLIFF[Math.floor(r() * CLIFF.length)];
    const top = q.h;
    colorize(m, (px, py, pz, nx, ny) => {
      const nse = noise3(px * 1.3, py * 2.5, pz * 1.3, 17);
      let c = tone.map((k) => k * (0.8 + nse * 0.3));
      c = mix(c, mix(MOSS_DARK, CLIFF_TOP, nse), sstep(0.55, 0.85, ny) * 0.95);
      c = mix(c, MOSS_DARK, sstep(top - 0.35, top, py) * (1 - Math.abs(ny)) * 0.6); // Moos hängt über die Kante
      return c.map((k) => k * (0.5 + 0.5 * clamp01(py / Math.max(0.8, top * 0.7))));
    });
    put('rock', m);
  };

  // ---------- Laternen ----------
  const lanternHeads = [];
  const lantern = (q) => {
    const post = B.MeshBuilder.CreateBox('lpost', { width: 0.16, height: 1.25, depth: 0.16 }, scene);
    finish(post, { x: q.x, y: 0.62, z: q.z });
    post.convertToFlatShadedMesh();
    colorize(post, (px, py) => mix(rgb('#2f241c'), rgb('#5a4330'), clamp01(py / 1.2)));
    put('prop', post);
    const cap = B.MeshBuilder.CreateCylinder('lcap', { height: 0.16, diameterTop: 0.05, diameterBottom: 0.5, tessellation: 4 }, scene);
    finish(cap, { x: q.x, y: 1.58, z: q.z, ry: Math.PI / 4 });
    cap.convertToFlatShadedMesh();
    colorize(cap, () => rgb('#3a2c22'));
    put('prop', cap);
    const head = B.MeshBuilder.CreateBox('lhead', { width: 0.3, height: 0.32, depth: 0.3 }, scene);
    finish(head, { x: q.x, y: 1.36, z: q.z, ry: Math.PI / 4 });
    lanternHeads.push(head);
  };

  // ---------- Kristalle ----------
  const crystalEmitters = [];
  const crystal = (x, z) => {
    for (let i = 0; i < 7; i++) {
      const m = B.MeshBuilder.CreatePolyhedron('cr', { type: 1, size: 0.35 + r() * 0.25 }, scene);
      const a = r() * Math.PI * 2, d = i === 0 ? 0 : 0.35 + r() * 0.4;
      finish(m, { x: x + Math.cos(a) * d, y: 0.6 + r() * 0.3 - (i ? 0.2 : 0), z: z + Math.sin(a) * d, sx: 0.6, sy: (i ? 1.6 : 2.6) + r() * 1.2, sz: 0.6, rx: (r() - 0.5) * 0.7, ry: r() * 3, rz: (r() - 0.5) * 0.7 });
      put('crystal', m);
    }
    rock(x, z, 0.75, { moss: 0.3 });
    const em = new B.Mesh('crystalEm', scene);
    em.position.set(x, 1.4, z);
    crystalEmitters.push(em);
  };

  // Kristallwüste: kleine violette Kristallgruppe (nur Schmuck, kein Hindernis)
  const desCrystal = (x, z, s = 1) => {
    for (let i = 0; i < 4; i++) {
      const m = B.MeshBuilder.CreatePolyhedron('cr', { type: 1, size: (0.25 + r() * 0.2) * s }, scene);
      const a = r() * Math.PI * 2, d = i === 0 ? 0 : (0.25 + r() * 0.3) * s;
      finish(m, { x: x + Math.cos(a) * d, y: (0.4 + r() * 0.2) * s, z: z + Math.sin(a) * d, sx: 0.55, sy: (i ? 1.4 : 2.3) + r(), sz: 0.55, rx: (r() - 0.5) * 0.8, ry: r() * 3, rz: (r() - 0.5) * 0.8 });
      put('crystal', m);
    }
  };
  // Kristallhöhle: Felsbogen hinter dem Eingang, Kristalle, dunkler Schlund (der leuchtende Eingang wird extra gezeichnet)
  const caveMouths = [];
  const caveMouth = (p) => {
    const back = Math.PI / 2; // 08.12.: Bogen immer nördlich (hinter dem Eingang aus Sicht der Kamera), Felsen sind feste Hindernisse
    caveRockSpots(p).forEach((q, i) => cliff({ x: q.x, z: q.z, w: 1.7, h: 2.4 + (i === 2 ? 1.0 : r() * 0.6), d: 1.25, a: q.a }));
    desCrystal(p.x + Math.cos(back + 1.25) * 2.2, p.z + Math.sin(back + 1.25) * 2.2, 1.2);
    desCrystal(p.x + Math.cos(back - 1.25) * 2.2, p.z + Math.sin(back - 1.25) * 2.2, 1.0);
    caveMouths.push(p);
  };
  if (DES || ISL) for (const c of L.map.caves || []) { caveMouth(c.a); caveMouth(c.b); }

  // Dschungeltempel: Tempelplatz (Steinplatten), Tor-Säulen an den 4 Durchgängen, Steinköpfe an Boss- und Objektiv-Becken
  if (TMP) {
    const plazaTex = makeTex('plazaTex', tiles.stone);
    plazaTex.uScale = plazaTex.vScale = 6;
    const pm = new B.StandardMaterial('plazaMat', scene);
    pm.diffuseTexture = plazaTex; pm.diffuseColor = col('#cfc8ae'); pm.specularColor = B.Color3.Black();
    const plaza = B.MeshBuilder.CreateDisc('plaza', { radius: 7.6, tessellation: 48 }, scene);
    plaza.rotation.x = Math.PI / 2; plaza.position.y = 0.025; plaza.material = pm; plaza.receiveShadows = true; plaza.isPickable = false;
    noGlow.push(plaza);
    const ring = B.MeshBuilder.CreateTorus('plazaRing', { diameter: 7, thickness: 0.18, tessellation: 48 }, scene); // Ring-Muster im Boden
    ring.scaling.y = 0.15; ring.position.y = 0.03; ring.material = pm; ring.isPickable = false; noGlow.push(ring);
    for (const g of [1, 3, 5, 7]) { // Tor: zwei Säulen + Querbalken
      const a = g * Math.PI / 4, R = 7.3;
      for (const sgn of [-1, 1]) {
        const b = a + sgn * 0.3;
        pillar({ x: Math.cos(b) * R, z: Math.sin(b) * R, h: 3.2, rot: b });
      }
      const beam = B.MeshBuilder.CreateBox('lintel', { width: 4.6, height: 0.55, depth: 0.9 }, scene);
      finish(beam, { x: Math.cos(a) * R, y: 3.75, z: Math.sin(a) * R, ry: -a - Math.PI / 2 }); // quer über dem Durchgang
      beam.convertToFlatShadedMesh(); colorize(beam, stoneColor(4)); put('prop', beam);
    }
    const head = (x, z, face) => { // großer Steinkopf (wie auf der Osterinsel) mit leuchtenden Augen (08.12.: echte Kopfform statt Würfel, fest)
      const fx = Math.sin(face), fz = Math.cos(face), rx = Math.cos(face), rz = -Math.sin(face); // vorne / rechts
      const at = (lx, lz) => ({ x: x + fx * lz + rx * lx, z: z + fz * lz + rz * lx });
      const headCol = (px, py, pz, nx, ny) => { // grauer Stein, nur oben etwas Moos
        const nse = noise3(px * 2.2, py * 2.2, pz * 2.2, 33);
        let c = STONE.map((k) => k * (0.78 + nse * 0.3));
        c = mix(c, MOSS, sstep(0.75, 0.95, ny + (nse - 0.5) * 0.3) * 0.55 + sstep(0.65, 0.2, py / 3.4) * 0.12 * nse);
        return c.map((k) => k * (0.62 + 0.38 * clamp01(py / 1.8)));
      };
      const piece = (m, lx, y, lz, o = {}) => { const q = at(lx, lz); finish(m, { x: q.x, y, z: q.z, ry: face + (o.ry || 0), rx: o.rx || 0, rz: o.rz || 0, sx: o.sx || 1, sy: o.sy || 1, sz: o.sz || 1 }); m.convertToFlatShadedMesh(); colorize(m, headCol); put('prop', m); };
      const base = B.MeshBuilder.CreateCylinder('shBase', { height: 0.45, diameterTop: 3.0, diameterBottom: 3.4, tessellation: 4 }, scene);
      piece(base, 0, 0.22, 0, { ry: Math.PI / 4 });
      const skull = B.MeshBuilder.CreateCylinder('shSkull', { height: 3.0, diameterTop: 2.5, diameterBottom: 2.75, tessellation: 4 }, scene); // kantiger, langer Kopf
      piece(skull, 0, 1.95, -0.05, { ry: Math.PI / 4, sz: 0.82 });
      const brow = B.MeshBuilder.CreateBox('shBrow', { width: 1.95, height: 0.38, depth: 0.5 }, scene);
      piece(brow, 0, 2.55, 0.78);
      const nose = B.MeshBuilder.CreateCylinder('shNose', { height: 1.15, diameterTop: 0.35, diameterBottom: 0.75, tessellation: 3 }, scene);
      piece(nose, 0, 1.85, 0.86, { ry: Math.PI, sz: 0.9 });
      const lip = B.MeshBuilder.CreateBox('shLip', { width: 1.1, height: 0.22, depth: 0.32 }, scene);
      piece(lip, 0, 1.08, 0.86);
      const chin = B.MeshBuilder.CreateBox('shChin', { width: 1.5, height: 0.5, depth: 0.45 }, scene);
      piece(chin, 0, 0.72, 0.74);
      for (const sg of [-1, 1]) {
        const ear = B.MeshBuilder.CreateBox('shEar', { width: 0.26, height: 1.35, depth: 0.45 }, scene);
        piece(ear, sg * 1.0, 2.0, 0.05);
      }
      for (const sgn of [-1, 1]) { // dunkle Augenhöhlen + leuchtende Augen
        const sock = B.MeshBuilder.CreateBox('shSock', { width: 0.5, height: 0.32, depth: 0.12 }, scene);
        const q = at(sgn * 0.5, 0.97); finish(sock, { x: q.x, y: 2.24, z: q.z, ry: face }); sock.convertToFlatShadedMesh();
        colorize(sock, () => [0.08, 0.1, 0.09]); put('prop', sock);
        const eye = B.MeshBuilder.CreateSphere('eye', { diameter: 0.26, segments: 6 }, scene);
        const e = at(sgn * 0.5, 1.03);
        eye.position.set(e.x, 2.24, e.z); eye.scaling.y = 0.55;
        eye.material = glowEyeMat; eye.isPickable = false;
      }
    };
    const glowEyeMat = new B.StandardMaterial('eyeMat', scene); glowEyeMat.emissiveColor = col('#7affc0'); glowEyeMat.disableLighting = true;
    for (const o of L.map.obstacles || []) if (o.kind === 'stonehead') head(o.x, o.z, o.face); // hinter dem Becken, zur Kartenmitte schauend
  }

  // Sturmarchipel: Plattform des Sturm-Monuments in der Mitte (4 Säulen mit Wimpeln)
  if (ARC && L.map.monument) {
    const mo = L.map.monument;
    const plat = B.MeshBuilder.CreateCylinder('monPlat', { height: 0.3, diameterTop: 6.4, diameterBottom: 7, tessellation: 10 }, scene);
    finish(plat, { x: mo.x, y: 0.1, z: mo.z }); plat.convertToFlatShadedMesh(); colorize(plat, stoneColor(0.3)); put('prop', plat);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; pillar({ x: mo.x + Math.cos(a) * 3.9, z: mo.z + Math.sin(a) * 3.9, h: 3.4, rot: a + Math.PI }); }
  }

  // ---------- Insel der Legenden: Gebäude (Hafenstadt, Sumpflager, Fabrik, Tempelbezirk) ----------
  const boxP = (w, h, d, x, y, z, c, opt = {}) => { // Kasten mit Farbe (leicht schattiert), kommt in die Gruppe „prop“
    const m = B.MeshBuilder.CreateBox('bld', { width: w, height: h, depth: d }, scene);
    finish(m, { x, y, z, ...opt });
    m.convertToFlatShadedMesh();
    const base = typeof c === 'string' ? rgb(c) : c;
    colorize(m, (px, py, pz, nx, ny) => { const nse = noise3(px * 1.7, py * 1.7, pz * 1.7, 31); return base.map((k) => k * (0.82 + nse * 0.22) * (0.78 + 0.22 * Math.max(0, ny) + 0.1 * Math.abs(nx))); });
    put('prop', m);
    return m;
  };
  const ROOFS = ['#b8432e', '#3a6aa8', '#4a7a3a', '#8a5a2e'], WALLS = ['#e8dcc0', '#d8c8a8', '#f0e6d0', '#c8b89a'];
  const gable = (x, z, w, d, y, col0) => { // Satteldach aus zwei schrägen Platten (First entlang z)
    for (const sd of [-1, 1]) boxP(w / 2 + 0.35, 0.16, d + 0.3, x + sd * w / 4, y + w * 0.17, z, col0, { rz: -sd * 0.62 });
  };
  const house = (o) => {
    const w = 2.8, d = 2.5, h = 1.9 + r() * 0.6, wall = WALLS[Math.floor(r() * WALLS.length)];
    boxP(w, h, d, o.x, h / 2, o.z, wall);
    gable(o.x, o.z, w, d, h, ROOFS[(o.roof || 0) % ROOFS.length]);
    boxP(0.6, 1.0, 0.08, o.x, 0.5, o.z - d / 2 - 0.02, '#4a3020'); // Tür
    for (const sx of [-0.85, 0.85]) boxP(0.45, 0.45, 0.08, o.x + sx, h * 0.62, o.z - d / 2 - 0.02, '#2a3a4a'); // Fenster
    if (r() < 0.5) boxP(0.35, 0.9, 0.35, o.x + 0.7, h + 0.9, o.z + 0.4, '#7a5a4a'); // Schornstein
  };
  const hut = (o) => { // Pfahlhaus im Sumpf
    for (const [sx, sz] of [[-0.8, -0.7], [0.8, -0.7], [-0.8, 0.7], [0.8, 0.7]]) boxP(0.16, 1.0, 0.16, o.x + sx, 0.5, o.z + sz, '#4a3626');
    boxP(2.2, 0.18, 1.9, o.x, 1.05, o.z, '#6a5034');
    boxP(1.7, 1.15, 1.4, o.x, 1.7, o.z, '#7a5a38');
    gable(o.x, o.z, 1.9, 1.5, 2.27, '#a08a4a'); // Strohdach
    boxP(0.5, 0.8, 0.07, o.x, 1.55, o.z - 0.72, '#2a1c12');
  };
  const factory = (o) => { // Verlassene Fabrik: Halle mit Sägezahn-Dach, Toren und Fensterreihe, Rost
    const w = o.r * 1.9, d = o.r * 1.5, h = 3.2;
    boxP(w, h, d, o.x, h / 2, o.z, '#8a5a3e');
    const n = 3;
    for (let i = 0; i < n; i++) boxP(w / n - 0.1, 0.9, d + 0.2, o.x - w / 2 + (i + 0.5) * (w / n), h + 0.35, o.z, '#5a5a5e', { rx: 0, rz: 0.35 });
    boxP(1.8, 2.2, 0.1, o.x, 1.1, o.z - d / 2 - 0.03, '#3a2e26'); // Tor
    for (let i = 0; i < 4; i++) boxP(0.7, 0.5, 0.08, o.x - w / 2 + 0.9 + i * (w - 1.8) / 3, h * 0.72, o.z - d / 2 - 0.03, i % 2 ? '#22303a' : '#1a1a1a');
    boxP(0.5, 0.5, d * 0.9, o.x + w / 2 + 0.3, h * 0.8, o.z, '#6a6a6e'); // Rohr
  };
  const chimney = (o) => {
    boxP(1.6, 0.8, 1.6, o.x, 0.4, o.z, '#5a4a42');
    const c = B.MeshBuilder.CreateCylinder('chim', { height: 7.5, diameterTop: 0.9, diameterBottom: 1.3, tessellation: 10 }, scene);
    finish(c, { x: o.x, y: 4.1, z: o.z }); c.convertToFlatShadedMesh();
    colorize(c, (px, py) => mix(rgb('#8a3a26'), rgb('#2a1e1a'), sstep(2.6, 3.75, py))); put('prop', c);
  };
  const crate = (o) => {
    const s0 = 0.9 + r() * 0.35;
    boxP(s0, s0, s0, o.x, s0 / 2, o.z, '#9a7a4a', { ry: r() * 1.5 });
    if (r() < 0.4) boxP(s0 * 0.8, s0 * 0.8, s0 * 0.8, o.x + 0.1, s0 + s0 * 0.4, o.z - 0.1, '#8a6a3a', { ry: r() * 1.5 });
  };
  const pyramid = (o) => { // Tempelbezirk: Stufenpyramide mit kleinem Tempel oben
    const steps = 5, base = o.r * 2.1;
    for (let i = 0; i < steps; i++) {
      const w = base * (1 - i / (steps + 0.6)), hh = 0.9;
      const m = B.MeshBuilder.CreateBox('pyr', { width: w, height: hh, depth: w }, scene);
      finish(m, { x: o.x, y: i * hh + hh / 2, z: o.z }); m.convertToFlatShadedMesh(); colorize(m, stoneColor(steps * hh)); put('prop', m);
    }
    boxP(1.6, 1.3, 1.6, o.x, steps * 0.9 + 0.65, o.z, '#a8a68e');
    boxP(2.0, 0.25, 2.0, o.x, steps * 0.9 + 1.42, o.z, '#7a7a62');
    const st = B.MeshBuilder.CreateBox('pyrStairs', { width: 1.6, height: steps * 0.9, depth: 0.2 }, scene); // Treppe vorne
    finish(st, { x: o.x, y: steps * 0.45, z: o.z - base * 0.36, rx: -0.75 }); st.convertToFlatShadedMesh(); colorize(st, stoneColor(2)); put('prop', st);
  };
  const pier = (q) => { // Holzsteg im Hafen
    const ca = Math.cos(q.a || 0), sa = Math.sin(q.a || 0);
    boxP(1.8, 0.18, 8, q.x, 0.32, q.z, '#8a6a46', { ry: q.a || 0 });
    for (let i = -3; i <= 3; i += 2) for (const sd of [-0.8, 0.8]) boxP(0.18, 0.7, 0.18, q.x + sd * ca + i * sa, 0.1, q.z - sd * sa + i * ca, '#4a3626');
  };
  const boat = (q) => {
    boxP(1.3, 0.55, 3.6, q.x, 0.2, q.z, '#6a4a2e', { ry: q.a || 0 });
    boxP(1.0, 0.12, 3.0, q.x, 0.5, q.z, '#9a7a56', { ry: q.a || 0 });
    const mast = B.MeshBuilder.CreateCylinder('mast', { height: 3.2, diameter: 0.12, tessellation: 6 }, scene);
    finish(mast, { x: q.x, y: 2.0, z: q.z }); colorize(mast, () => rgb('#4a3626')); put('prop', mast);
    boxP(0.05, 2.0, 1.4, q.x, 2.1, q.z, '#eae2d0', { ry: (q.a || 0) + 0.2 });
  };
  for (const q of L.map.decor || []) { if (q.kind === 'pier') pier(q); else if (q.kind === 'boat') boat(q); }
  // Sprungplattformen: leuchtende grüne Scheibe mit Pfeilen in Flugrichtung, am Ziel ein heller Ring
  if (L.map.jumpPads) {
    const pm = effects.glowMat('jumpPadMat', '#5aff8a', 0.85), pr = effects.glowMat('jumpRingMat', '#c8ffd8', 0.45);
    for (const j of L.map.jumpPads) {
      const stone = B.MeshBuilder.CreateCylinder('padStone', { height: 0.3, diameterTop: 2.4, diameterBottom: 2.8, tessellation: 8 }, scene);
      finish(stone, { x: j.x, y: 0.12, z: j.z }); stone.convertToFlatShadedMesh(); colorize(stone, stoneColor(0.3)); put('prop', stone);
      const disc = B.MeshBuilder.CreateDisc('padDisc', { radius: 0.95, tessellation: 24 }, scene);
      disc.rotation.x = Math.PI / 2; disc.position.set(j.x, 0.29, j.z); disc.material = pm; disc.isPickable = false;
      const a = Math.atan2(j.tz - j.z, j.tx - j.x);
      for (let k = 0; k < 3; k++) for (const sd of [-1, 1]) { // drei „^“-Pfeile
        const bar = B.MeshBuilder.CreateBox('padArrow', { width: 0.55, height: 0.06, depth: 0.12 }, scene);
        const off = -0.45 + k * 0.42, cx = j.x + Math.cos(a) * off, cz = j.z + Math.sin(a) * off;
        bar.position.set(cx - Math.cos(a) * 0.12 + Math.cos(a + Math.PI / 2) * sd * 0.18, 0.33, cz - Math.sin(a) * 0.12 + Math.sin(a + Math.PI / 2) * sd * 0.18);
        bar.rotation.y = -(a + sd * 2.3); bar.material = pr; bar.isPickable = false;
      }
      const ring = B.MeshBuilder.CreateTorus('padTarget', { diameter: 2.2, thickness: 0.08, tessellation: 32 }, scene);
      ring.position.set(j.tx, 0.06, j.tz); ring.scaling.y = 0.3; ring.material = pr; ring.isPickable = false;
    }
  }

  // ---------- alles aufstellen ----------
  // Klassisch-Karten: Dschungel-Wände als moosige Felsrücken (08.12.2026), die Bäume stehen oben drauf
  const RIDGE = L.map.rift && !ISL ? RIDGE_LOOK[TMP ? 'temple' : VOLC ? 'volcano' : DES ? 'desert' : FJD ? 'fjord' : ARC ? 'archipel' : 'forest'] : null;
  const ridgeTops = [];
  if (RIDGE) {
    try {
      wallChains(L.obstacles).forEach((c, i) => {
        const g = ridgeGeo(c, RIDGE, i + 1); put('rock', geoMesh(g, 'ridge')); ridgeTops.push(g.topAt);
        // Büsche oben auf dem Rücken zwischen den Bäumen (decken die Kuppe ab, wie in LoL)
        if (!DES && !VOLC) for (let k = 0; k < c.length - 1; k++) {
          const ax = c[k].x, az = c[k].z, bx = c[k + 1].x, bz = c[k + 1].z;
          for (const f of [0.5]) {
            const x = ax + (bx - ax) * f + (r() - 0.5) * 0.5, z = az + (bz - az) * f + (r() - 0.5) * 0.5, y = g.topAt(x, z), s = 0.75 + r() * 0.35;
            const pal = FJD ? [rgb('#1a3a3a'), rgb('#4a7a7a'), rgb('#e8f6ff')] : [rgb('#1a3f26'), rgb('#36803a'), rgb('#9bd05a')];
            for (let j = 0; j < 3; j++) { const a2 = r() * 6.3; foliage(x + Math.cos(a2) * 0.4 * s, y + 0.3 * s, z + Math.sin(a2) * 0.4 * s, (0.5 + r() * 0.25) * s, pal, 1, 'broad', 1.15, 0.75); }
          }
        }
      });
    } catch (e) { console.warn('Felsrücken nicht möglich:', e.message); ridgeTops.length = 0; }
  }
  const ridgeTop = (x, z) => { let h = 0; for (const f of ridgeTops) h = Math.max(h, f(x, z)); return h; };
  const onRidge = (o) => ridgeTops.length > 0 && o.wall && ['tree', 'rock', 'ruinwall', 'canyon', 'pine'].includes(o.kind);
  for (const o of L.obstacles) {
    if (onRidge(o) && o.kind !== 'tree' && o.kind !== 'pine') continue; // Steine/Mauerstücke der Wand: jetzt Teil des Felsrückens
    if (o.kind === 'rock') { rock(o.x, o.z, o.r * 0.95); rock(o.x + o.r * 0.6, o.z - o.r * 0.4, o.r * 0.5); }
    else if (o.kind === 'crystal') crystal(o.x, o.z);
    else if (o.kind === 'tree') tree(o.x, o.z, 0.95, 0.3, false, true, true, onRidge(o) ? ridgeTop(o.x, o.z) : 0);
    else if (o.kind === 'canyon') { // Kristallwüste: Felswand aus Sandstein-Blöcken, ab und zu violette Kristalle
      cliff({ x: o.x, z: o.z, w: 1.9 + r() * 0.4, h: 1.8 + r() * 1.6, d: 1.5 + r() * 0.3, a: r() * Math.PI }); // 08.12.: etwas kleiner, damit man nicht in die Ecken hineinläuft
      if (r() < 0.22) desCrystal(o.x + (r() - 0.5) * 1.2, o.z + (r() - 0.5) * 1.2, 0.7 + r() * 0.4);
    }
    else if (o.kind === 'sea') { /* Seekanal: wird unten als Wasserband gezeichnet */ }
    else if (o.kind === 'ruinwall') { // Dschungeltempel: zerfallene, moosige Mauer
      cliff({ x: o.x, z: o.z, w: 2.1, h: 1.3 + r() * 1.1, d: 1.0, a: r() * Math.PI });
    }
    else if (o.kind === 'templewall') { // Tempelmauer rund um den Platz (dem Kreis folgend)
      const a = Math.atan2(o.z, o.x);
      cliff({ x: o.x, z: o.z, w: 1.6, h: 1.8 + r() * 0.7, d: 0.9, a }); // a = Richtung nach außen → Block liegt quer (tangential)
    }
    else if (o.kind === 'ruin') { // Ruinen-Säule mit Bruchstück, manchmal ein Bogen-Rest
      pillar({ x: o.x, z: o.z, h: 1.8 + r() * 1.6, rot: r() * Math.PI * 2 });
    }
    else if (o.kind === 'peak') rock(o.x, o.z, o.r * 0.95, { flat: 1.6 + r() * 0.7, moss: 1, fit: true }); // Frostgipfel: Felsspitze mit Schneehaube
    else if (o.kind === 'pine') tree(o.x, o.z, 0.95 + r() * 0.3, r(), false, true, true, onRidge(o) ? ridgeTop(o.x, o.z) : 0);
    else if (o.kind === 'cliffwall') cliff({ x: o.x, z: o.z, w: 2.4 + r() * 0.6, h: 2.2 + r() * 2.2, d: 1.8, a: r() * Math.PI });
    else if (o.kind === 'bigcrystal') { desCrystal(o.x, o.z, 1.6 + r() * 0.7); rock(o.x, o.z, 0.55, { moss: 0.2 }); }
    else if (o.kind === 'hut') hut(o);
    else if (o.kind === 'house') house(o);
    else if (o.kind === 'factory') factory(o);
    else if (o.kind === 'chimney') chimney(o);
    else if (o.kind === 'crate') crate(o);
    else if (o.kind === 'pyramid') pyramid(o);
    else if (o.kind === 'crater') { // Glutkrater: Felsrand und Basaltnadeln um den Lava-See
      const N = 26;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + r() * 0.08, R = o.r * (0.9 + r() * 0.06);
        cliff({ x: o.x + Math.cos(a) * R, z: o.z + Math.sin(a) * R, w: 2.9, h: 1.1 + r() * 1.6, d: 1.5 + r() * 0.6, a });
      }
      for (let i = 0; i < 11; i++) {
        const a = r() * Math.PI * 2, R = o.r * (0.5 + r() * 0.3), h = 2.2 + r() * 3.2;
        const sp = B.MeshBuilder.CreateCylinder('spire', { diameterTop: 0.05, diameterBottom: 0.9 + r() * 0.8, height: h, tessellation: 5 }, scene);
        finish(sp, { x: o.x + Math.cos(a) * R, y: h / 2 - 0.1, z: o.z + Math.sin(a) * R, rx: (r() - 0.5) * 0.25, rz: (r() - 0.5) * 0.25 });
        sp.convertToFlatShadedMesh();
        colorize(sp, (px, py) => { const c = CLIFF[i % CLIFF.length].map((k) => k * 0.75); return mix(c, [1, 0.42, 0.12], sstep(-h / 2 + 0.6, -h / 2, py) * 0.8); }); // unten glühend
        put('rock', sp);
      }
    }
  }
  for (const q of L.ringRocks) rock(q.x, q.z, q.s, { moss: 0.9 });
  for (const q of L.pebbles) rock(q.x, q.z, q.s, { small: true, sink: 0.1, flat: 0.6, moss: 0.2 });
  for (const q of L.forest) {
    if (DES) { // Wüste: hohe Sandstein-Brocken statt Wald, nur vereinzelt dürre Bäume
      const k = r();
      if (k < 0.5) rock(q.x, q.z, q.s * 1.35, { flat: 1.1 + r() * 0.8, moss: 0.35 });
      else if (k < 0.68) tree(q.x, q.z, q.s * 0.9, q.v, L.edge(q.x, q.z) > 10, q.pine);
      continue;
    }
    tree(q.x, q.z, q.s * 1.08, q.v, L.edge(q.x, q.z) > 10, ARC || FJD ? (q.pine || r() < (FJD ? 0.85 : 0.7)) : q.pine); // Archipel: fast nur Nadelbäume
  }
  // 08.12.: Kartenrand als durchgehender Felsrücken (wie in LoL) statt einzelner Steinblöcke – nicht Insel und Brücke
  let borderDone = false;
  if (!ISL && L.map.id !== 'bridge') {
    try {
      const look = RIDGE_LOOK[TMP ? 'temple' : VOLC ? 'volcano' : DES ? 'desert' : FJD ? 'fjord' : ARC ? 'archipel' : 'forest'];
      put('rock', geoMesh(borderGeo(L.bp, L.perim, look, 77), 'border')); borderDone = true;
    } catch (e) { console.warn('Kartenrand-Fels nicht möglich:', e.message); }
  }
  if (!borderDone) for (const q of L.cliffs) cliff(q);
  for (const q of L.lanterns) lantern(q);
  for (const q of L.bushes) bush(q.x, q.z, q.s);
  // Gebüsch zum Verstecken: dichte, hohe Blätterhaufen. Jedes Gebüsch ist ein eigenes Teil,
  // damit es durchsichtig werden kann, wenn du selbst drinstehst.
  const BRUSH_PAL = VOLC ? [rgb('#3a1410'), rgb('#8a2a18'), rgb('#ff8a3a')] : DES ? [rgb('#5a5418'), rgb('#9a9430'), rgb('#e6d672')] : FJD ? [rgb('#2a4a4a'), rgb('#5a8a8a'), rgb('#d8f0f2')] : [rgb('#163822'), rgb('#2c7a3a'), rgb('#94d45a')]; // Vulkan: Glutgras
  // 08.12.2026: hohes, wogendes Gras (wie die Grasbüschel in LoL) statt Blätter-Kugeln
  const BRUSH_TIP = VOLC ? rgb('#ffb04a') : DES ? rgb('#fff0a8') : FJD ? rgb('#ffffff') : rgb('#c8ec7a');
  L.brush.forEach((b, i) => {
    const g = emptyGeo(), n = Math.round(Math.PI * b.rx * b.rz / 0.15);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, rr = Math.sqrt(t) * 0.97, a = k * 2.39996 + r() * 0.4;
      const x = b.x + Math.cos(a) * rr * b.rx + (r() - 0.5) * 0.12, z = b.z + Math.sin(a) * rr * b.rz + (r() - 0.5) * 0.12;
      grassTuftGeo(g, x, z, 1.2 * (0.62 + 0.38 * (1 - rr * rr)), [BRUSH_PAL[0], BRUSH_PAL[1], mix(BRUSH_PAL[2], BRUSH_TIP, 0.4)], seedN++);
    }
    put('brush' + i, geoMesh(g, 'brush'));
  });
  for (const q of L.pillars) pillar(q);
  for (const b of L.braziers) brazier(b);
  // 08.12. Punkt 5: Ruinen-Stücke (zerbrochene Blöcke und ein liegendes Säulenstück) – Tempel, Wüste, Riss, Archipel
  if (L.map.rift && !VOLC && !FJD) {
    const ruinBits = (x, z) => {
      const nb = 2 + Math.floor(r() * 3);
      for (let i = 0; i < nb; i++) {
        const a = r() * 6.3, d = 0.3 + r() * 0.8, w = 0.45 + r() * 0.45, h = 0.3 + r() * 0.35;
        const m = B.MeshBuilder.CreateBox('ruinBit', { width: w, height: h, depth: w * (0.6 + r() * 0.5) }, scene);
        finish(m, { x: x + Math.cos(a) * d, y: h * 0.42, z: z + Math.sin(a) * d, ry: r() * 6.3, rx: (r() - 0.5) * 0.35, rz: (r() - 0.5) * 0.35 });
        m.convertToFlatShadedMesh(); colorize(m, stoneColor(h)); put('prop', m);
      }
      const c = B.MeshBuilder.CreateCylinder('ruinCol', { height: 1.1 + r() * 0.6, diameter: 0.6, tessellation: 9 }, scene);
      finish(c, { x: x + (r() - 0.5), y: 0.27, z: z + (r() - 0.5), rz: Math.PI / 2, ry: r() * 6.3 });
      c.convertToFlatShadedMesh(); colorize(c, stoneColor(0.6)); put('prop', c);
    };
    const freeR = (x, z, rad) => {
      for (const o of L.obstacles) if (Math.hypot(o.x - x, o.z - z) < o.r + rad) return false;
      for (const st of L.structures) if (Math.hypot(st.x - x, st.z - z) < 3 + rad) return false;
      for (const b of L.brush) if (((x - b.x) / (b.rx + rad)) ** 2 + ((z - b.z) / (b.rz + rad)) ** 2 < 1) return false;
      for (const p of L.ponds) if (((x - p.x) / (p.rx + rad)) ** 2 + ((z - p.z) / (p.rz + rad)) ** 2 < 1) return false;
      return Math.hypot(x, z) > 6;
    };
    let k = 0, tries = 0; const want = TMP || DES ? 12 : 7;
    while (k < want && tries++ < 400) {
      const [x, z] = L.randInside(1.5, r);
      const px = Math.floor(maps.res / 2 + x * maps.ppm), py = Math.floor(maps.res / 2 - z * maps.ppm);
      if ((maps.grassW[py * maps.res + px] || 0) < 0.9 || !freeR(x, z, 1.4)) continue;
      ruinBits(x, z); k++;
    }
  }
  // 08.12.: Ufersteine (halb im Wasser) – Wasser, Lava und Eis
  for (const p of L.ponds) if (!p.sand) for (let k = 0; k < 5; k++) { const a = r() * 6.3, d = 1.0 + r() * 0.14; rock(p.x + Math.cos(a) * (p.rx + 0.15) * d, p.z + Math.sin(a) * (p.rz + 0.15) * d, 0.22 + r() * 0.25, { small: true, sink: 0.35, moss: p.lava ? 0 : 0.7 }); }

  // Seerosenblätter (nicht auf Lava)
  for (const p of L.ponds) {
    for (let i = 0; i < (VOLC || DES || FJD ? 0 : 6); i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.75;
      const m = B.MeshBuilder.CreateDisc('pad', { radius: 0.2 + r() * 0.14, tessellation: 14, arc: 0.88 }, scene);
      finish(m, { x: p.x + Math.cos(a) * p.rx * d, y: 0.06, z: p.z + Math.sin(a) * p.rz * d, rx: Math.PI / 2, ry: r() * 6.3 });
      colorize(m, (px, py, pz) => mix(rgb('#3d7d3a'), rgb('#78b94e'), noise3(px * 5, 0, pz * 5, 4)));
      put('pad', m);
      if (i < 2) { // Seerosenblüte auf zwei Blättern
        const fl = B.MeshBuilder.CreateSphere('lily', { diameter: 0.2, segments: 6 }, scene);
        finish(fl, { x: p.x + Math.cos(a) * p.rx * d, y: 0.1, z: p.z + Math.sin(a) * p.rz * d, sx: 1, sy: 0.55, sz: 1 });
        const fc = r() < 0.5 ? rgb('#ffd0e4') : rgb('#fff4f8');
        colorize(fl, () => fc);
        put('lily', fl);
      }
    }
    // Ufersteine (mit Lücke zum Hineinlaufen, wie beim Schilf)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + r() * 0.4;
      if (a > 0.9 && a < 2.2) continue;
      const f = 1.02 + r() * 0.2;
      rock(p.x + Math.cos(a) * p.rx * f, p.z + Math.sin(a) * p.rz * f, (0.16 + r() * 0.16) * (VOLC ? 1.6 : 1), { small: true, sink: 0.12, flat: 0.6, moss: 0.6 });
    }
  }

  // ---------- Kleine Pflanzen, Pilze, Stümpfe, Steingruppen ----------
  {
    const plantG = emptyGeo(), shroomG = emptyGeo(), glowG = emptyGeo(), stumpG = emptyGeo();
    const free = (x, z, rad) => {
      if (L.water && (L.water(x, z) || L.onDeck(x, z))) return false;
      if (Math.hypot(x, z) < 5.3) return false;
      for (const st of L.structures) if (Math.hypot(st.x - x, st.z - z) < (st.kind === 'nexus' ? 3.0 : 2.0) + rad) return false;
      for (const sp of Object.values(L.spawns)) if (Math.hypot(sp.x - x, sp.z - z) < 3.0) return false;
      for (const o of L.obstacles) if (Math.hypot(o.x - x, o.z - z) < o.r + rad) return false;
      for (const b of L.brush) if (((x - b.x) / (b.rx + rad)) ** 2 + ((z - b.z) / (b.rz + rad)) ** 2 < 1) return false;
      for (const p of L.ponds) if (((x - p.x) / (p.rx + rad)) ** 2 + ((z - p.z) / (p.rz + rad)) ** 2 < 1) return false;
      for (const q of L.lanterns) if (Math.hypot(q.x - x, q.z - z) < 0.6) return false;
      for (const q of L.braziers) if (Math.hypot(q.x - x, q.z - z) < 0.8) return false;
      return true;
    };
    // Punkt nahe am Kartenrand (min/max = Abstand zum Rand, negativ = innen)
    const atEdge = (min, max) => { const p = L.bp(r(), min + r() * (max - min)); return [p.x, p.z]; };
    const ringAround = (min, max) => { const a = r() * Math.PI * 2, d = min + r() * (max - min); return [Math.cos(a) * d, Math.sin(a) * d]; };
    const n = (k) => Math.round(k * PF);
    const near = (cx, cz, min, max) => { const a = r() * Math.PI * 2, d = min + r() * (max - min); return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; };
    const place = (n, gen, rad, fn) => { let k = 0, tries = 0; while (k < n && tries++ < n * 40) { const [x, z] = gen(); if (free(x, z, rad)) { fn(x, z); k++; } } };
    // Farne und Blattpflanzen am Felsrand
    place(n(46), () => atEdge(-0.25, 0.8), 0.3, (x, z) => fernGeo(plantG, x, z, 0.8 + r() * 0.5, seedN++));
    place(n(14), () => atEdge(-0.1, 0.7), 0.3, (x, z) => broadPlantGeo(plantG, x, z, 0.9 + r() * 0.4, seedN++));
    // rund um die Bäume und Felsen in der Arena
    for (const o of L.obstacles) {
      if (o.wall) continue; // Waldwände: keine Extra-Pflanzen (spart Leistung auf dem Handy)
      if (o.kind === 'tree') {
        place(3, () => near(o.x, o.z, 1.1, 1.7), 0.2, (x, z) => fernGeo(plantG, x, z, 0.75 + r() * 0.3, seedN++));
        place(1, () => near(o.x, o.z, 0.75, 1.2), 0.1, (x, z) => mushroomGeo(r() < 0.4 ? glowG : shroomG, x, z, 0.8 + r() * 0.4, seedN++, false));
      } else if (o.kind === 'rock') {
        place(2, () => near(o.x, o.z, o.r + 0.2, o.r + 0.7), 0.1, (x, z) => (r() < 0.5 ? fernGeo : broadPlantGeo)(plantG, x, z, 0.7 + r() * 0.3, seedN++));
      }
    }
    // Teichufer
    if (!VOLC && !DES && !FJD) for (const p of L.ponds) place(3, () => near(p.x, p.z, p.rx + 0.4, p.rx + 0.9), 0.2, (x, z) => broadPlantGeo(plantG, x, z, 0.8 + r() * 0.3, seedN++));
    // 08.12.: Schilf am Ufer (nicht bei Lava, Eis, Treibsand)
    const REED = [rgb('#2a3a1a'), rgb('#5a7a2e'), rgb('#c8c070')];
    if (!VOLC && !DES) for (const p of L.ponds) if (!p.lava && !p.ice && !p.sand) {
      for (let k = 0; k < 6; k++) { const a = r() * Math.PI * 2, d = 1.0 + r() * 0.22; grassTuftGeo(plantG, p.x + Math.cos(a) * (p.rx + 0.15) * d, p.z + Math.sin(a) * (p.rz + 0.15) * d, 0.75 + r() * 0.4, REED, seedN++); }
    }
    // Pilze am Rand (einige leuchten blau)
    if (DES || FJD) place(n(14), () => atEdge(-0.4, 0.4), 0.4, (x, z) => desCrystal(x, z, 0.8 + r() * 0.6)); // Wüste/Fjord: Kristalle statt Pilze
    else place(n(12), () => atEdge(-0.3, 0.6), 0.2, (x, z) => { const glow = r() < 0.4; mushroomGeo(glow ? glowG : shroomG, x, z, 0.8 + r() * 0.5, seedN++, glow); });
    // Baumstümpfe
    if (!DES) place(n(4), () => atEdge(-1.6, -0.6), 0.5, (x, z) => stumpGeo(stumpG, x, z, 0.9 + r() * 0.4, seedN++));
    // Steingruppen am Weg und am Steinplatz
    const rockCluster = (x, z) => { const n = 2 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const [rx, rz] = near(x, z, 0, 0.45); rock(rx, rz, 0.14 + r() * 0.2, { small: true, sink: 0.15, flat: 0.55, moss: 0.5 }); } };
    for (const path of L.paths || [L.path]) for (let i = 0; i < path.length - 1; i++) {
      const [x0, z0] = path[i], [x1, z1] = path[i + 1], len = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
      const t = 0.3 + r() * 0.4, side = r() < 0.5 ? -1 : 1, off = 2.0 + r() * 0.6;
      const x = x0 + (x1 - x0) * t + nx * off * side, z = z0 + (z1 - z0) * t + nz * off * side;
      if (free(x, z, 0.3)) rockCluster(x, z);
    }
    place(8, () => ringAround(5.4, 6.2), 0.3, rockCluster);
    place(n(10), () => atEdge(-0.4, 0.3), 0.3, rockCluster);
    for (const st of L.structures) place(2, () => ringAround(0, 0).map((v, i) => v + (i ? st.z : st.x) + (r() - 0.5) * 6), 0.3, rockCluster);
    // ---- 08.12.2026 Punkt 5: Deko-Gruppen (Grasbüschel am Wegrand, Blumen, umgefallene Stämme, Ruinen-Stücke) ----
    const gwAt = (x, z) => { const px = Math.floor(maps.res / 2 + x * maps.ppm), py = Math.floor(maps.res / 2 - z * maps.ppm); return px < 0 || py < 0 || px >= maps.res || py >= maps.res ? 0 : maps.grassW[py * maps.res + px]; };
    const okBio = (x, z, bad) => !ISL || !bad.includes(bio(x, z));
    const scatter = (count, rad, test, fn) => { let k = 0, tries = 0; while (k < count && tries++ < count * 30) { const [x, z] = L.randInside(0.8, r); if (test(x, z) && free(x, z, rad)) { fn(x, z); k++; } } };
    // Grasbüschel dort, wo Gras in den Weg übergeht (wie die Büschel am Lane-Rand in LoL)
    const TUFT = VOLC ? [rgb('#2a1c18'), rgb('#5a3a2a'), rgb('#c06a2e')] : DES ? [rgb('#6a5a28'), rgb('#a8944a'), rgb('#eedca0')] : FJD ? [rgb('#4a6a6e'), rgb('#9ab8bc'), rgb('#f4fbff')] : [rgb('#1e4a24'), rgb('#3f8a36'), rgb('#b8e070')];
    scatter(n(190), 0.12, (x, z) => { const g = gwAt(x, z); return g > 0.35 && g < 0.85; }, (x, z) => grassTuftGeo(plantG, x, z, 0.26 + r() * 0.22, TUFT, seedN++));
    // Blumenwiesen in kleinen Gruppen (nicht Vulkan/Wüste)
    if (!VOLC && !DES) {
      const P = (a, b) => [rgb(a), rgb(b)];
      const FL = FJD ? [P('#3a6ad8', '#a8d0ff'), P('#7a8ad8', '#e8ecff')] : TMP ? [P('#c83a1a', '#ff9a4a'), P('#b01a6a', '#ff6ab8'), P('#d8a01a', '#ffe06a')] : [P('#d8a01a', '#ffe86a'), P('#c84a8a', '#ffa8d0'), P('#6a4ac8', '#b8a0ff'), P('#d86a2a', '#ffb070')];
      scatter(n(34), 0.4, (x, z) => gwAt(x, z) > 0.92 && okBio(x, z, ['desert', 'volcano', 'fjord', 'factory']), (x, z) => {
        for (let k = 0; k < 3; k++) { const [fx, fz] = near(x, z, 0, 0.9); if (free(fx, fz, 0.1)) flowerGeo(plantG, fx, fz, 1.8, FL, seedN++); }
      });
    }
    // umgefallene, moosige Stämme (Waldrand und Dschungel)
    if (!DES && !VOLC) {
      place(n(7), () => atEdge(-1.4, -0.2), 0.9, (x, z) => logGeo(stumpG, x, z, 0.9 + r() * 0.35, r() * Math.PI, seedN++));
      scatter(n(TMP ? 7 : 4), 1.1, (x, z) => gwAt(x, z) > 0.95 && okBio(x, z, ['desert', 'volcano', 'factory', 'harbor']), (x, z) => logGeo(stumpG, x, z, 0.8 + r() * 0.3, r() * Math.PI, seedN++));
    }
    if (plantG.indices.length) put('plant', geoMesh(plantG, 'plants'));
    if (shroomG.indices.length) put('shroom', geoMesh(shroomG, 'shrooms'));
    if (glowG.indices.length) put('glowShroom', geoMesh(glowG, 'glowShrooms'));
    if (stumpG.indices.length) put('bark', geoMesh(stumpG, 'stumps'));
  }

  // ---------- Brücken-Arena: Steinwerk (Seitenwände, Pfeiler, Geländer, Uferkanten, Felsen im Wasser) ----------
  if (L.map.bridge) {
    const SX = L.shoreX, HZ = L.deckHZ, WL = -0.9; // Wasserhöhe
    const stoneBox = (name, w, h, d, x, y, z, tone = 1) => {
      const m = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      finish(m, { x, y, z });
      m.convertToFlatShadedMesh();
      colorize(m, (px, py, pz, nx, ny) => {
        const nse = noise3((px + x) * 1.6, (py + y) * 1.6, (pz + z) * 1.6, 23);
        let c = STONE.map((k) => k * (0.72 + nse * 0.3) * tone);
        c = mix(c, MOSS_DARK, sstep(0.55, 0.9, ny + (nse - 0.5) * 0.6) * 0.35);
        return c.map((k) => k * (0.55 + 0.45 * clamp01((py + h / 2) / h)));
      });
      put('rock', m);
      return m;
    };
    for (const sz of [-1, 1]) {
      // Seitenwand der Brücke bis ins Wasser + Bögen/Pfeiler
      stoneBox('bwall', 2 * SX, -WL + 0.12, 0.55, 0, (WL + 0.12) / 2 - 0.02, sz * (HZ + 0.02), 0.85);
      for (let x = -SX + 6; x <= SX - 6 + 0.01; x += 12) stoneBox('bpier', 2.2, -WL + 0.4, 1.3, x, WL / 2 - 0.15, sz * (HZ + 0.45), 0.8);
      // Geländer: niedrige Mauer mit Pfosten
      stoneBox('rail', 2 * SX, 0.5, 0.32, 0, 0.25, sz * (HZ + 0.15));
      for (let x = -SX; x <= SX + 0.01; x += 4) stoneBox('rpost', 0.5, 0.8, 0.5, x, 0.4, sz * (HZ + 0.15), 1.08);
      // Uferkante (Fels) zu beiden Seiten der Brücke
      for (const sx of [-1, 1]) {
        const len = W / 2 - HZ;
        stoneBox('shoreEdge', 1.4, -WL + 0.25, len, sx * (SX + 0.6), WL / 2 + 0.05, sz * (HZ + len / 2), 0.7);
      }
    }
    for (const q of L.waterRocks || []) rock(q.x, q.z, q.s, { sink: -0.45, moss: 0.6 });
  }

  // ---------- Materialien & Zusammenfügen ----------
  const vcMat = (name, spec = 0, power = 32) => {
    const m = new B.StandardMaterial(name, scene);
    m.diffuseColor = B.Color3.White();
    m.specularColor = new B.Color3(spec, spec, spec);
    m.specularPower = power;
    return m;
  };
  const leafTex = makeTex('leafTile', P.paintLeafTile());
  const windMat = (name, opts) => {
    const m = vcMat(name, 0.02);
    m.diffuseTexture = leafTex;
    try {
      new WindPlugin(m, opts);
      m.onError = (effect, errors) => {
        console.warn('Wind-Shader nicht verfügbar:', errors);
        const plain = vcMat(name + 'Plain', 0.02);
        plain.diffuseTexture = leafTex;
        plain.backFaceCulling = false;
        for (const mesh of scene.meshes) if (mesh.material === m) mesh.material = plain;
      };
    } catch (e) { console.warn('Wind-Shader nicht verfügbar:', e.message); }
    return m;
  };
  const crystalMat = new B.StandardMaterial('crystalMat', scene);
  crystalMat.diffuseColor = col(DES || ISL ? '#d08aff' : '#7fe6ff');
  crystalMat.emissiveColor = col(DES || ISL ? '#7a2ad6' : '#2a7fd6');
  crystalMat.specularColor = B.Color3.White();
  crystalMat.specularPower = 64;
  crystalMat.alpha = 0.92;
  const foliageMat = windMat('foliageMat', { amp: 0.05, base: 1.2, range: 4.5, speed: 0.7 });
  // Tannen: gemalte Nadel-Textur mit fransigem Rand (durchsichtige Lücken)
  const pineMat = (() => {
    const raw = P.toRawRGBA(P.paintPineTile(), [130, 150, 120]);
    const t = B.RawTexture.CreateRGBATexture(raw.data, raw.w, raw.h, scene, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU = B.Texture.WRAP_ADDRESSMODE; t.wrapV = B.Texture.CLAMP_ADDRESSMODE;
    t.hasAlpha = true;
    const make = (name, wind) => {
      const m = vcMat(name, 0.03);
      m.diffuseTexture = t;
      m.transparencyMode = B.Material.MATERIAL_ALPHATEST;
      m.alphaCutOff = 0.5;
      m.backFaceCulling = false;
      if (wind) {
        try {
          new WindPlugin(m, { amp: 0.05, base: 1.2, range: 4.5, speed: 0.7 });
          m.onError = (effect, errors) => {
            console.warn('Tannen-Wind nicht verfügbar:', errors);
            const plain = make(name + 'Plain', false);
            for (const mesh of scene.meshes) if (mesh.material === m) mesh.material = plain;
          };
        } catch (e) { console.warn(e.message); }
      }
      return m;
    };
    return make('pineMat', true);
  })();
  const mats = {
    rock: vcMat('rockMat', 0.06, 24),
    bark: vcMat('barkMat'),
    barkFar: null,
    foliage: pineMat,
    foliageFar: pineMat,
    broad: foliageMat,
    prop: vcMat('propMat', 0.05),
    pad: vcMat('padMat', 0.25, 48),
    lily: vcMat('lilyMat', 0.3, 32),
    crystal: crystalMat,
  };
  mats.barkFar = mats.bark;
  mats.plant = (() => {
    const m = vcMat('plantMat', 0.03);
    m.backFaceCulling = false;
    try {
      new WindPlugin(m, { amp: 0.035, base: 0.05, range: 0.6, speed: 1.2 });
      m.onError = (effect, errors) => {
        console.warn('Pflanzen-Wind nicht verfügbar:', errors);
        const plain = vcMat('plantMatPlain', 0.03); plain.backFaceCulling = false;
        for (const mesh of scene.meshes) if (mesh.material === m) mesh.material = plain;
      };
    } catch (e) { console.warn(e.message); }
    return m;
  })();
  mats.shroom = vcMat('shroomMat', 0.18, 32);
  mats.glowShroom = vcMat('glowShroomMat', 0.3, 48);
  mats.glowShroom.emissiveColor = new B.Color3(0.12, 0.42, 0.6);
  foliageMat.backFaceCulling = false;
  mats.bark.backFaceCulling = false;
  const castShadow = { rock: true, bark: true, foliage: true, broad: true, prop: true, crystal: true };
  const jungleMerged = {};
  let treeShadow = [];
  if (modelTrees && modelTrees.length) {
    try {
      const built = buildModelTrees(scene, modelTrees, { bark: mats.bark, leaf: foliageMat }), jt = built.meshes;
      treeShadow = built.shadow;
      for (const [key, m] of Object.entries(jt)) { castShadow[key] = true; shadowGen.addShadowCaster(m, false); noGlow.push(m); m.freezeWorldMatrix(); }
      Object.assign(jungleMerged, jt);
    } catch (e) { console.warn('Baum-Modelle fehlgeschlagen:', e.message); }
  }
  L.brush.forEach((_, i) => { castShadow['brush' + i] = true; });
  const merged = {};
  Object.assign(merged, jungleMerged);
  for (const [key, list] of Object.entries(groups)) {
    const m = B.Mesh.MergeMeshes(list, true, true);
    if (!m) continue;
    m.name = 'arena_' + key;
    m.material = mats[key] || (key.startsWith('brush') ? mats.plant : null); // Gebüsch: hohes Gras, wiegt im Wind
    m.receiveShadows = key !== 'crystal';
    m.isPickable = false;
    m.freezeWorldMatrix();
    if (castShadow[key]) shadowGen.addShadowCaster(m, false);
    if (key !== 'crystal' && key !== 'glowShroom') noGlow.push(m);
    merged[key] = m;
  }
  ground.freezeWorldMatrix();
  // ---------- eingebranntes Licht (alle Karten, 08.12.2026) ----------
  // Feste Teile werfen ihre Schatten jetzt gemalt ins Bodenbild (weich, kühl-blau, mit dunklem Fuß) statt live.
  try {
    const tb = performance.now();
    const srcs = [...treeShadow];
    for (const [key, m] of Object.entries(merged)) {
      if (!castShadow[key] || key.startsWith('tree_') || key.startsWith('brush')) continue; // hohes Gras: kaum Schatten, viele Dreiecke → weglassen (schneller laden)
      const pos = m.getVerticesData(VB.PositionKind), ind = m.getIndices();
      if (pos && ind && pos.length) srcs.push({ pos, ind, leaf: key === 'broad' || key === 'foliage' || key.startsWith('brush') });
    }
    const shadowColor = DES ? 'rgb(158,132,150)' : FJD ? 'rgb(132,154,204)' : VOLC ? 'rgb(112,100,108)' : 'rgb(104,118,162)'; // helle Böden: hellere, farbige Schatten
    const res = bakeShadows(maps.macro, W, srcs, { shadowColor });
    macroTex.update();
    for (const [key, m] of Object.entries(merged)) if (castShadow[key]) shadowGen.removeShadowCaster(m, false);
    console.info(`Licht eingebrannt: ${res.tris} Dreiecke in ${Math.round(performance.now() - tb)} ms`);
  } catch (e) { console.warn('Eingebranntes Licht nicht möglich, bleibe bei Live-Schatten:', e.message); }
  const brushMeshes = L.brush.map((_, i) => merged['brush' + i] || null);
  let activeBrush = -1;

  // leuchtende Laternenköpfe + warmer Lichtschein am Boden
  const lampMat = new B.StandardMaterial('lampMat', scene);
  lampMat.diffuseColor = col('#ffcf8a');
  lampMat.emissiveColor = col('#ffa94a');
  lampMat.specularColor = B.Color3.Black();
  const lamps = lanternHeads.length ? B.Mesh.MergeMeshes(lanternHeads, true, true) : null;
  if (lamps) { lamps.material = lampMat; lamps.isPickable = false; lamps.freezeWorldMatrix(); }
  const glowPools = (() => {
    const t = makeTex('glowPoolTex', P.paintGlow(128, '#ff9a3a'), { wrap: false });
    const m = new B.StandardMaterial('glowPoolMat', scene);
    m.disableLighting = true; m.fogEnabled = false;
    m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black();
    m.emissiveTexture = t;
    m.alphaMode = B.Constants.ALPHA_ADD;
    m.alpha = 0.3;
    m.zOffset = -3;
    const plane = B.MeshBuilder.CreateGround('glowPool', { width: 1, height: 1 }, scene);
    plane.material = m; plane.isPickable = false;
    const spots = [...L.lanterns.map((q) => ({ x: q.x, z: q.z, s: 4.2 })), ...L.braziers.map((q) => ({ x: q.x, z: q.z, s: 4.8 }))];
    const mtx = new Float32Array(spots.length * 16);
    spots.forEach((q, i) => mtx.set([q.s, 0, 0, 0, 0, 1, 0, 0, 0, 0, q.s, 0, q.x, 0.04, q.z, 1], i * 16));
    plane.thinInstanceSetBuffer('matrix', mtx, 16, true);
    plane.thinInstanceRefreshBoundingInfo(false);
    plane.alwaysSelectAsActiveMesh = true;
    noGlow.push(plane);
    return m;
  })();
  const lanternEmitters = L.lanterns.map((q) => { const em = new B.Mesh('lanternEm', scene); em.position.set(q.x, 1.38, q.z); return em; });

  // ---------- Gras, Blumen, Schilf ----------
  const veg = (() => {
    // Gras-Bild als Rohdaten hochladen: durchsichtige Stellen bekommen Grün statt Schwarz,
    // sonst werden die Halme aus der Entfernung dunkel umrandet (fast schwarz).
    const atlas = (() => {
      const cv = VOLC ? tint(P.paintFoliageAtlas(), (a, b, c) => { const l = lum(a, b, c); return [0.1 + l * 1.05, 0.05 + l * 0.62, 0.03 + l * 0.32]; }) : DES ? tint(P.paintFoliageAtlas(), (a, b, c) => { const l = lum(a, b, c); return [0.3 + l * 0.85, 0.26 + l * 0.72, 0.08 + l * 0.32]; }) : FJD ? tint(P.paintFoliageAtlas(), (a, b, c) => { const l = lum(a, b, c); return [0.45 + l * 0.5, 0.58 + l * 0.42, 0.62 + l * 0.38]; }) : P.paintFoliageAtlas(), w = cv.width, h = cv.height;
      const edge = VOLC ? [120, 72, 38] : DES ? [170, 150, 72] : FJD ? [170, 200, 210] : [92, 150, 58]; // Farbe für Ränder/Leerraum (Halmfarbe)
      const src = cv.getContext('2d').getImageData(0, 0, w, h).data;
      const out = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) {
        const sy = h - 1 - y; // Zeilen umdrehen, damit die Halme nach oben zeigen
        for (let x = 0; x < w; x++) {
          const i = (sy * w + x) * 4, o = (y * w + x) * 4;
          const a = src[i + 3];
          if (a < 200) { // Ränder und Leerraum: Farbe Richtung Halmgrün ziehen
            const t = a / 200;
            out[o] = src[i] * t + edge[0] * (1 - t); out[o + 1] = src[i + 1] * t + edge[1] * (1 - t); out[o + 2] = src[i + 2] * t + edge[2] * (1 - t);
          } else { out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2]; }
          out[o + 3] = a;
        }
      }
      const t = B.RawTexture.CreateRGBATexture(out, w, h, scene, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
      t.wrapU = t.wrapV = B.Texture.CLAMP_ADDRESSMODE;
      t.hasAlpha = true;
      return t;
    })();
    const grassMat = (name, wind) => {
      const m = new B.StandardMaterial(name, scene);
      m.diffuseTexture = atlas;
      m.transparencyMode = B.Material.MATERIAL_ALPHATEST;
      m.alphaCutOff = 0.42;
      m.specularColor = B.Color3.Black();
      m.backFaceCulling = false;
      if (wind) {
        try {
          new WindPlugin(m, { amp: 0.11, base: 0.0, range: 0.7, speed: 1.1 });
          m.onError = (effect, errors) => {
            console.warn('Gras-Wind nicht verfügbar:', errors);
            const plain = grassMat(name + 'Plain', false);
            for (const mesh of scene.meshes) if (mesh.material === m) mesh.material = plain;
          };
        } catch (e) { console.warn('Gras-Wind nicht verfügbar:', e.message); }
      }
      return m;
    };
    const mat = grassMat('grassMat', true);

    const card = (name, u0, u1, w, h, n) => {
      const pos = [], nor = [], uv = [], cl = [], ind = [];
      for (let c = 0; c < n; c++) {
        const a = (c / n) * Math.PI, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, o = pos.length / 3;
        pos.push(-dx, 0, -dz, dx, 0, dz, dx, h, dz, -dx, h, -dz);
        for (let k = 0; k < 4; k++) nor.push(0, 1, 0);
        uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
        cl.push(0.5, 0.52, 0.5, 1, 0.5, 0.52, 0.5, 1, 1, 1, 1, 1, 1, 1, 1, 1);
        ind.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      const m = new B.Mesh(name, scene);
      const vd = new B.VertexData();
      vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.colors = cl; vd.indices = ind;
      vd.applyToMesh(m);
      m.material = mat;
      m.isPickable = false;
      m.receiveShadows = true;
      noGlow.push(m);
      return m;
    };

    const { grassW, macroData, res, ppm } = maps;
    const half = res / 2;
    const sample = (x, z) => {
      const px = Math.min(res - 1, Math.max(0, Math.round(half + x * ppm))), py = Math.min(res - 1, Math.max(0, Math.round(half - z * ppm)));
      const i = py * res + px;
      return { g: grassW[i], m: [macroData[i * 4] / 255, macroData[i * 4 + 1] / 255, macroData[i * 4 + 2] / 255] };
    };
    const blocked = (x, z) => {
      if (L.water && (L.water(x, z) || L.onDeck(x, z))) return true; // Brücken-Arena: kein Gras auf Wasser/Brücke
      for (const o of L.obstacles) if (Math.hypot(o.x - x, o.z - z) < o.r + 0.2) return true;
      for (const p of L.ponds) if (((x - p.x) / (p.rx + 0.2)) ** 2 + ((z - p.z) / (p.rz + 0.2)) ** 2 < 1) return true;
      for (const q of L.ringRocks) if (Math.hypot(q.x - x, q.z - z) < q.s * 1.05) return true;
      for (const q of L.forest) if (Math.hypot(q.x - x, q.z - z) < 0.45 * q.s) return true;
      for (const q of L.pillars) if (Math.hypot(q.x - x, q.z - z) < 1.0) return true;
      for (const st of L.structures) if (Math.hypot(st.x - x, st.z - z) < (st.kind === 'nexus' ? 3.0 : 2.0)) return true;
      for (const q of L.cliffs) if (Math.hypot(q.x - x, q.z - z) < Math.max(q.w, q.d) * 0.55) return true;
      return false;
    };
    const fill = (mesh, list) => {
      const mtx = new Float32Array(list.length * 16), cb = new Float32Array(list.length * 4);
      list.forEach((q, i) => {
        const c = Math.cos(q.a), s = Math.sin(q.a), o = i * 16;
        mtx.set([c * q.sx, 0, -s * q.sx, 0, 0, q.sy, 0, 0, s * q.sx, 0, c * q.sx, 0, q.x, 0, q.z, 1], o);
        cb.set([q.c[0], q.c[1], q.c[2], 1], i * 4);
      });
      mesh.thinInstanceSetBuffer('matrix', mtx, 16, true);
      mesh.thinInstanceSetBuffer('color', cb, 4, true);
      mesh.thinInstanceRefreshBoundingInfo(false);
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.freezeWorldMatrix();
      return list.length;
    };

    const grass = [], flowers = [], reeds = [];
    let tries = 0;
    while (grass.length < 3400 && tries++ < 60000) {
      const x = (r() * 2 - 1) * (W / 2 - 1), z = (r() * 2 - 1) * (W / 2 - 1);
      const d = L.edge(x, z);
      if (d > 10) continue;
      const smp = sample(x, z);
      if (smp.g < 0.55) continue;
      const clump = P.fbm2(x * 0.45, z * 0.45, 2, 77);
      if (clump < 0.42 + (d > 3 ? 0.08 : 0)) continue;
      if (blocked(x, z)) continue;
      const v = 0.86 + r() * 0.24;
      const tint = smp.m.map((k) => Math.min(1.25, k * 1.6 * v));
      const big = 0.72 + r() * 0.45;
      const patch = P.fbm2(x * 0.17, z * 0.17, 2, 91) > 0.6 ? 0.45 : 0.07;
      if (r() < patch && d < 0) flowers.push({ x, z, a: r() * 6.3, sx: 0.9 + r() * 0.3, sy: 0.8 + r() * 0.4, c: smp.m.map((k) => Math.min(1.2, k * 1.65)) });
      else grass.push({ x, z, a: r() * 6.3, sx: big, sy: big * (0.8 + r() * 0.5), c: tint });
    }
    for (const p of L.ponds) {
      for (let i = 0; i < 46; i++) {
        const a = r() * Math.PI * 2, f = 0.95 + r() * 0.3;
        if (a > 1.0 && a < 2.1) continue; // eine Lücke zum Hineinlaufen
        const x = p.x + Math.cos(a) * p.rx * f, z = p.z + Math.sin(a) * p.rz * f;
        reeds.push({ x, z, a: r() * 6.3, sx: 0.8 + r() * 0.3, sy: 1.9 + r() * 1.0, c: [0.62 + r() * 0.1, 0.72, 0.48] });
      }
    }
    const grassMesh = card('grass', 0.0, 0.5, 0.62, 0.5, 3);
    const flowerMesh = card('flowers', 0.5, 1.0, 0.55, 0.42, 2);
    const reedMesh = card('reeds', 0.0, 0.5, 0.45, 0.6, 2);
    const counts = { grass: fill(grassMesh, grass), flowers: fill(flowerMesh, flowers), reeds: fill(reedMesh, reeds) };

    // ---------- flache Bodendetails (Laub, Klee, Moos, Zweige, Kiesel, Platten, Gänseblümchen, Wurzeln) ----------
    {
      const sdat = maps.splat.getContext('2d').getImageData(0, 0, res, res).data;
      const weights = (x, z) => {
        const px = Math.min(res - 1, Math.max(0, Math.round(half + x * ppm))), py = Math.min(res - 1, Math.max(0, Math.round(half - z * ppm)));
        const i = (py * res + px) * 4;
        return { g: sdat[i] / 255, d: sdat[i + 1] / 255, s: sdat[i + 2] / 255 };
      };
      const lists = P.DECAL_KINDS.map(() => []);
      const onFloor = (x, z) => {
        if (L.water && L.water(x, z)) return false;
        for (const p of L.ponds) if (((x - p.x) / (p.rx + 0.3)) ** 2 + ((z - p.z) / (p.rz + 0.3)) ** 2 < 1) return false;
        for (const o of L.obstacles) if (o.kind !== 'tree' && Math.hypot(o.x - x, o.z - z) < o.r * 0.8) return false;
        for (const st of L.structures) if (Math.hypot(st.x - x, st.z - z) < (st.kind === 'nexus' ? 2.0 : 1.2)) return false;
        return L.edge(x, z) < 0.9;
      };
      const addD = (kind, x, z, s) => { if (onFloor(x, z)) lists[kind].push({ x, z, s, a: r() * 6.3 }); };
      const rnd = (margin) => L.randInside(margin, r);
      const ep = (min, max) => L.bp(r(), min + r() * (max - min));
      const nn = (k) => Math.round(k * PF);
      for (const o of L.obstacles) {
        if (o.kind === 'tree') {
          addD(7, o.x, o.z, 2.6);
          for (let i = 0; i < 6; i++) { const a = r() * 6.3, d = 0.8 + r() * 1.3; addD(0, o.x + Math.cos(a) * d, o.z + Math.sin(a) * d, 0.9 + r() * 0.5); }
          for (let i = 0; i < 2; i++) { const a = r() * 6.3, d = 0.9 + r(); addD(3, o.x + Math.cos(a) * d, o.z + Math.sin(a) * d, 1 + r() * 0.3); }
        } else {
          for (let i = 0; i < 4; i++) { const a = r() * 6.3, d = o.r + 0.2 + r() * 0.7; addD(2, o.x + Math.cos(a) * d, o.z + Math.sin(a) * d, 0.9 + r() * 0.6); }
        }
      }
      for (let i = 0; i < nn(45); i++) { const p = ep(-0.5, 0.5); addD(r() < 0.5 ? 0 : 2, p.x, p.z, 1 + r() * 0.6); }
      for (let i = 0; i < nn(18); i++) { const p = ep(-0.6, 0.2); addD(3, p.x, p.z, 0.9 + r() * 0.4); }
      for (let i = 0; i < 20; i++) { const a = r() * 6.3, d = 4.3 + r() * 1.4; addD(5, Math.cos(a) * d, Math.sin(a) * d, 0.8 + r() * 0.4); }
      for (const sp of Object.values(L.spawns)) for (let i = 0; i < 6; i++) { const a = r() * 6.3, d = 2.4 + r() * 0.8; addD(5, sp.x + Math.cos(a) * d, sp.z + Math.sin(a) * d, 0.8 + r() * 0.3); }
      for (let i = 0; i < nn(12); i++) { const p = ep(0.2, 0.6); addD(5, p.x, p.z, 0.8 + r() * 0.3); }
      for (const st of L.structures) for (let i = 0; i < 5; i++) { const a = r() * 6.3, d = (st.kind === 'nexus' ? 3.2 : 2.3) + r() * 0.8; addD(5, st.x + Math.cos(a) * d, st.z + Math.sin(a) * d, 0.8 + r() * 0.3); }
      let tries = 0;
      const want = { 1: 70, 4: 70, 6: 55 };
      while (tries++ < 6000 && (lists[1].length < want[1] || lists[4].length < want[4] || lists[6].length < want[6])) {
        const [x, z] = rnd(0.5), w = weights(x, z);
        if (w.d > 0.45 && lists[4].length < want[4]) addD(4, x, z, 0.7 + r() * 0.4);
        else if (w.g > 0.75) {
          const patch = P.fbm2(x * 0.17, z * 0.17, 2, 91);
          if (patch > 0.58 && lists[6].length < want[6]) addD(6, x, z, 0.8 + r() * 0.4);
          else if (P.fbm2(x * 0.3, z * 0.3, 2, 55) > 0.55 && lists[1].length < want[1]) addD(1, x, z, 0.8 + r() * 0.5);
        }
      }
      // Bild hochladen: durchsichtige Ränder bekommen die Farbe ihres Feldes (keine dunklen Säume)
      const cv = P.paintDecalAtlas(), W2 = cv.width, H2 = cv.height, C = 256;
      const src = cv.getContext('2d').getImageData(0, 0, W2, H2).data;
      const avg = [];
      for (let k = 0; k < 8; k++) {
        let rr = 0, gg = 0, bb = 0, n = 0;
        for (let y = Math.floor(k / 4) * C; y < Math.floor(k / 4) * C + C; y += 2) for (let x = (k % 4) * C; x < (k % 4) * C + C; x += 2) {
          const i = (y * W2 + x) * 4; if (src[i + 3] > 200) { rr += src[i]; gg += src[i + 1]; bb += src[i + 2]; n++; }
        }
        avg.push(n ? [rr / n, gg / n, bb / n] : [90, 120, 60]);
      }
      const out = new Uint8Array(W2 * H2 * 4);
      for (let y = 0; y < H2; y++) {
        const sy = H2 - 1 - y;
        for (let x = 0; x < W2; x++) {
          const i = (sy * W2 + x) * 4, o = (y * W2 + x) * 4, a = src[i + 3], c = avg[Math.floor(sy / C) * 4 + Math.floor(x / C)];
          const t = Math.min(1, a / 200);
          out[o] = src[i] * t + c[0] * (1 - t); out[o + 1] = src[i + 1] * t + c[1] * (1 - t); out[o + 2] = src[i + 2] * t + c[2] * (1 - t); out[o + 3] = a;
        }
      }
      const dTex = B.RawTexture.CreateRGBATexture(out, W2, H2, scene, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
      dTex.wrapU = dTex.wrapV = B.Texture.CLAMP_ADDRESSMODE;
      dTex.hasAlpha = true;
      const dMat = new B.StandardMaterial('decalMat', scene);
      dMat.diffuseTexture = dTex;
      // 09.12.: Alpha-Test griff auf manchen Geräten nicht → Laub, Klee und Steinplatten erschienen als helle Vierecke.
      // Jetzt weich überblendet (Deckkraft aus dem Bild), das funktioniert überall.
      dMat.transparencyMode = B.Material.MATERIAL_ALPHABLEND;
      dMat.useAlphaFromDiffuseTexture = true;
      dMat.alphaCutOff = 0.45;
      dMat.specularColor = B.Color3.Black();
      dMat.zOffset = -1;
      lists.forEach((list, k) => {
        if (!list.length) return;
        const m = B.MeshBuilder.CreateGround('decal_' + P.DECAL_KINDS[k], { width: 1, height: 1 }, scene);
        const uv = m.getVerticesData(VB.UVKind), col = k % 4, row = Math.floor(k / 4);
        for (let i = 0; i < uv.length; i += 2) { uv[i] = (col + uv[i]) / 4; uv[i + 1] = (1 - row) * 0.5 + uv[i + 1] * 0.5; }
        m.setVerticesData(VB.UVKind, uv);
        m.material = dMat; m.isPickable = false; m.receiveShadows = true;
        const mtx = new Float32Array(list.length * 16), y = 0.015 + k * 0.002;
        list.forEach((q, i) => { const c = Math.cos(q.a) * q.s, sn = Math.sin(q.a) * q.s; mtx.set([c, 0, -sn, 0, 0, 1, 0, 0, sn, 0, c, 0, q.x, y, q.z, 1], i * 16); });
        m.thinInstanceSetBuffer('matrix', mtx, 16, true);
        m.thinInstanceRefreshBoundingInfo(false);
        m.alwaysSelectAsActiveMesh = true;
        m.freezeWorldMatrix();
        noGlow.push(m);
      });
    }
    return {
      setDensity(f) {
        grassMesh.thinInstanceCount = Math.max(1, Math.round(counts.grass * f));
        flowerMesh.thinInstanceCount = Math.max(1, Math.round(counts.flowers * Math.max(0.4, f)));
        grassMesh.setEnabled(f > 0.05);
      },
    };
  })();

  // ---------- Kristallhöhlen: dunkler Schlund mit violett leuchtendem Ring ----------
  const caveFx = [];
  if (caveMouths.length) {
    const dm = new B.StandardMaterial('caveDark', scene); dm.diffuseColor = col('#120a1e'); dm.specularColor = B.Color3.Black(); dm.emissiveColor = col('#2a0a4a');
    const gm2 = new B.StandardMaterial('caveGlow', scene); gm2.emissiveColor = col('#c070ff'); gm2.diffuseColor = B.Color3.Black(); gm2.disableLighting = true; gm2.alpha = 0.85;
    for (const p of caveMouths) {
      const disc = B.MeshBuilder.CreateDisc('caveDisc', { radius: 1.3, tessellation: 32 }, scene);
      disc.rotation.x = Math.PI / 2; disc.position.set(p.x, 0.05, p.z); disc.material = dm; disc.isPickable = false;
      const ring = B.MeshBuilder.CreateTorus('caveRing', { diameter: 2.6, thickness: 0.12, tessellation: 40 }, scene);
      ring.position.set(p.x, 0.08, p.z); ring.material = gm2; ring.isPickable = false;
      caveFx.push({ ring });
    }
  }

  // ---------- Wasser ----------
  const water = (() => {
    const nrm = makeTex('waterNormal', P.paintWaterNormal());
    const alphaTex = makeTex('pondAlpha', P.paintPondAlpha(), { wrap: false, alpha: true });
    const m = new B.StandardMaterial('waterMat', scene);
    let lavaTex = null;
    const anyLava = VOLC || L.ponds.some((p) => p.lava) || !!L.map.crater;
    if (anyLava) { // Lava: dunkle Kruste mit glühenden Rissen, leuchtet von selbst
      const cv = P.canvas ? P.canvas(256, 256) : document.createElement('canvas');
      cv.width = cv.height = 256;
      const g = cv.getContext('2d');
      if (g) {
        const lr = P.rng(77);
        const grd = g.createRadialGradient(128, 128, 10, 128, 128, 180); grd.addColorStop(0, '#ff8a20'); grd.addColorStop(1, '#c03410');
        g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 70; i++) { // dunkle Krustenschollen
          const x = lr() * 256, y = lr() * 256, rr = 8 + lr() * 26;
          g.fillStyle = `rgba(${40 + lr() * 30},${14 + lr() * 10},${8},${0.55 + lr() * 0.35})`;
          g.beginPath(); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2, d = rr * (0.7 + lr() * 0.5); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fill();
        }
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 40; i++) { const x = lr() * 256, y = lr() * 256; const gg = g.createRadialGradient(x, y, 0, x, y, 10 + lr() * 14); gg.addColorStop(0, 'rgba(255,220,90,0.55)'); gg.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = gg; g.fillRect(x - 30, y - 30, 60, 60); }
        lavaTex = makeTex('lavaTex', cv);
        lavaTex.uScale = lavaTex.vScale = 0.6;
      }
    }
    m.diffuseColor = col('#2c7a86');
    m.emissiveColor = col('#0c3240');
    m.specularColor = col('#fff4dc');
    m.specularPower = 140;
    m.bumpTexture = nrm;
    m.bumpTexture.level = 0.55;
    nrm.uScale = nrm.vScale = 2.2;
    m.opacityTexture = alphaTex;
    m.useSpecularOverAlpha = true;
    m.emissiveFresnelParameters = new B.FresnelParameters({ leftColor: col('#9fd8e6').scale(0.5), rightColor: B.Color3.Black(), bias: 0.1, power: 2.5 });
    if (VOLC) { m.diffuseColor = col('#3a6a70'); m.emissiveColor = col('#0a2a30'); } // Wasser im Glutkrater etwas dunkler
    // eigenes Lava-Material (Lava-Becken, Schlote und der Kratersee)
    let lm = null;
    if (anyLava) {
      lm = new B.StandardMaterial('lavaMat', scene);
      lm.diffuseColor = col('#ff9a50'); lm.specularColor = col('#ffd0a0'); lm.specularPower = 40;
      lm.emissiveColor = col('#ffffff');
      if (lavaTex) { lm.diffuseTexture = lavaTex; lm.emissiveTexture = lavaTex; } else lm.emissiveColor = col('#ff6a1a');
      lm.opacityTexture = alphaTex;
    }
    // Kristallwüste: Treibsand (Strudel aus dunklerem Sand, dreht sich langsam)
    let sm = null, sandTex = null;
    if (L.ponds.some((p) => p.sand)) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const g = cv.getContext('2d');
      if (g) {
        const grd = g.createRadialGradient(128, 128, 4, 128, 128, 128); grd.addColorStop(0, '#5a3c20'); grd.addColorStop(0.5, '#9a7244'); grd.addColorStop(1, '#c8a06a');
        g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
        g.lineCap = 'round';
        for (let arm = 0; arm < 4; arm++) { // Spiral-Rillen
          g.beginPath();
          for (let t = 0; t < 1; t += 0.01) { const a = arm * Math.PI / 2 + t * 7, d = 6 + t * 118; g.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); }
          g.strokeStyle = 'rgba(70,44,22,0.45)'; g.lineWidth = 7; g.stroke();
          g.strokeStyle = 'rgba(236,206,150,0.35)'; g.lineWidth = 2.5; g.stroke();
        }
        sandTex = makeTex('sandTex', cv, { wrap: false });
      }
      sm = new B.StandardMaterial('quicksandMat', scene);
      sm.diffuseColor = col('#ffffff'); sm.specularColor = B.Color3.Black();
      if (sandTex) sm.diffuseTexture = sandTex; else sm.diffuseColor = col('#9a7244');
      sm.opacityTexture = alphaTex;
    }
    // Sturmarchipel: Seekanäle (tiefes Wasser, Felsufer) und Steinbrücken darüber
    if (L.map.channels) {
      const cm = m.clone('channelMat'); cm.opacityTexture = null; cm.alpha = 0.95; cm.diffuseColor = col('#1f6a80'); cm.emissiveColor = col('#082a36');
      for (const c of L.map.channels) {
        const dx = c.b[0] - c.a[0], dz = c.b[1] - c.a[1], len = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
        const strip = B.MeshBuilder.CreateGround('channel', { width: len + 2.2, height: 2.8, subdivisions: 1 }, scene);
        strip.position.set((c.a[0] + c.b[0]) / 2, 0.035, (c.a[1] + c.b[1]) / 2); strip.rotation.y = -ang;
        strip.material = cm; strip.isPickable = false; noGlow.push(strip);
        const n = Math.round(len / 1.3);
        for (let i = 0; i <= n; i++) for (const side of [-1, 1]) { // Felsufer
          const t = i / n, x = c.a[0] + dx * t, z = c.a[1] + dz * t, nx = -dz / len, nz = dx / len;
          if ((L.map.bridges || []).some((b) => Math.hypot(b.x - x, b.z - z) < 2.2)) continue;
          rock(x + nx * side * 1.55, z + nz * side * 1.55, 0.28 + r() * 0.22, { small: true, sink: 0.15, flat: 0.7, moss: 0.5 });
        }
      }
      const deckM = new B.StandardMaterial('archBridge', scene); deckM.diffuseTexture = makeTex('archBridgeTex', tiles.stone); deckM.diffuseTexture.uScale = 2; deckM.diffuseTexture.vScale = 1.4; deckM.specularColor = B.Color3.Black(); deckM.diffuseColor = col('#cfc8b8');
      for (const b of L.map.bridges || []) {
        const deck = B.MeshBuilder.CreateBox('archDeck', { width: 2.6, height: 0.35, depth: 4.2 }, scene); // quer über den Kanal
        deck.position.set(b.x, 0.12, b.z); deck.rotation.y = -b.a; deck.material = deckM; deck.receiveShadows = true; deck.isPickable = false;
        for (const side of [-1, 1]) {
          const rail = B.MeshBuilder.CreateBox('archRail', { width: 0.22, height: 0.5, depth: 4.2 }, scene);
          rail.position.set(b.x + Math.cos(b.a) * side * 1.2, 0.5, b.z + Math.sin(b.a) * side * 1.2); rail.rotation.y = -b.a; rail.material = deckM; rail.isPickable = false;
          shadowGen.addShadowCaster(rail);
        }
      }
    }
    // Frostfjord: Eisfläche (hell, glänzend, mit Rissen)
    let im = null;
    if (L.ponds.some((p) => p.ice)) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const g = cv.getContext('2d');
      let iceTex = null;
      if (g) {
        const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128); grd.addColorStop(0, '#9fd6f0'); grd.addColorStop(1, '#dff4ff');
        g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
        const ir = P.rng(91);
        g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.4;
        for (let i = 0; i < 22; i++) { let x = ir() * 256, y = ir() * 256; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (ir() - 0.5) * 60; y += (ir() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
        g.strokeStyle = 'rgba(60,120,160,0.35)'; g.lineWidth = 1;
        for (let i = 0; i < 14; i++) { let x = ir() * 256, y = ir() * 256; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (ir() - 0.5) * 50; y += (ir() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
        iceTex = makeTex('iceTex', cv, { wrap: false });
      }
      im = new B.StandardMaterial('iceMat', scene);
      if (iceTex) im.diffuseTexture = iceTex; else im.diffuseColor = col('#cfefff');
      im.specularColor = col('#ffffff'); im.specularPower = 90; im.emissiveColor = col('#2a4a60');
      im.opacityTexture = alphaTex;
    }
    const shoreMat = (name, hex, add) => { const sm2 = new B.StandardMaterial(name, scene); sm2.disableLighting = true; sm2.emissiveColor = col(hex); sm2.diffuseColor = B.Color3.Black(); sm2.specularColor = B.Color3.Black(); sm2.backFaceCulling = false; sm2.alpha = 0.99; if (add) sm2.alphaMode = B.Constants.ALPHA_ADD; return sm2; };
    const shoreMats = { foam: shoreMat('foamMat', '#e8f6f2', false), lava: shoreMat('lavaRimMat', '#ff8a2a', true), ice: shoreMat('frostMat', '#f4fbff', false) };
    shoreMats.foam.alpha = 0.7; shoreMats.ice.alpha = 0.8;
    const meshes = L.ponds.map((p, i) => {
      const d = B.MeshBuilder.CreateDisc('pond' + i, { radius: 1, tessellation: 48, updatable: true }, scene);
      // unregelmäßiges Ufer statt Kreis und tiefe (dunkle) Mitte, flacher (hellerer) Rand
      const pos = d.getVerticesData(VB.PositionKind), cols = [];
      const s1 = r() * 6.3, s2 = r() * 6.3;
      for (let k = 0; k < pos.length; k += 3) {
        const x = pos[k], y = pos[k + 1], rr = Math.hypot(x, y);
        if (rr > 0.01) { const a = Math.atan2(y, x), f = 1 + 0.11 * Math.sin(3 * a + s1) + 0.06 * Math.sin(5 * a + s2); pos[k] = x * f; pos[k + 1] = y * f; }
        const deep = rr > 0.01 ? 1.3 : 0.3; // 08.12.: tiefere, dunklere Mitte
        cols.push(deep * 0.95, deep, deep * 1.02, 1);
      }
      d.updateVerticesData(VB.PositionKind, pos);
      d.setVerticesData(VB.ColorKind, cols);
      finish(d, { x: p.x, y: 0.045, z: p.z, sx: p.rx + 0.15, sy: p.rz + 0.15, rx: Math.PI / 2 });
      const lava = (p.lava || (VOLC && !L.map.crater)) && lm; // (alter Vulkan ohne Krater: alle Becken Lava)
      d.material = p.ice && im ? im : p.sand && sm ? sm : lava ? lm : m; d.isPickable = false; d.receiveShadows = true;
      if (!lava) noGlow.push(d); // Lava darf leuchten (Glüh-Effekt)
      // 08.12.: Uferkante – Schaum (Wasser), glühender Rand (Lava), Reif (Eis); folgt genau der Uferform
      if (!p.sand) {
        const N = 64, rp = [], rc = [], ri = [], RX = p.rx + 0.15, RZ = p.rz + 0.15;
        const rings = lava ? [[0.86, 0], [0.97, 0.85], [1.03, 0.9], [1.16, 0]] : p.ice ? [[0.9, 0], [0.99, 0.7], [1.08, 0]] : [[0.88, 0], [0.95, 0.55], [0.99, 0.95], [1.03, 0.6], [1.09, 0]];
        for (let j = 0; j <= N; j++) {
          const a = (j / N) * Math.PI * 2, f = 1 + 0.11 * Math.sin(3 * a + s1) + 0.06 * Math.sin(5 * a + s2);
          const wob = 0.75 + 0.25 * Math.sin(a * 11 + s1 * 3) * Math.sin(a * 7 + s2);
          for (const [k, al] of rings) { rp.push(p.x + Math.cos(a) * f * k * RX, 0.055, p.z + Math.sin(a) * f * k * RZ); rc.push(1, 1, 1, al * wob); }
        }
        const nr = rings.length;
        for (let j = 0; j < N; j++) for (let k = 0; k < nr - 1; k++) { const q = j * nr + k; ri.push(q, q + nr, q + 1, q + 1, q + nr, q + nr + 1); }
        const ring = new B.Mesh('shore' + i, scene), vd = new B.VertexData();
        vd.positions = rp; vd.colors = rc; vd.indices = ri; vd.normals = rp.map((_, k) => (k % 3 === 1 ? 1 : 0)); vd.applyToMesh(ring);
        ring.hasVertexAlpha = true; ring.material = lava ? shoreMats.lava : p.ice ? shoreMats.ice : shoreMats.foam; ring.isPickable = false;
        if (!lava) noGlow.push(ring);
      }
      return d;
    });
    // Glutkrater: Lava-See in der Mitte (nicht begehbar), darum Felsrand und spitze Basaltnadeln
    if (L.map.crater && lm) {
      const C0 = L.map.crater;
      const lake = B.MeshBuilder.CreateDisc('craterLake', { radius: 1, tessellation: 56 }, scene);
      finish(lake, { x: C0.x, y: 0.06, z: C0.z, sx: C0.r * 0.82, sy: C0.r * 0.82, rx: Math.PI / 2 });
      const lm2 = lm.clone('craterLava'); lm2.opacityTexture = null;
      lake.material = lm2; lake.isPickable = false;
    }
    return { m, nrm, meshes, lavaTex, sandTex, shoreMats };
  })();

  // ---------- Brücken-Arena: Brücke, Ufer, Wasser ----------
  if (L.map.bridge) {
    const SX = L.shoreX, HZ = L.deckHZ, WL = -0.9; // Wasserhöhe
    ground.isVisible = false; // bleibt nur zum Antippen (PC) – sichtbar sind Ufer und Brücke
    // Ufer: zwei Bodenstücke mit dem gemalten Boden (UV = Weltposition, wie beim großen Boden)
    for (const sx of [-1, 1]) {
      const w = W / 2 - SX;
      const g = B.MeshBuilder.CreateGround('shore', { width: w, height: W, subdivisions: 2 }, scene);
      g.position.x = sx * (SX + w / 2);
      const pos = g.getVerticesData(VB.PositionKind), uv = [];
      for (let i = 0; i < pos.length; i += 3) uv.push((pos[i] + g.position.x) / W + 0.5, pos[i + 2] / W + 0.5);
      g.setVerticesData(VB.UVKind, uv);
      g.material = ground.material; g.receiveShadows = true; g.isPickable = false;
      groundParts.push(g); noGlow.push(g);
    }
    // Brückenboden: Steinplatten
    const deckTex = makeTex('deckTex', tiles.stone);
    deckTex.uScale = (2 * SX) / 2.6; deckTex.vScale = (2 * HZ) / 2.6;
    const dm = new B.StandardMaterial('deckMat', scene);
    dm.diffuseTexture = deckTex; dm.diffuseColor = col('#d9cdb4'); dm.specularColor = B.Color3.Black();
    const deck = B.MeshBuilder.CreateGround('deck', { width: 2 * SX + 0.4, height: 2 * HZ, subdivisions: 1 }, scene);
    deck.position.y = 0.01; deck.material = dm; deck.receiveShadows = true; deck.isPickable = false;
    noGlow.push(deck);
    // Wasser unter der Brücke (große Fläche, leicht bewegte Oberfläche)
    const wn = makeTex('bridgeWaterNrm', P.paintWaterNormal());
    wn.uScale = wn.vScale = 16;
    const wm = new B.StandardMaterial('bridgeWaterMat', scene);
    wm.diffuseColor = col('#2a6f80'); wm.emissiveColor = col('#0b2f3c');
    wm.specularColor = col('#fff4dc'); wm.specularPower = 120;
    wm.bumpTexture = wn; wn.level = 0.5;
    wm.emissiveFresnelParameters = new B.FresnelParameters({ leftColor: col('#9fd8e6').scale(0.45), rightColor: B.Color3.Black(), bias: 0.1, power: 2.5 });
    const sea = B.MeshBuilder.CreateGround('bridgeWater', { width: 2 * SX + 4, height: W, subdivisions: 1 }, scene);
    sea.position.y = WL; sea.material = wm; sea.isPickable = false; sea.receiveShadows = true;
    noGlow.push(sea);
    water.bridge = { wn, sea };
  }

  // ---------- Leuchtende Runen und Startfelder ----------
  const decal = (name, cv, x, z, size, alpha) => {
    const t = makeTex(name + 'Tex', cv, { wrap: false });
    const m = new B.StandardMaterial(name + 'Mat', scene);
    m.disableLighting = true;
    m.diffuseColor = B.Color3.Black();
    m.specularColor = B.Color3.Black();
    m.emissiveTexture = t;
    m.alphaMode = B.Constants.ALPHA_ADD;
    m.alpha = alpha;
    m.zOffset = -2;
    m.fogEnabled = false;
    const g = B.MeshBuilder.CreateGround(name, { width: size, height: size }, scene);
    g.position.set(x, 0.03, z);
    g.material = m; g.isPickable = false;
    noGlow.push(g);
    return { mesh: g, mat: m, base: alpha };
  };
  const runes = decal('runes', P.paintRunes(512, '#ffcf7a'), 0, 0, 7.4, 0.55);
  const spawnDecals = L.map.royale ? [] : [
    decal('spawnBlue', P.paintSpawnRing(256, '#5aa8ff'), L.spawns.blue.x, L.spawns.blue.z, 5.4, 0.7),
    decal('spawnRed', P.paintSpawnRing(256, '#ff6a50'), L.spawns.red.x, L.spawns.red.z, 5.4, 0.7),
  ];

  // Feuer-Emitter an den Feuerschalen
  const torches = L.braziers.map((b) => { const em = new B.Mesh('torchEmitter', scene); em.position.set(b.x, 1.4, b.z); return em; });

  // ---------- Steuerung ----------
  let glow = null;
  let torchFx = [];
  let t = 0;
  return {
    ground, sun, shadowGen, merged,
    setShadows(on, high) {
      sun.shadowEnabled = on;
      if (engine.webGLVersion >= 2) shadowGen.filteringQuality = high ? B.ShadowGenerator.QUALITY_MEDIUM : B.ShadowGenerator.QUALITY_LOW;
    },
    setGlow(on, size = 256) {
      if (glow) { glow.dispose(); glow = null; }
      if (on) {
        glow = new B.GlowLayer('glow', scene, { mainTextureFixedSize: size, blurKernelSize: size > 256 ? 32 : 16 });
        glow.intensity = 0.7;
        // Nur echte Leuchtteile leuchten. Haut/Körper der Figuren haben einen Rand-Glanz (Fresnel),
        // den die Leuchtschicht nicht kennt – sie würde sonst die ganze Figur weiß überstrahlen.
        glow.customEmissiveColorSelector = (mesh, subMesh, material, result) => {
          const c = material && material.emissiveColor;
          if (!c || material.emissiveFresnelParameters || material.metadata?.noGlow) result.set(0, 0, 0, 0);
          else result.set(c.r, c.g, c.b, 1);
        };
        for (const m of noGlow) glow.addExcludedMesh(m);
      }
    },
    setDetail(q) { veg.setDensity((q.grass ?? 1) * (VOLC ? 0.45 : DES ? 0.3 : TMP ? 1.15 : FJD ? 0.5 : 1)); }, // Vulkan: nur wenig verdorrtes Gras
    // Steht der Spieler im Gebüsch, wird genau dieses Gebüsch halb durchsichtig
    setActiveBrush(i) { activeBrush = i ?? -1; },
    stopTorches() { torchFx.forEach((f) => effects.retire(f, 0.1)); torchFx = []; },
    startTorches() {
      torchFx.forEach((f) => effects.retire(f, 0.3));
      torchFx = torches.map((em) => effects.stream(em, { rate: 45, capacity: 60, radius: 0.22, minSize: 0.22, maxSize: 0.55, minLife: 0.25, maxLife: 0.6, rise: 2.2 }));
      torchFx.push(...lanternEmitters.map((em) => effects.stream(em, { rate: 10, capacity: 16, radius: 0.06, minSize: 0.1, maxSize: 0.2, minLife: 0.2, maxLife: 0.4, rise: 1.2 })));
      torchFx.push(...crystalEmitters.map((em) => effects.stream(em, { colors: DES ? ['#4a1b8a', '#c05fff', '#f4e8ff'] : ['#1b4f8a', '#5fd8ff', '#e8fbff'], rate: 6, capacity: 16, radius: 0.6, minSize: 0.05, maxSize: 0.13, minLife: 1.2, maxLife: 2.2, rise: 0.35, power: 0.05 })));
    },
    update(dt) {
      t += dt;
      brushMeshes.forEach((m, i) => {
        if (!m) return;
        const want = i === activeBrush ? 0.42 : 1;
        if (m.visibility !== want) m.visibility = Math.abs(m.visibility - want) < 0.02 ? want : m.visibility + (want - m.visibility) * Math.min(1, dt * 8);
      });
      water.nrm.uOffset += dt * 0.018;
      if (water.shoreMats) { water.shoreMats.foam.alpha = 0.62 + Math.sin(t * 1.4) * 0.14; water.shoreMats.lava.alpha = 0.75 + Math.sin(t * 2.1) * 0.2; } // Schaum schwappt, Lava-Rand pulsiert
      water.nrm.vOffset += dt * 0.011;
      if (water.lavaTex) { water.lavaTex.uOffset += dt * 0.01; water.lavaTex.vOffset += dt * 0.006; }
      if (water.sandTex) water.sandTex.wAng += dt * 0.35; // Treibsand-Strudel dreht sich
      for (const cm of caveFx) { cm.t = (cm.t || 0) + dt; cm.ring.scaling.setAll(1 + Math.sin(cm.t * 2.4) * 0.08); cm.ring.rotation.y += dt * 0.6; }
      if (water.bridge) { water.bridge.wn.uOffset += dt * 0.012; water.bridge.wn.vOffset -= dt * 0.008; }
      runes.mat.alpha = runes.base * (0.78 + Math.sin(t * 1.4) * 0.22);
      glowPools.alpha = 0.3 + Math.sin(t * 7.3) * 0.02 + Math.sin(t * 13.1) * 0.015;
      for (const d of spawnDecals) d.mat.alpha = d.base * (0.85 + Math.sin(t * 2 + d.mesh.position.x) * 0.15);
      if (splat) { splat.cloudOffset[0] = t * 0.0035; splat.cloudOffset[1] = t * 0.002; }
    },
  };
}
