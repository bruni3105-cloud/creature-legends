// ALTE Arena (Ersatz, falls die neue Arena auf einem Gerät nicht startet).
// Felsen, Kristalle und Bäume sind aus einfachen Formen gebaut (PLATZHALTER), später durch Modelle ersetzbar.
import { ARENA } from '../data/config.js';

const BJ = () => window.BABYLON;
const col = (hex) => BJ().Color3.FromHexString(hex);

// kleiner, wiederholbarer Zufallsgenerator, damit die Arena immer gleich aussieht
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function paintGround(scene) {
  const B = BJ();
  const size = 1024, half = size / 2, worldSize = 70, ppm = size / worldSize;
  const tex = new B.DynamicTexture('groundTex', { width: size, height: size }, scene, true);
  const g = tex.getContext();
  const r = rng(7);
  // Wiese
  const base = g.createRadialGradient(half, half, 30, half, half, half);
  base.addColorStop(0, '#5c8f45');
  base.addColorStop(0.45, '#4a7a3b');
  base.addColorStop(0.62, '#3c6234');
  base.addColorStop(0.75, '#2f3b2a');
  base.addColorStop(1, '#1e2420');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  // Grasflecken
  for (let i = 0; i < 2600; i++) {
    const x = r() * size, y = r() * size;
    const l = 40 + r() * 25;
    g.fillStyle = `hsla(${95 + r() * 30}, ${35 + r() * 20}%, ${l * (Math.hypot(x - half, y - half) < ARENA.radius * ppm ? 1 : 0.55)}%, ${0.18 + r() * 0.22})`;
    g.beginPath(); g.ellipse(x, y, 2 + r() * 7, 1 + r() * 4, r() * Math.PI, 0, Math.PI * 2); g.fill();
  }
  // Steinweg-Ring am Arenarand
  const R = ARENA.radius * ppm;
  g.lineWidth = 2.2 * ppm;
  g.strokeStyle = 'rgba(120,112,98,0.55)';
  g.beginPath(); g.arc(half, half, R + 0.6 * ppm, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2, rr = R + (r() - 0.3) * 1.6 * ppm;
    g.fillStyle = `rgba(${150 + r() * 40},${142 + r() * 35},${125 + r() * 30},${0.35 + r() * 0.4})`;
    g.beginPath(); g.ellipse(half + Math.cos(a) * rr, half + Math.sin(a) * rr, 3 + r() * 6, 2 + r() * 4, a, 0, Math.PI * 2); g.fill();
  }
  // Runenkreis in der Mitte
  g.strokeStyle = 'rgba(255,214,140,0.35)';
  g.lineWidth = 3;
  for (const rad of [3.2, 4.2]) { g.beginPath(); g.arc(half, half, rad * ppm, 0, Math.PI * 2); g.stroke(); }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath(); g.moveTo(half + Math.cos(a) * 3.2 * ppm, half + Math.sin(a) * 3.2 * ppm); g.lineTo(half + Math.cos(a) * 4.2 * ppm, half + Math.sin(a) * 4.2 * ppm); g.stroke();
  }
  // Startfelder
  for (const [k, c] of [['blue', '90,160,255'], ['red', '255,110,90']]) {
    const sp = ARENA.spawns[k];
    const x = half + sp.x * ppm, y = half - sp.z * ppm;
    const gr = g.createRadialGradient(x, y, 0, x, y, 2.6 * ppm);
    gr.addColorStop(0, `rgba(${c},0.45)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 2.6 * ppm, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(${c},0.6)`; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 1.8 * ppm, 0, Math.PI * 2); g.stroke();
  }
  tex.update();
  tex.anisotropicFilteringLevel = 8;
  return { tex, worldSize };
}

export function createClassicArena(scene, engine, effects) {
  const B = BJ();
  const fogCol = col('#1a1f38');
  scene.clearColor = new B.Color4(fogCol.r, fogCol.g, fogCol.b, 1);
  scene.ambientColor = new B.Color3(0.25, 0.25, 0.3);
  scene.fogMode = B.Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.016;
  scene.fogColor = fogCol;

  // Licht
  const hemi = new B.HemisphericLight('hemi', new B.Vector3(0, 1, 0), scene);
  hemi.intensity = 0.55;
  hemi.diffuse = col('#bcd0ff');
  hemi.groundColor = col('#3a2c3a');
  const sun = new B.DirectionalLight('sun', new B.Vector3(-0.45, -1, 0.4), scene);
  sun.position = new B.Vector3(18, 34, -16);
  sun.intensity = 1.55;
  sun.diffuse = col('#ffe2b8');
  sun.specular = col('#ffdcae');
  const rimLight = new B.DirectionalLight('rim', new B.Vector3(0.5, -0.6, -0.8), scene);
  rimLight.intensity = 0.35;
  rimLight.diffuse = col('#7f9cff');
  rimLight.specular = B.Color3.Black();

  // Schatten
  const shadowGen = new B.ShadowGenerator(2048, sun);
  shadowGen.bias = 0.0006;
  shadowGen.normalBias = 0.02;
  if (engine.webGLVersion >= 2) {
    shadowGen.usePercentageCloserFiltering = true;
    shadowGen.filteringQuality = B.ShadowGenerator.QUALITY_LOW;
  } else {
    shadowGen.usePoissonSampling = true;
  }
  sun.shadowMinZ = 1; sun.shadowMaxZ = 80;
  sun.autoCalcShadowZBounds = true;

  // Boden
  const { tex, worldSize } = paintGround(scene);
  const ground = B.MeshBuilder.CreateGround('ground', { width: worldSize, height: worldSize, subdivisions: 1 }, scene);
  const gm = new B.StandardMaterial('groundMat', scene);
  gm.diffuseTexture = tex;
  gm.specularColor = new B.Color3(0.03, 0.03, 0.03);
  ground.material = gm;
  ground.receiveShadows = true;

  const r = rng(42);
  const groups = {}; // Formen nach Material sammeln und zusammenfügen (weniger Zeichenaufrufe = schneller)
  const mats = {
    rock: Object.assign(new B.StandardMaterial('rockMat', scene), { diffuseColor: col('#7a7f93'), specularColor: new B.Color3(0.08, 0.08, 0.1) }),
    rockDark: Object.assign(new B.StandardMaterial('rockDarkMat', scene), { diffuseColor: col('#4e5163'), specularColor: new B.Color3(0.05, 0.05, 0.06) }),
    moss: Object.assign(new B.StandardMaterial('mossMat', scene), { diffuseColor: col('#5f8f43'), specularColor: B.Color3.Black() }),
    trunk: Object.assign(new B.StandardMaterial('trunkMat', scene), { diffuseColor: col('#5b3d2a'), specularColor: B.Color3.Black() }),
    leaf: Object.assign(new B.StandardMaterial('leafMat', scene), { diffuseColor: col('#3f7d4a'), specularColor: new B.Color3(0.04, 0.06, 0.04) }),
    leaf2: Object.assign(new B.StandardMaterial('leaf2Mat', scene), { diffuseColor: col('#2f6440'), specularColor: B.Color3.Black() }),
    crystal: Object.assign(new B.StandardMaterial('crystalMat', scene), { diffuseColor: col('#5fd8ff'), emissiveColor: col('#2b7fd1'), specularColor: B.Color3.White(), specularPower: 64, alpha: 0.92 }),
    stone: Object.assign(new B.StandardMaterial('stoneMat', scene), { diffuseColor: col('#8e8676'), specularColor: B.Color3.Black() }),
  };
  const put = (key, mesh, cast = true) => { (groups[key] ||= { list: [], cast }).list.push(mesh); };

  const rock = (x, z, s, key = 'rock') => {
    const m = B.MeshBuilder.CreateIcoSphere('rock', { radius: s, subdivisions: 1, flat: true }, scene);
    m.scaling.set(1 + r() * 0.3, 0.7 + r() * 0.5, 1 + r() * 0.3);
    m.rotation.set(r() * 0.4, r() * Math.PI * 2, r() * 0.4);
    m.position.set(x, s * 0.45, z);
    put(key, m);
    if (s > 0.8 && r() < 0.7) {
      const moss = B.MeshBuilder.CreateIcoSphere('moss', { radius: s * 0.7, subdivisions: 1, flat: true }, scene);
      moss.scaling.set(1.1, 0.35, 1.1);
      moss.position.set(x, s * 0.45 + s * 0.55, z);
      moss.rotation.y = r() * 3;
      put('moss', moss, false);
    }
  };
  const tree = (x, z, s = 1) => {
    const t = B.MeshBuilder.CreateCylinder('trunk', { height: 2.2 * s, diameterTop: 0.25 * s, diameterBottom: 0.45 * s, tessellation: 7 }, scene);
    t.position.set(x, 1.1 * s, z);
    put('trunk', t);
    for (let i = 0; i < 3; i++) {
      const c = B.MeshBuilder.CreateIcoSphere('crown', { radius: (1.25 - i * 0.28) * s, subdivisions: 1, flat: true }, scene);
      c.position.set(x + (r() - 0.5) * 0.3, (2.1 + i * 0.85) * s, z + (r() - 0.5) * 0.3);
      c.scaling.y = 0.85;
      c.rotation.y = r() * 3;
      put(i % 2 ? 'leaf2' : 'leaf', c);
    }
  };
  const crystal = (x, z) => {
    for (let i = 0; i < 6; i++) {
      const m = B.MeshBuilder.CreatePolyhedron('cr', { type: 1, size: 0.35 + r() * 0.25 }, scene);
      m.scaling.set(0.6, 2.2 + r() * 1.4, 0.6);
      const a = r() * Math.PI * 2, d = i === 0 ? 0 : 0.35 + r() * 0.35;
      m.position.set(x + Math.cos(a) * d, 0.6 + r() * 0.3, z + Math.sin(a) * d);
      m.rotation.set((r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6);
      put('crystal', m);
    }
    rock(x, z, 0.7, 'rockDark');
  };

  // Hindernisse aus den Arena-Daten
  for (const o of ARENA.obstacles) {
    if (o.kind === 'rock') { rock(o.x, o.z, o.r * 0.95); rock(o.x + o.r * 0.6, o.z - o.r * 0.4, o.r * 0.5, 'rockDark'); }
    else if (o.kind === 'crystal') crystal(o.x, o.z);
    else if (o.kind === 'tree') tree(o.x, o.z, 1);
  }

  // Felsrand rund um die Arena
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + r() * 0.05;
    const d = ARENA.radius + 1.4 + r() * 1.2;
    rock(Math.cos(a) * d, Math.sin(a) * d, 0.9 + r() * 0.9, r() < 0.5 ? 'rock' : 'rockDark');
  }
  // Wald außen herum
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + r() * 0.1;
    const d = ARENA.radius + 4.5 + r() * 6;
    tree(Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 0.6);
  }

  // Fackeln an den Startfeldern
  const torches = [];
  for (const k of ['blue', 'red']) {
    const sp = ARENA.spawns[k];
    for (const dz of [-2.4, 2.4]) {
      const x = sp.x + (k === 'blue' ? -1.2 : 1.2), z = sp.z + dz;
      const p = B.MeshBuilder.CreateCylinder('torch', { height: 1.3, diameterTop: 0.5, diameterBottom: 0.65, tessellation: 8 }, scene);
      p.position.set(x, 0.65, z);
      put('stone', p);
      const em = new B.Mesh('torchEmitter', scene);
      em.position.set(x, 1.45, z);
      torches.push(em);
    }
  }

  // Formen zusammenfügen
  const merged = [];
  for (const [key, gdef] of Object.entries(groups)) {
    const m = B.Mesh.MergeMeshes(gdef.list, true, true);
    if (!m) continue;
    m.material = mats[key];
    m.receiveShadows = key !== 'crystal';
    m.isPickable = false;
    m.freezeWorldMatrix();
    if (gdef.cast) shadowGen.addShadowCaster(m, false);
    merged.push(m);
  }
  ground.freezeWorldMatrix();

  // Leuchten (Kristalle, Feuer)
  let glow = null;
  let torchFx = [];

  const arena = {
    ground, sun, shadowGen, merged, classic: true, update() {}, setDetail() {},
    setShadows(on, high) {
      sun.shadowEnabled = on;
      if (engine.webGLVersion >= 2) shadowGen.filteringQuality = high ? B.ShadowGenerator.QUALITY_MEDIUM : B.ShadowGenerator.QUALITY_LOW;
    },
    setGlow(on, size = 256) {
      if (glow) { glow.dispose(); glow = null; }
      if (on) {
        glow = new B.GlowLayer('glow', scene, { mainTextureFixedSize: size, blurKernelSize: size > 256 ? 32 : 16 });
        glow.intensity = 0.7;
        glow.addExcludedMesh(ground);
      }
    },
    startTorches() {
      torchFx.forEach((t) => effects.retire(t, 0.3));
      torchFx = torches.map((em) => effects.stream(em, { rate: 45, capacity: 60, radius: 0.18, minSize: 0.2, maxSize: 0.5, minLife: 0.25, maxLife: 0.55, rise: 2.2 }));
    },
  };
  return arena;
}
