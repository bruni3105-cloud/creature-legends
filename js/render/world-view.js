// Verbindet Spielzustand und 3D-Darstellung: erzeugt Figuren, Geschosse und Zonen,
// und reagiert auf Ereignisse (Treffer, Fähigkeiten, Level, Entwicklung).
import { ELEMENT_UI } from '../ui/ability-icons.js';
import { ELEMENTS } from '../data/elements.js';
import { ARENA } from '../data/config.js';
import { CreatureView } from './creature-view.js';
import { UnitView } from './unit-view.js';
import { spotted } from '../game/vision.js';
import { ITEMS } from '../data/items.js';
import { royaleTeamName } from '../game/royale.js';

const BJ = () => window.BABYLON;

export function createWorldView({ scene, engine, arena, effects, camera, hud, playerId }) {
  const B = BJ();
  const ctx = { shadowGen: arena.shadowGen, effects, isMe: (id) => id === playerId };
  const creatures = new Map();
  const projectiles = new Map();
  const zones = new Map();
  const bolts = new Map();
  let shieldMsgT = 0;
  const projMats = {};
  const v3 = (x, y, z) => new B.Vector3(x, y, z);
  const colsOf = (el) => ELEMENTS[el].fx;

  const OUTLINE = new B.Color3(1, 0.92, 0.55);
  function projMat(hex) {
    if (!projMats[hex]) projMats[hex] = hex.endsWith('_h') ? effects.glowMat('projHalo', hex.slice(0, -2), 0.28) : effects.glowMat('proj' + hex, hex, 1);
    return projMats[hex];
  }

  // ---------- Ziel-Anzeigen am Boden ----------
  const aim = (() => {
    const mat = effects.glowMat('aimMat', '#9fe7ff', 0.38);
    const fillMat = effects.glowMat('aimFill', '#9fe7ff', 0.16);
    const line = B.MeshBuilder.CreatePlane('aimLine', { width: 1, height: 1 }, scene);
    line.rotation.x = Math.PI / 2; line.bakeCurrentTransformIntoVertices();
    line.material = mat; line.isPickable = false; line.setEnabled(false);
    const lines = [line, ...[1, 2, 3, 4].map(() => { const m = line.clone('aimL'); m.setEnabled(false); return m; })];
    const circle = B.MeshBuilder.CreateDisc('aimCircle', { radius: 1, tessellation: 48 }, scene);
    circle.rotation.x = Math.PI / 2; circle.bakeCurrentTransformIntoVertices();
    circle.material = fillMat; circle.isPickable = false; circle.setEnabled(false);
    const ring = B.MeshBuilder.CreateTorus('rangeRing', { diameter: 2, thickness: 0.05, tessellation: 64 }, scene);
    ring.material = mat; ring.isPickable = false; ring.setEnabled(false);
    let cone = null, coneKey = '';
    const all = () => [...lines, circle, ring, cone].filter(Boolean);
    return {
      hide() { all().forEach((m) => m.setEnabled(false)); },
      show(e, ab, aimInfo, stage, cancel) {
        this.hide();
        const c = B.Color3.FromHexString(cancel ? '#ff6b7a' : '#9fe7ff');
        mat.emissiveColor = c; fillMat.emissiveColor = c;
        const area = ab.type === 'pattern' ? stage.area : 1;
        const ind = ab.indicator || {};
        const a = Math.atan2(aimInfo.z, aimInfo.x);
        const placeLine = (m, ang, len, width) => {
          m.setEnabled(true);
          m.scaling.set(width, 1, len);
          m.rotation.y = Math.PI / 2 - ang;
          m.position.set(e.x + Math.cos(ang) * len / 2, 0.06, e.z + Math.sin(ang) * len / 2);
        };
        const placeCircle = (x, z, r) => { circle.setEnabled(true); circle.scaling.set(r, 1, r); circle.position.set(x, 0.05, z); };
        switch (ind.shape) {
          case 'line': placeLine(lines[0], a, ind.len * (ab.type === 'pattern' ? area : 1), ind.width || 0.5); break;
          case 'rect': placeLine(lines[0], a, ind.len * area, ind.width * area); break;
          case 'fan': {
            const n = (e.stage > 0 && ab.steps?.[0]?.evolvedN) || ind.n;
            for (let i = 0; i < Math.min(n, lines.length); i++) placeLine(lines[i], a + (i - (n - 1) / 2) * ind.spread * (n > 3 ? 0.75 : 1), ind.len, 0.4);
            break;
          }
          case 'cone': {
            const key = ind.len * area + ':' + ind.half;
            if (coneKey !== key) {
              cone?.dispose();
              const arc = Math.min(1, (2 * ind.half) / (Math.PI * 2));
              cone = B.MeshBuilder.CreateDisc('aimCone', { radius: ind.len * area, tessellation: 40, arc }, scene);
              cone.rotation.x = Math.PI / 2; cone.bakeCurrentTransformIntoVertices();
              cone.material = fillMat; cone.isPickable = false;
              coneKey = key;
            }
            cone.setEnabled(true);
            cone.rotation.y = ind.half - a;
            cone.position.set(e.x, 0.05, e.z);
            break;
          }
          case 'circle': placeCircle(e.x, e.z, ind.radius * area); break;
          case 'point': {
            const p = aimInfo.point || { x: e.x, z: e.z };
            placeCircle(p.x, p.z, ind.radius * area);
            ring.setEnabled(true); ring.scaling.set(ind.range, 1, ind.range); ring.position.set(e.x, 0.05, e.z);
            break;
          }
        }
        if (ab.range && ind.shape === 'line') { ring.setEnabled(true); ring.scaling.set(ab.range, 1, ab.range); ring.position.set(e.x, 0.05, e.z); }
      },
    };
  })();

  function ensureCreature(e) {
    let v = creatures.get(e.id);
    if (!v) { v = e.kind && e.kind !== 'creature' && e.kind !== 'clone' && !e.def.wild ? new UnitView(scene, ctx, e) : new CreatureView(scene, ctx, e); creatures.set(e.id, v); }
    return v;
  }

  // ---------- Geschosse ----------
  // Aussehen je Attacke (fx-Name aus den Kreaturen-Daten). Alles aus einfachen Formen + Partikeln, ohne Bilddateien.
  const PROJ_LOOK = {
    ember: { mesh: 'sphere', size: 0.42, color: '#ffd23f', trail: ['#ff3d00', '#ff8a2b', '#ffd23f'], rate: 120, life: 0.35, rise: 1.4 },
    fireball: { mesh: 'sphere', size: 0.55, trail: null },
    feather: { mesh: 'feather', size: 0.2, len: 0.85, color: '#f2f5ff', trail: ['#9fc2ff', '#d6e6ff', '#ffffff'], rate: 70, life: 0.22, rise: 0.2 },
    windlance: { mesh: 'feather', size: 0.45, len: 2.4, color: '#e6f0ff', trail: ['#6f9fff', '#d6e6ff', '#ffffff'], rate: 160, life: 0.45, rise: 0 },
    crystal: { mesh: 'crystal', size: 0.26, color: '#c9a4ff', trail: ['#6a3fd1', '#7fe8ff', '#ffffff'], rate: 80, life: 0.3, rise: 0.3, spin: 0.25 },
    frost: { mesh: 'crystal', size: 0.2, color: '#e8fbff', trail: ['#5db8e8', '#bdf1ff', '#ffffff'], rate: 90, life: 0.4, rise: -0.3, spin: 0.2 },
    soul: { mesh: 'sphere', size: 0.4, color: '#d9c2ff', trail: ['#4a2d94', '#8a5cf0', '#d9c2ff'], rate: 110, life: 0.55, rise: 0.9, wobble: true },
    chain: { mesh: 'sphere', size: 0.5, color: '#9a4aff', trail: ['#2a1650', '#7a3aff', '#d9c2ff'], rate: 180, life: 0.7, rise: 0, wobble: true },
    sand: { mesh: 'rock', size: 0.36, color: '#b98b4f', trail: ['#5a4630', '#8a6e48', '#e0c48a'], rate: 70, life: 0.45, rise: -0.6 },
    water: { mesh: 'drop', size: 0.36, color: '#bfeaff', trail: ['#2f8fe0', '#4cc3ff', '#e8faff'], rate: 90, life: 0.3, rise: -1.2 },
    soulstream: { mesh: 'sphere', size: 1.3 },
    // 19.11.: eigene Formen für die übrigen Elemente
    spark: { mesh: 'bolt', size: 0.34, color: '#fffbd0', trail: ['#d9a800', '#ffe34d', '#ffffff'], rate: 120, life: 0.18, rise: 0, spin: 0.6 },
    petal: { mesh: 'leaf', size: 0.42, color: '#ffc8e8', trail: ['#2f7d3b', '#5cc06a', '#c9f2a8'], rate: 60, life: 0.5, rise: -0.4, spin: 0.3 },
    icefeather: { mesh: 'crystal', size: 0.24, color: '#f0fcff', trail: ['#5db8e8', '#bdf1ff', '#ffffff'], rate: 90, life: 0.5, rise: -0.8, spin: 0.15 },
    punch: { mesh: 'sphere', size: 0.4, color: '#ffd2c8', trail: ['#c9573f', '#ff8a7a', '#ffffff'], rate: 90, life: 0.25, rise: 0 },
    // Welle 2 (08.12.2026)
    thorn: { mesh: 'crystal', size: 0.2, color: '#e8f4b8', trail: ['#2f7d3b', '#8de05a', '#e8f4b8'], rate: 60, life: 0.3, rise: -0.2, spin: 0.35 },
    glass: { mesh: 'crystal', size: 0.3, color: '#3a2a4a', trail: ['#1a1022', '#6a4a9a', '#d8c8ff'], rate: 80, life: 0.35, rise: 0, spin: 0.2 },
    smoke: { mesh: 'sphere', size: 0.42, color: '#5a5060', trail: ['#2a2430', '#6a6070', '#ff8a4a'], rate: 90, life: 0.6, rise: 0.8, wobble: true },
  };
  // Ohne eigenen Look: Form nach Element
  const EL_PROJ = { F: 'ember', W: 'water', P: 'petal', L: 'feather', G: 'sand', S: 'soul', E: 'spark', D: 'crystal', I: 'frost', K: 'punch' };
  function makeProjectile(p, cols, alpha = 1) {
    const look = PROJ_LOOK[p.fx] || (p.fx !== 'minion' && PROJ_LOOK[EL_PROJ[p.element]]) || { mesh: 'sphere', size: 0.32 };
    const size = look.size * (p.big ? 1.2 : 1);
    let mesh;
    if (look.mesh === 'feather') {
      mesh = B.MeshBuilder.CreateBox('proj', { width: size, height: size * 0.3, depth: look.len * (p.big ? 1.2 : 1) }, scene);
    } else if (look.mesh === 'crystal') {
      mesh = B.MeshBuilder.CreatePolyhedron('proj', { type: 1, size }, scene); // Oktaeder = Kristall
      mesh.scaling.set(1, 1, 1.5);
    } else if (look.mesh === 'leaf') { // Blütenblatt: flache, sich drehende Scheibe
      mesh = B.MeshBuilder.CreateDisc('proj', { radius: size / 2, tessellation: 12 }, scene);
      mesh.scaling.set(0.6, 1, 1);
    } else if (look.mesh === 'bolt') { // Blitz: lang gezogener Doppelkegel
      mesh = B.MeshBuilder.CreatePolyhedron('proj', { type: 1, size: size * 0.6 }, scene);
      mesh.scaling.set(0.5, 0.5, 2.6);
    } else if (look.mesh === 'rock') {
      mesh = B.MeshBuilder.CreateIcoSphere('proj', { radius: size / 2, subdivisions: 1 }, scene);
    } else {
      mesh = B.MeshBuilder.CreateSphere('proj', { diameter: size, segments: 8 }, scene);
      if (look.mesh === 'drop') mesh.scaling.set(0.85, 0.85, 1.5);
    }
    let hex = look.color || (p.element === 'K' ? '#ffd2c8' : cols[2]);
    if (p.fx === 'minion') hex = p.team === 'blue' ? '#8fc4ff' : '#ff9a8a';
    mesh.material = projMat(hex);
    if (p.fx === 'soulstream') { mesh.scaling.set(1, 0.7, 1.6); mesh.material = projMat(cols[1]); }
    mesh.isPickable = false;
    // Luft: zwei Windringe, die um das Geschoss pulsieren
    const rings = [];
    if (p.element === 'L' && p.fx !== 'minion') for (let i = 0; i < 2; i++) {
      const r = B.MeshBuilder.CreateTorus('windRing', { diameter: size * 2.6, thickness: 0.05, tessellation: 24 }, scene);
      r.parent = mesh; r.rotation.x = Math.PI / 2; r.position.z = -0.35 - i * 0.45; r.isPickable = false;
      r.material = projMat('#e6f0ff'); rings.push(r);
    }
    // Erst an den Startpunkt setzen, DANN die Lichtspur anhängen – sonst zieht sie einen Strahl vom Kartenmittelpunkt her (Fehler 09.12.)
    { const st = p.speed / 30; mesh.position.set(p.x - p.dx * st * (1 - alpha), 0.75, p.z - p.dz * st * (1 - alpha)); mesh.rotation.y = Math.PI / 2 - Math.atan2(p.dz, p.dx); mesh.computeWorldMatrix(true); }
    // 09.12.: Leuchthof und Lichtspur in der Elementfarbe (Fähigkeiten etwas größer als Grundangriffe)
    let halo = null, ribbon = null;
    if (p.fx !== 'minion' && p.element && p.element !== 'N') {
      if (p.sp) mesh.scaling.scaleInPlace(1.25);
      halo = B.MeshBuilder.CreateSphere('projHalo', { diameter: size * (p.sp ? 2.6 : 2.1), segments: 8 }, scene);
      halo.parent = mesh; halo.isPickable = false; halo.material = projMat(cols[1] + '_h');
      ribbon = effects.trail(mesh, cols[1], { width: size * (p.sp ? 1.1 : 0.8), length: p.sp ? 16 : 10, alpha: 0.5 });
    }
    const trail = effects.stream(mesh, {
      element: p.fx === 'minion' ? null : p.element,
      colors: look.trail || cols, rate: look.rate || (p.sp ? 110 : 70), capacity: 90,
      minSize: size * 0.4, maxSize: size * 0.95, minLife: 0.12, maxLife: look.life || (p.fx === 'soulstream' ? 0.5 : 0.3), rise: look.rise ?? 0.8, radius: size * 0.25,
    });
    return { mesh, trail, spin: look.spin || 0, wobble: !!look.wobble, rings, halo, ribbon };
  }

  function syncProjectiles(state, alpha) {
    const alive = new Set();
    for (const p of state.projectiles) {
      alive.add(p.id);
      let v = projectiles.get(p.id);
      const cols = colsOf(p.element);
      if (!v) {
        v = makeProjectile(p, cols, alpha);
        projectiles.set(p.id, v);
      }
      if (v.spin) { v.mesh.rotation.x += v.spin; v.mesh.rotation.z += v.spin * 0.7; }
      if (v.wobble) v.mesh.scaling.setAll(1 + Math.sin(performance.now() / 70 + p.id) * 0.18);
      for (let i = 0; i < (v.rings?.length || 0); i++) { const k = 0.7 + ((performance.now() / 260 + i * 0.5) % 1) * 0.6; v.rings[i].scaling.set(k, k, 1); }
      const step = p.speed / 30;
      const x = p.x - p.dx * step * (1 - alpha), z = p.z - p.dz * step * (1 - alpha);
      v.mesh.position.set(x, 0.75 + Math.sin(performance.now() / 60 + p.id) * 0.04, z);
      if (!v.spin) v.mesh.rotation.y = Math.PI / 2 - Math.atan2(p.dz, p.dx);
    }
    for (const [id, v] of projectiles) {
      if (!alive.has(id)) { effects.retire(v.trail, 0.4); effects.dropTrail(v.ribbon, 0.25); v.mesh.dispose(); projectiles.delete(id); }
    }
  }

  // ---------- Turmschüsse (zielsuchend) ----------
  function syncBolts(state, alpha) {
    const alive = new Set();
    for (const b of state.bolts || []) {
      alive.add(b.id);
      let v = bolts.get(b.id);
      if (!v) {
        const hexC = b.team === 'blue' ? '#7fc0ff' : '#ff8a6a';
        const mesh = B.MeshBuilder.CreateSphere('bolt', { diameter: 0.55, segments: 8 }, scene);
        mesh.material = projMat(hexC); mesh.isPickable = false;
        const cols = b.team === 'blue' ? ['#2a5ad8', '#7fc0ff', '#ffffff'] : ['#d83a2a', '#ff8a6a', '#ffffff'];
        v = { mesh, trail: effects.stream(mesh, { colors: cols, rate: 90, capacity: 60, minSize: 0.2, maxSize: 0.45, minLife: 0.1, maxLife: 0.25, rise: 0, radius: 0.1 }) };
        bolts.set(b.id, v);
      }
      const k = 1 - alpha;
      v.mesh.position.set(b.x - (b.x - (b.px ?? b.x)) * k, b.y - (b.y - (b.py ?? b.y)) * k, b.z - (b.z - (b.pz ?? b.z)) * k);
    }
    for (const [id, v] of bolts) if (!alive.has(id)) { effects.retire(v.trail, 0.3); v.mesh.dispose(); bolts.delete(id); }
  }

  // ---------- Zonen (Brandspur, Sporen, Erdloch, Drachenring, Korallenwand) ----------
  const ZONE_LOOK = {
    firetrail: { color: '#ff6a1a', alpha: 0.4, stream: { rate: 35, minSize: 0.15, maxSize: 0.4, rise: 2.2 } },
    spores: { color: '#7ad04a', alpha: 0.32, stream: { rate: 45, minSize: 0.3, maxSize: 0.7, minLife: 0.6, maxLife: 1.2, rise: 0.4, power: 0.3 } },
    sinkhole: { color: '#3a2a18', alpha: 0.7, stream: { rate: 55, minSize: 0.15, maxSize: 0.35, rise: -0.5, power: 0.6 } },
    dragonring: { color: '#b57bff', alpha: 0.35, ring: true, stream: { rate: 50, minSize: 0.2, maxSize: 0.45, rise: 1.5 } },
    coral: { wall: '#ff6f78' },
    current: { color: '#2f8fe0', alpha: 0.32, ring: true, stream: { rate: 50, minSize: 0.2, maxSize: 0.45, rise: 0.3, power: 0.8 } },
    sandfield: { color: '#c9a46a', alpha: 0.35, stream: { rate: 40, minSize: 0.2, maxSize: 0.5, minLife: 0.5, maxLife: 1, rise: 0.25, power: 0.3 } },
    dust: { color: '#9a8a70', alpha: 0.5, stream: { rate: 60, minSize: 0.6, maxSize: 1.3, minLife: 0.8, maxLife: 1.4, rise: 0.5, power: 0.4 } },
    night: { color: '#1a0c38', alpha: 0.6, stream: { rate: 55, minSize: 0.25, maxSize: 0.6, minLife: 0.6, maxLife: 1.2, rise: 0.6, power: 0.3 } },
    frostfield: { color: '#bdf1ff', alpha: 0.35, stream: { rate: 45, minSize: 0.1, maxSize: 0.25, minLife: 0.6, maxLife: 1.1, rise: -0.4, power: 0.4 } },
    sparktrail: { color: '#ffe34d', alpha: 0.4, stream: { rate: 30, minSize: 0.1, maxSize: 0.25, minLife: 0.1, maxLife: 0.3, rise: 1.5, power: 1.2 } },
    roots: { color: '#3a2a14', alpha: 0.6, stream: { rate: 45, minSize: 0.15, maxSize: 0.35, rise: -0.5, power: 0.6 } },
    healfield: { color: '#3ccf7a', alpha: 0.3, stream: { rate: 40, minSize: 0.15, maxSize: 0.35, minLife: 0.6, maxLife: 1.1, rise: 1.6, power: 0.2 } },
    leafpath: { color: '#5cc06a', alpha: 0.3, stream: { rate: 20, minSize: 0.15, maxSize: 0.3, rise: 0.6, power: 0.3 } },
    windwall: { color: '#d6e6ff', alpha: 0.28, stream: { rate: 40, minSize: 0.2, maxSize: 0.5, minLife: 0.3, maxLife: 0.6, rise: 0.4, power: 1.5 } },
    mistzone: { color: '#8a5cf0', alpha: 0.3, stream: { rate: 40, minSize: 0.4, maxSize: 0.9, minLife: 0.6, maxLife: 1.2, rise: 0.3, power: 0.3 } },
    // Welle 2 (08.12.2026)
    firewall: { color: '#ff6a1a', alpha: 0.3, ring: true, stream: { rate: 80, minSize: 0.25, maxSize: 0.6, minLife: 0.4, maxLife: 0.8, rise: 3, power: 0.4 } },
    emberpath: { color: '#ffb04a', alpha: 0.22, stream: { rate: 16, minSize: 0.1, maxSize: 0.22, rise: 1.2, power: 0.2 } },
    stormcloud: { color: '#2e3a58', alpha: 0.55, stream: { rate: 70, minSize: 0.6, maxSize: 1.4, minLife: 0.6, maxLife: 1.2, rise: 2.2, power: 0.3 } },
    smoke: { color: '#3a3440', alpha: 0.5, stream: { rate: 55, minSize: 0.5, maxSize: 1.1, minLife: 0.7, maxLife: 1.3, rise: 0.7, power: 0.3 } },
    glass: { color: '#2a1a3a', alpha: 0.5, stream: { rate: 25, minSize: 0.08, maxSize: 0.18, minLife: 0.3, maxLife: 0.6, rise: 0.4, power: 0.6 } },
    smokewall: { wall: '#3a3440' },
    glasswall: { wall: '#5a4a7a' },
  };
  // Brücken-Arena: Heilpakete (schwebende grüne Kugel mit Kreuz und Ring am Boden)
  const packViews = new Map();
  let packMats = null;
  function syncPacks(state) {
    if (!state.packs) { if (packViews.size) clearPacks(); return; }
    if (!packMats) packMats = { orb: effects.glowMat('packOrb', '#5cf08a', 0.9), cross: effects.glowMat('packCross', '#f4fff6', 1), ring: effects.glowMat('packRing', '#3ccf7a', 0.55) };
    const t = performance.now() / 1000;
    for (const p of state.packs) {
      let v = packViews.get(p.id);
      if (!v) {
        const root = new B.TransformNode('pack' + p.id, scene);
        root.position.set(p.x, 0, p.z);
        const orb = B.MeshBuilder.CreateSphere('packOrb', { diameter: 0.62, segments: 10 }, scene);
        orb.material = packMats.orb; orb.parent = root; orb.isPickable = false;
        const c1 = B.MeshBuilder.CreateBox('packC1', { width: 0.5, height: 0.15, depth: 0.15 }, scene);
        const c2 = B.MeshBuilder.CreateBox('packC2', { width: 0.15, height: 0.5, depth: 0.15 }, scene);
        for (const c of [c1, c2]) { c.material = packMats.cross; c.parent = orb; c.position.z = -0.3; c.isPickable = false; }
        const ring = B.MeshBuilder.CreateTorus('packRing', { diameter: 1.6, thickness: 0.08, tessellation: 32 }, scene);
        ring.material = packMats.ring; ring.parent = root; ring.position.y = 0.06; ring.scaling.y = 0.3; ring.isPickable = false;
        v = { root, orb, ring };
        packViews.set(p.id, v);
      }
      const ready = state.time >= p.nextT;
      if (v.root.isEnabled() !== ready) v.root.setEnabled(ready);
      if (ready) {
        v.orb.position.y = 0.85 + Math.sin(t * 2.4 + p.id) * 0.12;
        v.orb.rotation.y = t * 1.3 + p.id;
        const k = 1 + Math.sin(t * 3 + p.id) * 0.06; v.ring.scaling.x = v.ring.scaling.z = k;
      }
    }
  }
  // Dschungeltempel: Altar in der Mitte (Sockel + schwebender Smaragd, Fortschritts-Ring beim Einnehmen)
  let altarV = null;
  function syncAltar(state) {
    const A = state.altar;
    if (!A) { if (altarV) { altarV.root.dispose(); altarV = null; } return; }
    if (!altarV) {
      const root = new B.TransformNode('altar', scene); root.position.set(A.x, 0, A.z);
      const stone = effects.glowMat('altarStone', '#6a6a58', 1); stone.disableLighting = false; stone.diffuseColor = new B.Color3(0.55, 0.55, 0.46); stone.emissiveColor = new B.Color3(0.08, 0.1, 0.08);
      const base = B.MeshBuilder.CreateCylinder('altarBase', { height: 0.5, diameterTop: 2.6, diameterBottom: 3.2, tessellation: 8 }, scene);
      base.position.y = 0.25; base.material = stone; base.parent = root; base.isPickable = false;
      const top = B.MeshBuilder.CreateCylinder('altarTop', { height: 0.9, diameterTop: 1.1, diameterBottom: 1.4, tessellation: 8 }, scene);
      top.position.y = 0.95; top.material = stone; top.parent = root; top.isPickable = false;
      const gem = B.MeshBuilder.CreatePolyhedron('altarGem', { type: 1, size: 0.42 }, scene);
      gem.scaling.y = 1.6; gem.parent = root; gem.isPickable = false;
      const mats = { off: effects.glowMat('altarOff', '#3a5a48', 0.85), on: effects.glowMat('altarOn', '#6affb0', 0.95), blue: effects.glowMat('altarBlue', '#5fb4ff', 0.9), red: effects.glowMat('altarRed', '#ff5a6a', 0.9) };
      gem.material = mats.off;
      const ring = B.MeshBuilder.CreateTorus('altarRing', { diameter: A.r * 2, thickness: 0.12, tessellation: 48 }, scene);
      ring.parent = root; ring.position.y = 0.06; ring.material = mats.on; ring.isPickable = false;
      const prog = B.MeshBuilder.CreateDisc('altarProg', { radius: A.r, tessellation: 48 }, scene);
      prog.rotation.x = Math.PI / 2; prog.parent = root; prog.position.y = 0.05; prog.isPickable = false; prog.material = effects.glowMat('altarProgMat', '#ffffff', 0.35);
      altarV = { root, gem, ring, prog, mats, wasActive: null };
    }
    const t = performance.now() / 1000, v = altarV;
    v.gem.position.y = 2.1 + Math.sin(t * 2) * 0.15; v.gem.rotation.y = t * (A.active ? 1.6 : 0.4);
    if (v.wasActive !== A.active) { v.wasActive = A.active; v.ring.setEnabled(A.active); v.gem.material = A.active ? v.mats.on : v.mats.off; }
    const p = Math.max(A.prog.blue, A.prog.red) / 5;
    v.prog.setEnabled(A.active && p > 0.01);
    if (A.active && p > 0.01) {
      v.prog.scaling.set(p, p, 1);
      v.prog.material.emissiveColor = A.prog.blue >= A.prog.red ? new B.Color3(0.37, 0.7, 1) : new B.Color3(1, 0.35, 0.42);
      v.gem.material = A.prog.blue >= A.prog.red ? v.mats.blue : v.mats.red;
    } else if (A.active) v.gem.material = v.mats.on;
    if (A.active) { const k = 1 + Math.sin(t * 3) * 0.05; v.ring.scaling.set(k, 1, k); }
  }
  // Sturmarchipel: Sturm-Schreine (Steinsockel mit wirbelnder Sturmkugel – leuchtet, wenn bereit)
  const shrineV = new Map();
  let shrineMats = null;
  function syncShrines(state) {
    if (!state.shrines) { if (shrineV.size) { shrineV.forEach((v) => v.root.dispose()); shrineV.clear(); } return; }
    if (!shrineMats) shrineMats = { on: effects.glowMat('shrineOn', '#5affff', 0.9), off: effects.glowMat('shrineOff', '#2a4a5a', 0.7), stone: effects.glowMat('shrineStone', '#7a8a96', 1) };
    shrineMats.stone.disableLighting = false; shrineMats.stone.diffuseColor = new B.Color3(0.5, 0.55, 0.6); shrineMats.stone.emissiveColor = new B.Color3(0.05, 0.07, 0.09);
    const t = performance.now() / 1000;
    for (const q of state.shrines) {
      let v = shrineV.get(q.id);
      if (!v) {
        const root = new B.TransformNode('shrine' + q.id, scene); root.position.set(q.x, 0, q.z);
        const base = B.MeshBuilder.CreateCylinder('shrBase', { height: 0.5, diameterTop: 1.6, diameterBottom: 2.0, tessellation: 6 }, scene);
        base.position.y = 0.25; base.material = shrineMats.stone; base.parent = root; base.isPickable = false;
        const ob = B.MeshBuilder.CreateCylinder('shrObel', { height: 2.2, diameterTop: 0.2, diameterBottom: 0.7, tessellation: 4 }, scene);
        ob.position.y = 1.5; ob.material = shrineMats.stone; ob.parent = root; ob.isPickable = false;
        const orb = B.MeshBuilder.CreateTorus('shrOrb', { diameter: 1.3, thickness: 0.12, tessellation: 24 }, scene);
        orb.position.y = 1.5; orb.parent = root; orb.isPickable = false;
        const orb2 = B.MeshBuilder.CreateTorus('shrOrb2', { diameter: 1.0, thickness: 0.1, tessellation: 24 }, scene);
        orb2.position.y = 1.9; orb2.parent = root; orb2.isPickable = false;
        v = { root, orb, orb2, ready: null };
        shrineV.set(q.id, v);
      }
      const ready = state.time >= q.readyT;
      if (v.ready !== ready) { v.ready = ready; v.orb.material = v.orb2.material = ready ? shrineMats.on : shrineMats.off; }
      v.orb.rotation.set(ready ? 0.5 : 0.2, t * (ready ? 2.5 : 0.5) + q.id, 0.3);
      v.orb2.rotation.set(-0.4, -t * (ready ? 3.2 : 0.6), 0.2);
    }
  }
  // Battle Royale: Truhen (Holzkiste mit goldenem Deckel; Beute-Truhen besiegter Kreaturen violett)
  const chestV = new Map();
  let chestMat = null;
  function syncChests(state) {
    if (!state.chests) { if (chestV.size) clearChests(); return; }
    if (!chestMat) { chestMat = new B.StandardMaterial('chestMat', scene); chestMat.specularColor = B.Color3.Black(); chestMat.emissiveColor = new B.Color3(0.22, 0.18, 0.1); }
    const t = performance.now() / 1000;
    for (const c of state.chests) {
      let v = chestV.get(c.id);
      if (!v) {
        const C4 = (h) => { const k = B.Color3.FromHexString(h); return new B.Color4(k.r, k.g, k.b, 1); };
        const wood = C4(c.drop ? '#5a3a8a' : '#7a4a22'), gold = C4(c.drop ? '#d8a8ff' : '#ffcf4a');
        const root = new B.TransformNode('chest' + c.id, scene); root.position.set(c.x, 0, c.z); root.rotation.y = (typeof c.id === 'number' ? c.id : c.x) * 1.7;
        const body = B.MeshBuilder.CreateBox('chestBody', { width: 0.9, height: 0.5, depth: 0.6, faceColors: [wood, wood, gold, gold, wood, wood] }, scene);
        body.position.y = 0.25; body.parent = root; body.material = chestMat; body.isPickable = false;
        const lidP = new B.TransformNode('chestHinge', scene); lidP.parent = root; lidP.position.set(0, 0.5, -0.3);
        const lid = B.MeshBuilder.CreateBox('chestLid', { width: 0.94, height: 0.22, depth: 0.64, faceColors: [gold, gold, gold, gold, gold, gold] }, scene);
        lid.position.set(0, 0.11, 0.3); lid.parent = lidP; lid.material = chestMat; lid.isPickable = false;
        try { arena.shadowGen?.addShadowCaster?.(body); } catch (e) { /* egal */ }
        v = { root, lidP, open: null, openT: 0 };
        chestV.set(c.id, v);
      }
      if (v.open !== c.open) { v.open = c.open; v.openT = t; }
      if (c.open) {
        v.lidP.rotation.x = -Math.min(1.9, (t - v.openT) * 6);
        if (t - v.openT > 25 && v.root.isEnabled()) v.root.setEnabled(false); // leere Truhe verschwindet nach einer Weile
      } else {
        v.lidP.rotation.x = -Math.max(0, Math.sin(t * 2.2 + v.root.position.x) * 0.12); // Deckel wackelt leicht = hier gibt's was
      }
    }
  }
  function clearChests() { chestV.forEach((v) => v.root.dispose()); chestV.clear(); }
  // Battle Royale: Sturmwand (lila, durchscheinend) und der nächste Kreis als helles Band am Boden
  let stormV = null;
  function syncStorm(state) {
    const Z = state.zone;
    if (!Z) { if (stormV) { stormV.wall.dispose(); stormV.next.dispose(); stormV.wall2.dispose(); stormV = null; } return; }
    if (!stormV) {
      const m = effects.glowMat('stormWall', '#9a4aff', 0.26); m.metadata = { noGlow: true };
      const m2 = effects.glowMat('stormWall2', '#d8b0ff', 0.12); m2.metadata = { noGlow: true };
      const mn = effects.glowMat('stormNext', '#ffffff', 0.55); mn.metadata = { noGlow: true };
      const wall = B.MeshBuilder.CreateCylinder('stormWall', { diameter: 2, height: 14, tessellation: 72, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      wall.material = m; wall.position.y = 6; wall.isPickable = false;
      const wall2 = B.MeshBuilder.CreateCylinder('stormWall2', { diameter: 2, height: 3, tessellation: 72, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      wall2.material = m2; wall2.position.y = 1.5; wall2.isPickable = false;
      const next = B.MeshBuilder.CreateCylinder('stormNext', { diameter: 2, height: 0.35, tessellation: 72, cap: B.Mesh.NO_CAP, sideOrientation: B.Mesh.DOUBLESIDE }, scene);
      next.material = mn; next.position.y = 0.18; next.isPickable = false;
      stormV = { wall, wall2, next };
    }
    const v = stormV, r = Math.max(0.3, Z.r);
    v.wall.position.x = v.wall2.position.x = Z.x; v.wall.position.z = v.wall2.position.z = Z.z;
    v.wall.scaling.set(r, 1, r); v.wall2.scaling.set(r * 0.995, 1, r * 0.995);
    v.wall.setEnabled(Z.r < (ARENA.radius || 52) + 1.5); // am Anfang (ganze Insel) noch keine Wand
    v.wall2.setEnabled(v.wall.isEnabled());
    const showNext = Z.to && Z.to.r < Z.r - 0.5;
    v.next.setEnabled(!!showNext);
    if (showNext) { v.next.position.x = Z.to.x; v.next.position.z = Z.to.z; v.next.scaling.set(Math.max(0.4, Z.to.r), 1, Math.max(0.4, Z.to.r)); }
    v.wall.material.alpha = 0.2 + Math.sin(performance.now() / 600) * 0.05;
  }
  function clearPacks() { packViews.forEach((v) => v.root.dispose()); packViews.clear(); }

  function syncZones(state) {
    const alive = new Set();
    for (const z of state.zones) {
      alive.add(z.id);
      let v = zones.get(z.id);
      if (z.fx === 'none') continue; // unsichtbare Hilfszone (liegt unter einer sichtbaren)
      const look = ZONE_LOOK[z.fx] || ZONE_LOOK.firetrail;
      if (!v) {
        v = {};
        if (z.wall) {
          v.wall = effects.spike(z.x, z.z, z.r, look.wall || colsOf(z.element)[1], { height: 1.3, dur: z.t + 0.3, hold: z.t });
        } else {
          if (look.ring) {
            v.decal = B.MeshBuilder.CreateTorus('zring', { diameter: z.r * 2, thickness: z.band || 0.6, tessellation: 48 }, scene);
            v.decal.material = effects.glowMat('zringMat', look.color, look.alpha);
            v.decal.position.set(z.x, 0.1, z.z); v.decal.isPickable = false;
            v.decal.scaling.y = 0.2;
          } else {
            v.decal = effects.decal(z.x, z.z, z.r, look.color, look.alpha, z.element); // mit Element-Muster
          }
          v.em = new B.Mesh('zoneEm', scene);
          v.em.position.set(z.x, 0.2, z.z);
          v.fire = effects.stream(v.em, { colors: colsOf(z.element), capacity: 60, radius: z.r * 0.85, ...look.stream });
        }
        zones.set(z.id, v);
      }
      if (v.decal) {
        v.decal.material.alpha = (v.decal.material.opacityTexture ? Math.min(1, look.alpha * 1.8) : look.alpha) * Math.min(1, z.t / 0.4);
        if (z.follow || z.vx || z.vz || z.tag) { v.decal.position.x = z.x; v.decal.position.z = z.z; v.em.position.x = z.x; v.em.position.z = z.z; v.decal.rotation.y += 0.03; } // auch wandernde Zonen (Gewitterwolke, Ozeansturm)
        if (z.fx === 'sinkhole' || z.fx === 'roots' || z.fx === 'current') v.decal.rotation.y -= 0.08;
      }
    }
    for (const [id, v] of zones) {
      if (!alive.has(id)) {
        if (v.fire) { effects.retire(v.fire, 0.6); const em = v.em; setTimeout(() => em.dispose(), 700); }
        if (v.decal) { v.decal.material.dispose(); v.decal.dispose(); }
        zones.delete(id);
      }
    }
  }

  // ---------- Fähigkeits-Effekte ----------
  function abilityFx(ev, e) {
    const cols = colsOf(ev.element || (e && e.def.element) || 'F');
    const big = (n) => Math.round(n);
    switch (ev.shape) {
      case 'warn': {
        const d = effects.decal(ev.x, ev.z, ev.r, '#ff4a3a', 0.25);
        effects.flash(d, { dur: Math.max(0.2, ev.dur), grow: 0 });
        effects.ring(ev.x, ev.z, { color: '#ff7a5a', from: ev.r, to: ev.r * 0.15, dur: Math.max(0.2, ev.dur), thickness: 0.06 });
        break;
      }
      case 'circle': {
        const pos = v3(ev.x, 0.4, ev.z);
        { // Element-Muster kurz am Boden (Flammenkranz, Wellen, Blätter, Wirbel, Risse …), damit man sieht, welches Element trifft
          const el = ev.element || (e && e.def.element);
          if (el && el !== 'N' && ev.r > 0.6 && ev.r < 7) { const d = effects.decal(ev.x, ev.z, ev.r, cols[1], 0.4, el); effects.flash(d, { dur: 0.6, grow: 0.12 }); }
          // 09.12.: Flächenangriff wie eine Explosion – Element steigt am Rand auf, Lichtblitz in der Mitte, kräftige Druckwelle
          if (el && el !== 'N' && ev.r > 0.6 && !ev.band && ev.fx !== 'kick') {
            effects.blastEdge(ev.x, ev.z, ev.r, { element: el, colors: cols });
            if (ev.r >= 1.4) effects.pillar(ev.x, ev.z, Math.min(ev.r * 0.55, 2.2), cols[2]);
            effects.ring(ev.x, ev.z, { color: cols[1], from: 0.2, to: ev.r * 1.05, dur: 0.35, thickness: 0.22 });
          }
        }
        if (ev.band) { effects.ring(ev.x, ev.z, { color: cols[2], from: ev.r * 0.92, to: ev.r * 1.05, dur: 0.25, thickness: 0.22 }); break; }
        switch (ev.fx) {
          case 'bolt': {
            const m = B.MeshBuilder.CreateCylinder('bolt', { height: 14, diameterTop: 0.15, diameterBottom: 0.45, tessellation: 8 }, scene);
            m.position.set(ev.x, 7, ev.z); m.material = effects.glowMat('boltMat', '#fffbd0', 0.95);
            effects.flash(m, { dur: 0.22 });
            effects.burst(v3(ev.x, 0.3, ev.z), { colors: cols, count: 40, power: 5, maxLife: 0.4 });
            effects.ring(ev.x, ev.z, { color: cols[1], from: 0.3, to: ev.r * 1.2, dur: 0.3 });
            camera.shake(0.35);
            break;
          }
          case 'quake': case 'rootfist': case 'geyser': {
            const hex = ev.fx === 'rootfist' ? '#7a5230' : cols[1];
            const n = ev.fx === 'geyser' ? 0 : 6;
            for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; effects.spike(ev.x + Math.cos(a) * ev.r * 0.45, ev.z + Math.sin(a) * ev.r * 0.45, 0.35, hex, { height: 1.1 + Math.random() * 0.6, dur: 0.6 }); }
            if (ev.fx === 'rootfist') effects.spike(ev.x, ev.z, 0.7, '#8a5a34', { height: 2.4, dur: 0.75 });
            effects.burst(pos, { colors: ev.fx === 'rootfist' ? ['#4e3018', '#8a5a34', '#79b84a'] : cols, count: ev.fx === 'geyser' ? 80 : 45, radius: ev.r * 0.4, power: ev.fx === 'geyser' ? 7 : 4, gravity: -6, maxSize: 0.5, maxLife: 0.9 });
            effects.ring(ev.x, ev.z, { color: cols[1], from: 0.3, to: ev.r, dur: 0.35, thickness: 0.15 });
            camera.shake(0.3);
            break;
          }
          case 'rootgrab': {
            for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; effects.spike(ev.x + Math.cos(a) * ev.r * 0.75, ev.z + Math.sin(a) * ev.r * 0.75, 0.22, i % 2 ? '#79b84a' : '#8a5a34', { height: 1.2, dur: 1.1 }); }
            effects.ring(ev.x, ev.z, { color: '#9fe060', from: ev.r, to: ev.r * 0.3, dur: 0.5 });
            camera.shake(0.25);
            break;
          }
          case 'dome': {
            effects.ring(ev.x, ev.z, { color: '#ffe34d', from: ev.r * 0.3, to: ev.r, dur: 0.4, thickness: 0.25 });
            effects.ring(ev.x, ev.z, { color: '#ffffff', from: ev.r * 0.95, to: ev.r * 1.05, dur: 0.3, thickness: 0.1, y: 1.2 });
            for (let i = 0; i < 3; i++) {
              const a = Math.random() * Math.PI * 2, rr = Math.random() * ev.r * 0.8;
              const m = B.MeshBuilder.CreateCylinder('domeBolt', { height: 6, diameterTop: 0.08, diameterBottom: 0.25, tessellation: 6 }, scene);
              m.position.set(ev.x + Math.cos(a) * rr, 3, ev.z + Math.sin(a) * rr); m.material = effects.glowMat('domeBoltMat', '#fffbd0', 0.9);
              effects.flash(m, { dur: 0.18 });
            }
            effects.burst(pos, { colors: cols, count: 40, radius: ev.r * 0.6, power: 4, maxLife: 0.4 });
            break;
          }
          case 'crystalburst': { // Kristall-/Elektro-Explosion (Schild zerbricht, Splitter am Ende)
            for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; effects.spike(ev.x + Math.cos(a) * ev.r * 0.5, ev.z + Math.sin(a) * ev.r * 0.5, 0.18, cols[2], { height: 0.8, dur: 0.5 }); }
            effects.ring(ev.x, ev.z, { color: cols[1], from: 0.3, to: ev.r, dur: 0.3, thickness: 0.14 });
            effects.burst(pos, { colors: cols, count: 30, radius: ev.r * 0.4, power: 4, maxLife: 0.4 });
            break;
          }
          case 'fear': // Angstpuls: dunkle Welle nach außen
            effects.ring(ev.x, ev.z, { color: '#4a2d94', from: 0.5, to: ev.r, dur: 0.45, thickness: 0.3 });
            effects.burst(pos, { colors: ['#1a0c38', '#4a2d94', '#b58cff'], count: 40, radius: ev.r * 0.5, power: 5, gravity: 0, maxLife: 0.5 });
            break;
          case 'rootRing': {
            for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; effects.spike(ev.x + Math.cos(a) * ev.r * 0.7, ev.z + Math.sin(a) * ev.r * 0.7, 0.18, '#ff8a8a', { height: 0.7, dur: 0.9 }); }
            effects.ring(ev.x, ev.z, { color: '#ff9aa0', from: ev.r, to: ev.r * 0.4, dur: 0.5 });
            break;
          }
          case 'frost':
            effects.ring(ev.x, ev.z, { color: '#e8fbff', from: 0.4, to: ev.r, dur: 0.35, thickness: 0.2 });
            for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; effects.spike(ev.x + Math.cos(a) * ev.r * 0.8, ev.z + Math.sin(a) * ev.r * 0.8, 0.22, '#bdf1ff', { height: 0.9, dur: 0.8 }); }
            effects.burst(pos, { colors: cols, count: 50, radius: ev.r * 0.5, power: 3, maxLife: 0.7 });
            break;
          default: // Nova, Sturmring, Schockwelle, Tritt
            effects.ring(ev.x, ev.z, { color: cols[1], from: 0.4, to: ev.r, dur: 0.35, thickness: ev.fx === 'kick' ? 0.1 : 0.18 });
            if (ev.fx !== 'kick') effects.burst(pos, { colors: cols, count: big(55), radius: ev.r * 0.5, power: ev.fx === 'gale' ? 6 : 4, gravity: ev.fx === 'gale' ? 1 : 2, maxSize: 0.5 });
        }
        break;
      }
      case 'cone': {
        const a = Math.atan2(ev.dz, ev.dx);
        const hex = ev.fx === 'breath' ? ['#ff6bd6', '#7fe8ff', '#c9a4ff'][Math.floor(Math.random() * 3)] : cols[1];
        effects.cone(ev.x, ev.z, a, ev.len, ev.half, hex, ev.fx === 'soulpull' ? 0.35 : 0.5);
        for (let i = 1; i <= 3; i++) effects.burst(v3(ev.x + Math.cos(a) * ev.len * i / 3.5, 0.6, ev.z + Math.sin(a) * ev.len * i / 3.5), { colors: cols, count: 12, power: 2, maxLife: 0.4 });
        break;
      }
      case 'rect': { // Flutwelle, Gegenwind – oder Kristallstrahl
        const a = Math.atan2(ev.dz, ev.dx);
        if (ev.fx === 'beam') {
          const mk = (w, h, hex, alpha) => {
            const m = B.MeshBuilder.CreateBox('beam', { width: w, height: h, depth: ev.len }, scene);
            m.rotation.y = Math.PI / 2 - a;
            m.position.set(ev.x + ev.dx * ev.len / 2, 0.8, ev.z + ev.dz * ev.len / 2);
            m.material = effects.glowMat('beamMat', hex, alpha);
            effects.flash(m, { dur: 0.4 });
          };
          mk(ev.width, 0.7, ['#ff6bd6', '#7fe8ff', '#c9a4ff'][Math.floor(Math.random() * 3)], 0.5);
          mk(ev.width * 0.35, 0.3, '#ffffff', 0.95);
          for (let i = 1; i <= 4; i++) effects.burst(v3(ev.x + ev.dx * ev.len * i / 4.5, 0.8, ev.z + ev.dz * ev.len * i / 4.5), { colors: ['#6a3fd1', '#7fe8ff', '#ffffff'], count: 14, power: 2, maxLife: 0.45 });
          camera.shake(0.25);
          break;
        }
        const m = B.MeshBuilder.CreateBox('wave', { width: ev.width, height: 1.1, depth: 0.7 }, scene);
        m.rotation.y = Math.PI / 2 - a;
        m.position.set(ev.x + ev.dx * 0.8, 0.5, ev.z + ev.dz * 0.8);
        m.material = effects.glowMat('waveMat', cols[1], 0.55);
        effects.flash(m, { dur: 0.45, move: { x: ev.dx * ev.len / 0.45, z: ev.dz * ev.len / 0.45 } });
        effects.burst(v3(ev.x + ev.dx * ev.len * 0.5, 0.5, ev.z + ev.dz * ev.len * 0.5), { colors: cols, count: 40, radius: 1.2, power: 3, maxLife: 0.6 });
        break;
      }
      case 'spike': {
        const hex = ev.fx === 'icespike' ? '#bdf1ff' : ev.fx === 'coral' ? '#ff6f78' : cols[1];
        if (ev.fx !== 'coral') effects.spike(ev.x, ev.z, ev.r * 0.7, hex, { height: 1.1, dur: 0.8 });
        effects.burst(v3(ev.x, 0.3, ev.z), { colors: cols, count: 10, power: 2, maxLife: 0.4 });
        break;
      }
      case 'dash':
        effects.burst(v3(ev.x, 1, ev.z), { colors: cols, count: 30, power: 2, gravity: 0, maxLife: 0.5 });
        break;
      case 'buff':
        effects.ring(ev.x, ev.z, { color: '#ffffff', from: 0.5, to: 1.4, dur: 0.5, rise: 1.5, thickness: 0.06 });
        break;
      case 'zone':
        if (ev.fx === 'sinkhole' || ev.fx === 'roots') effects.ring(ev.x, ev.z, { color: ev.fx === 'roots' ? '#79b84a' : '#c9a46a', from: ev.r, to: 0.3, dur: 1, thickness: 0.12 });
        if (ev.fx === 'current') effects.ring(ev.x, ev.z, { color: '#4cc3ff', from: ev.r, to: 0.3, dur: 0.8, thickness: 0.1 });
        break;
      case 'warnline': { // Vorwarnung für einen Strahl
        const a = Math.atan2(ev.dz, ev.dx);
        const m = B.MeshBuilder.CreateBox('warnLine', { width: ev.width, height: 0.04, depth: ev.len }, scene);
        m.rotation.y = Math.PI / 2 - a;
        m.position.set(ev.x + ev.dx * ev.len / 2, 0.06, ev.z + ev.dz * ev.len / 2);
        m.material = effects.glowMat('warnLineMat', '#ff6a8a', 0.35);
        effects.flash(m, { dur: Math.max(0.2, ev.dur) });
        break;
      }
      case 'melee': { // Nahkampf: Tritt, Faust, Funkenstoß
        const hitPos = v3(ev.x, 0.7, ev.z);
        if (ev.fx !== 'zap' && e && e.kind === 'creature') { // 09.12.: sichtbarer Hieb in der Elementfarbe
          const dx = ev.x - e.x, dz = ev.z - e.z, dl = Math.hypot(dx, dz);
          const dir = dl > 0.05 ? Math.atan2(dz, dx) : Math.atan2(ev.dz || 0, ev.dx || 1);
          const R = Math.max(0.9, Math.min(2.4, dl || 1.1)), sc = e.def.stages[e.stage].scale;
          const side = (ev.id + Math.floor(performance.now() / 300)) % 2 ? 1 : -1;
          effects.slash(e.x, e.z, dir, cols[1], { r: R, y: 0.7 * sc, tilt: 0.6 * side, thick: 0.2 * Math.min(1.4, sc), span: 2.1 });
          effects.slash(e.x, e.z, dir, cols[2], { r: R * 0.97, y: 0.7 * sc, tilt: 0.6 * side, thick: 0.08, span: 1.8, dur: 0.16 });
        }
        if (ev.fx === 'zap' && e) {
          const dx = ev.x - e.x, dz = ev.z - e.z, dl = Math.hypot(dx, dz) || 1;
          const m = B.MeshBuilder.CreateBox('zap', { width: 0.12, height: 0.12, depth: dl }, scene);
          m.rotation.y = Math.PI / 2 - Math.atan2(dz, dx);
          m.position.set(e.x + dx / 2, 0.8, e.z + dz / 2);
          m.material = effects.glowMat('zapMat', '#fffbd0', 0.95);
          effects.flash(m, { dur: 0.16 });
          effects.burst(hitPos, { colors: ['#d9a800', '#ffe34d', '#ffffff'], count: ev.hit ? 22 : 8, power: 3.5, maxLife: 0.3 });
        } else if (ev.fx === 'punch') {
          effects.burst(hitPos, { colors: ['#4e3018', '#8a5a34', '#79b84a'], count: ev.hit ? 26 : 8, power: 3, gravity: -6, maxSize: 0.45, maxLife: 0.5 });
          if (ev.hit) { effects.ring(ev.x, ev.z, { color: '#c9a46a', from: 0.3, to: 1.6, dur: 0.3, thickness: 0.14 }); camera.shake(0.15); }
        } else { // Tritt / Doppelkick
          const strong = ev.fx === 'doublekick' || ev.strong;
          effects.ring(ev.x, ev.z, { color: strong ? '#ffd27a' : cols[1], from: 0.3, to: strong ? 2 : 1.2, dur: 0.25, thickness: strong ? 0.16 : 0.08, y: 0.6 });
          effects.burst(hitPos, { colors: cols, count: ev.hit ? (strong ? 28 : 14) : 6, power: strong ? 4 : 2.5, maxLife: 0.35 });
          if (ev.fx === 'doublekick' && e) hud.floatText(e, 'Doppelkick!', '#ffd27a', true);
        }
        if (!ev.hit && e) effects.cone(e.x, e.z, Math.atan2(ev.dz, ev.dx), 1.8, 0.6, cols[1], 0.25);
        break;
      }
      case 'chainlink': { // Kette/Blitz springt von einem Ziel zum nächsten
        const dx = ev.x2 - ev.x, dz = ev.z2 - ev.z, dl = Math.hypot(dx, dz) || 1;
        const m = B.MeshBuilder.CreateBox('chain', { width: 0.1, height: 0.1, depth: dl }, scene);
        m.rotation.y = Math.PI / 2 - Math.atan2(dz, dx);
        m.position.set(ev.x + dx / 2, 0.9, ev.z + dz / 2);
        m.material = effects.glowMat('chainMat', cols[2], 0.9);
        effects.flash(m, { dur: 0.22 });
        effects.burst(v3(ev.x2, 0.8, ev.z2), { colors: cols, count: 14, power: 2.5, maxLife: 0.3 });
        break;
      }
      case 'proc': // Sonder-Treffer des Grundangriffs: kurzer Glanz um den Angreifer
        effects.ring(ev.x, ev.z, { color: cols[2], from: 0.5, to: 1.3, dur: 0.25, rise: 1, thickness: 0.06 });
        break;
      case 'heal': {
        effects.ring(ev.x, ev.z, { color: '#7cf0b0', from: ev.r * 0.3, to: ev.r, dur: 0.5, thickness: 0.16 });
        const d = effects.decal(ev.x, ev.z, ev.r, '#3ccf7a', 0.28);
        effects.flash(d, { dur: 0.6 });
        effects.burst(v3(ev.x, 0.3, ev.z), { colors: ['#2f7d3b', '#7cf0b0', '#ffffff'], count: 45, radius: ev.r * 0.6, power: 1.2, gravity: 3, maxLife: 1 });
        break;
      }
      case 'shield':
        effects.ring(ev.x, ev.z, { color: '#bfe8ff', from: 0.4, to: 1.8, dur: 0.4, rise: 1.5, thickness: 0.08 });
        break;
      case 'guard':
        effects.ring(ev.x, ev.z, { color: ev.counter ? '#ffd27a' : cols[1], from: 1.6, to: 0.8, dur: 0.35, rise: 1.2, thickness: 0.1 });
        break;
      case 'burrow': // Tunnelstoß: Sand spritzt beim Eingraben und Auftauchen
        effects.burst(v3(ev.x, 0.2, ev.z), { colors: ['#5a4630', '#8a6e48', '#e0c48a'], count: 30, power: 3, gravity: -6, maxLife: 0.6 });
        setTimeout(() => effects.burst(v3(ev.x2, 0.2, ev.z2), { colors: ['#5a4630', '#8a6e48', '#e0c48a'], count: 34, power: 3.5, gravity: -6, maxLife: 0.6 }), (ev.dur || 0.4) * 1000);
        break;
    }
  }

  function onEvent(state, ev) {
    const e = ev.id !== undefined ? state.entities.find((x) => x.id === ev.id) : null;
    const v = e ? creatures.get(e.id) : null;
    const pos = e ? v3(e.x, 0.7, e.z) : null;
    const myTeamNow = state.entities.find((x) => x.id === playerId)?.team || 'blue';
    switch (ev.type) {
      case 'fx': abilityFx(ev, e); break;
      case 'hit': {
        if (!v || v._hidden) break;
        const by = state.entities.find((x) => x.id === ev.by);
        const minor = e.kind !== 'creature' && (!by || by.kind !== 'creature'); // Minion gegen Minion/Turm
        if (!ev.dot) {
          v.flash();
          if (e.kind === 'creature' || e.minion) v.animator?.play('hit');
          if (e.structure) pos.y = 2.2;
          effects.burst(pos, { colors: by ? colsOf(by.def.element) : undefined, count: minor ? 5 : ev.blocked ? 10 : 18, power: 2.5, maxLife: 0.4 });
          if (e.id === playerId) camera.shake(0.5);
          else if (ev.by === playerId && !minor) { // 08.12.: eigener Treffer → kleiner Ruck und Aufprall-Ring in Element-Farbe
            camera.shake(ev.eff > 1 ? 0.22 : 0.12);
            effects.ring(e.x, e.z, { color: by ? colsOf(by.def.element)[1] || '#ffd27a' : '#ffd27a', from: 0.25, to: ev.eff > 1 ? 1.6 : 1.1, dur: 0.2, thickness: 0.1 });
          }
        }
        if (!minor) hud.damageNumber(e, ev.amount, { eff: ev.eff, blocked: ev.blocked, dot: ev.dot, mine: e.id !== playerId });
        break;
      }
      case 'heal': if (e) hud.floatText(e, '+' + ev.amount, '#7cf0b0', true); break;
      case 'lava': // Vulkan-Krater: in der Lava
        if (e) {
          if (e.id === playerId) hud.floatText(e, '🔥 Lava!', '#ff8a3a', true);
          effects.burst(v3(ev.x, 0.3, ev.z), { colors: ['#5a1a08', '#ff6a1a', '#ffd06a'], count: 10, radius: 0.5, power: 1.5, gravity: 2, maxLife: 0.6, element: 'F' });
        }
        break;
      case 'lavaWarn': { // Vulkan-Krater: gleich bricht die Lava aus – Warnkreis
        const d = effects.decal(ev.x, ev.z, ev.r, '#ff5a1a', 0.55, 'F');
        effects.flash(d, { dur: ev.dur, grow: 0.08 });
        effects.ring(ev.x, ev.z, { color: '#ff8a3a', from: ev.r * 0.3, to: ev.r, dur: ev.dur, thickness: 0.2 });
        effects.burst(v3(ev.x, 0.4, ev.z), { colors: ['#5a1a08', '#ff6a1a', '#ffd06a'], count: 24, radius: ev.r * 0.5, power: 1.2, gravity: -1.5, maxLife: ev.dur, element: 'F' });
        break;
      }
      case 'lavaErupt': { // Ausbruch: Lava-Fontäne, Druckwelle
        effects.burst(v3(ev.x, 0.5, ev.z), { colors: ['#3a0a04', '#ff4a0a', '#ffb02a', '#fff0a0'], count: 70, radius: 1.2, power: 9, gravity: 14, maxLife: 1.3, element: 'F' });
        effects.ring(ev.x, ev.z, { color: '#ffb04a', from: 0.6, to: ev.r + 0.5, dur: 0.4, thickness: 0.35 });
        const me = state.entities.find((x) => x.id === playerId);
        if (me && Math.hypot(me.x - ev.x, me.z - ev.z) < ev.r + 8) camera.shake(0.8);
        break;
      }
      case 'sand': if (ev.id === playerId && e) hud.floatText(e, '🏜️ Treibsand', '#e0b878'); break;
      case 'caveStart': // Kristallhöhle: kurz stehen bleiben
        effects.ring(ev.x, ev.z, { color: '#d08aff', from: 1.4, to: 0.25, dur: ev.dur, thickness: 0.14 });
        if (ev.id === playerId && e) hud.floatText(e, '🔮 Höhle …', '#d08aff');
        break;
      case 'caveJump':
        for (const [x, z] of [[ev.fx, ev.fz], [ev.tx, ev.tz]]) {
          effects.burst(v3(x, 0.8, z), { colors: ['#3a0a6a', '#c05fff', '#f4e8ff'], count: 36, radius: 0.6, power: 3, gravity: 1, maxLife: 0.8 });
          effects.ring(x, z, { color: '#d08aff', from: 0.3, to: 2.2, dur: 0.4, thickness: 0.16 });
        }
        break;
      case 'ice': if (ev.id === playerId && e) hud.floatText(e, '🧊 Glatteis', '#bfefff'); break;
      case 'avalSoon': hud.banner('🏔️ In 10 Sekunden gehen Lawinen auf Top- und Bot-Lane ab!', 'bad'); break;
      case 'avalStart': hud.banner('🏔️ Lawinen! Achte auf die weißen Streifen', 'bad'); break;
      case 'avalWarn': { // Warnstreifen quer über die Lane
        const g = B.MeshBuilder.CreateGround('avalWarn', { width: ev.len, height: ev.wide, subdivisions: 1 }, scene);
        g.position.set(ev.x, 0.06, ev.z); g.rotation.y = -Math.atan2(ev.nz, ev.nx);
        g.material = effects.glowMat('avalMat', '#e8f6ff', 0.5);
        effects.flash(g, { dur: ev.dur });
        effects.burst(v3(ev.x - ev.nx * ev.len / 2, 1.5, ev.z - ev.nz * ev.len / 2), { colors: ['#9ab8d0', '#e8f6ff', '#ffffff'], count: 30, radius: 1.2, power: 2, gravity: -3, maxLife: ev.dur });
        break;
      }
      case 'avalHit': {
        for (let i = -2; i <= 2; i++) {
          const x = ev.x + ev.nx * i * ev.len / 5, z = ev.z + ev.nz * i * ev.len / 5;
          effects.burst(v3(x, 0.8, z), { colors: ['#8aa8c0', '#e8f6ff', '#ffffff'], count: 26, radius: 1.2, power: 5, gravity: -4, maxLife: 1.0, element: 'I' });
        }
        const me = state.entities.find((x) => x.id === playerId);
        if (me && Math.hypot(me.x - ev.x, me.z - ev.z) < 14) camera.shake(0.7);
        break;
      }
      case 'shrine': {
        const names = { speed: '💨 Sturmtempo (+15 % schneller)', shield: '🛡 Sturmschild', armor: '🪨 Sturmhaut (−15 % Schaden)' };
        if (ev.id === playerId) hud.banner(`🌀 Sturm-Schrein: ${names[ev.kind]} für 30 s`, 'good');
        effects.burst(v3(ev.x, 1.5, ev.z), { colors: ['#0a3a4a', '#5affff', '#ffffff'], count: 40, radius: 0.6, power: 4, gravity: -1, maxLife: 0.9 });
        effects.ring(ev.x, ev.z, { color: '#5affff', from: 0.4, to: 3, dur: 0.5, thickness: 0.15 });
        break;
      }
      case 'monumentSoon': hud.banner('⚡ In 15 Sekunden erscheint der Sturmwächter auf dem Monument', 'good'); break;
      case 'monumentSpawn':
        hud.banner('⚡ Der Sturmwächter ist da! Besiegt ihn für die Sturmmacht', 'good');
        effects.ring(ev.x, ev.z, { color: '#9affff', from: 0.5, to: 7, dur: 0.8, thickness: 0.25 });
        break;
      case 'monumentTaken': {
        const me = state.entities.find((x) => x.id === playerId);
        const mine = me && me.team === ev.team;
        hud.banner(mine ? '⚡ Sturmmacht! 90 s lang +10 % Schaden und Tempo' : '⚡ Die Gegner haben die Sturmmacht', mine ? 'good' : 'bad');
        effects.burst(v3(ev.x, 2, ev.z), { colors: ['#0a2a4a', '#5affff', '#ffffff'], count: 70, radius: 1, power: 7, gravity: -2, maxLife: 1.1, element: 'E' });
        camera.shake(0.4);
        break;
      }
      case 'altarSoon': hud.banner('🛕 In 10 Sekunden erwacht der Tempel-Altar in der Mitte', 'good'); break;
      case 'altarReady':
        hud.banner('🛕 Der Altar leuchtet! 5 s darauf stehen = Tempelsegen fürs Team', 'good');
        effects.ring(ev.x, ev.z, { color: '#6affb0', from: 0.5, to: 6, dur: 0.8, thickness: 0.2 });
        break;
      case 'altarTaken': {
        const me = state.entities.find((x) => x.id === playerId);
        const mine = me && me.team === ev.team;
        hud.banner(mine ? '🛕 Tempelsegen! 60 s schneller und Leben kommt zurück' : '🛕 Die Gegner haben den Tempelsegen geholt', mine ? 'good' : 'bad');
        effects.burst(v3(ev.x, 2, ev.z), { colors: ['#0a3a20', '#6affb0', '#ffffff'], count: 60, radius: 0.8, power: 5, gravity: -2, maxLife: 1.2 });
        effects.ring(ev.x, ev.z, { color: ev.team === 'blue' ? '#5fb4ff' : '#ff5a6a', from: 0.5, to: 8, dur: 0.7, thickness: 0.25 });
        break;
      }
      case 'monsoonSoon': hud.banner(`🌧️ In ${ev.in} Sekunden beginnt der Monsun-Regen`, 'good'); break;
      case 'monsoonStart': hud.banner('🌧️ Monsun! Alle sind nass · Feuer schwächer · Pflanze und Wasser schneller', 'bad'); break;
      case 'monsoonEnd': hud.banner('Der Regen hört auf', 'good'); break;
      case 'stormSoon': hud.banner(`🌪️ In ${ev.in} Sekunden kommt ein Sandsturm!`, 'bad'); break;
      case 'stormStart': hud.banner('🌪️ Sandsturm! Du siehst Gegner nur noch ganz nah', 'bad'); break;
      case 'stormEnd': hud.banner('Der Sandsturm legt sich', 'good'); break;
      case 'lavaRainSoon': hud.banner(`☄️ In ${ev.in} Sekunden beginnt der Lava-Regen!`, 'bad'); break;
      case 'lavaRainStart': hud.banner('☄️ Lava-Regen! Achte auf die Kreise am Boden', 'bad'); camera.shake(0.4); break;
      case 'lavaRainEnd': hud.banner('Der Lava-Regen ist vorbei', 'good'); break;
      case 'rockWarn': { // fallender Lavabrocken: Kreis am Boden + Brocken am Himmel
        const d = effects.decal(ev.x, ev.z, ev.r, '#ff4a0a', 0.5, 'F');
        effects.flash(d, { dur: ev.dur, grow: 0.05 });
        effects.ring(ev.x, ev.z, { color: '#ffb04a', from: ev.r, to: ev.r * 0.2, dur: ev.dur, thickness: 0.12 });
        effects.meteor(ev.x, ev.z, ev.dur);
        break;
      }
      case 'rockHit': {
        effects.burst(v3(ev.x, 0.4, ev.z), { colors: ['#3a0a04', '#ff4a0a', '#ffb02a', '#fff0a0'], count: 40, radius: 0.8, power: 6, gravity: 12, maxLife: 0.9, element: 'F' });
        effects.ring(ev.x, ev.z, { color: '#ffb04a', from: 0.4, to: ev.r + 0.4, dur: 0.35, thickness: 0.25 });
        const me = state.entities.find((x) => x.id === playerId);
        if (me && Math.hypot(me.x - ev.x, me.z - ev.z) < ev.r + 5) camera.shake(0.35);
        break;
      }
      case 'packTaken': // Heilpaket aufgesammelt
        effects.ring(ev.x, ev.z, { color: '#7cf0b0', from: 0.4, to: 1.8, dur: 0.45, thickness: 0.14 });
        effects.burst(v3(ev.x, 0.8, ev.z), { colors: ['#2f7d3b', '#7cf0b0', '#ffffff'], count: 30, radius: 0.4, power: 2, gravity: 2, maxLife: 0.8 });
        break;
      case 'cast': {
        if (!v) break;
        const anim = ev.kind === 'projectile' || ev.kind === 'melee' ? 'attack' : ev.kind === 'dash' ? 'dash' : ev.kind === 'pattern' ? 'cast' : null;
        if (anim) v.animator?.play(anim);
        if (ev.kind === 'dash') effects.burst(v3(e.x, 0.4, e.z), { colors: colsOf(e.def.element), count: 14, power: 1, gravity: 1 });
        break;
      }
      case 'impact':
        effects.burst(v3(ev.x, 0.7, ev.z), { colors: colsOf(ev.element), count: ev.onUnit ? 8 : 14, power: 1.8, maxLife: 0.35 });
        break;
      case 'avoid':
        if (!e) break;
        if (ev.shielded) { if (ev.by === playerId && performance.now() > shieldMsgT) { shieldMsgT = performance.now() + 1500; hud.floatText(e, 'Erst den Turm davor zerstören!', '#ffd2a0', true); } break; }
        hud.floatText(e, ev.dodged ? 'Ausgewichen!' : 'Geschützt', '#cfe8ff');
        break;
      case 'towerShot': v?.pulse?.(); break;
      case 'towerDown':
        if (state.rift && e) hud.towerFeed?.(e, myTeamNow);
        effects.burst(v3(ev.x, 2, ev.z), { colors: ['#5e5a54', '#a39c8c', '#e8e0d0'], count: 90, radius: 1.2, power: 6, gravity: -8, maxSize: 0.6, maxLife: 1.4 });
        effects.ring(ev.x, ev.z, { color: '#ffe0a0', from: 0.5, to: 6, dur: 0.7, thickness: 0.25 });
        camera.shake(0.7);
        hud.banner?.(ev.team === 'blue' ? 'Dein Turm wurde zerstört!' : 'Gegnerischer Turm zerstört!', ev.team === 'blue' ? 'bad' : 'good');
        break;
      case 'inhibDown': { // Inhibitor gefallen → Super-Minions auf dieser Lane
        const mine = ev.team === myTeamNow;
        const LN = { top: 'Top', mid: 'Mid', mid2: 'Mid Süd', bot: 'Bot' }[ev.lane] || '';
        effects.burst(v3(ev.x, 2, ev.z), { colors: mine ? ['#2a5ad8', '#7fb8ff', '#ffffff'] : ['#d83a2a', '#ff8a7a', '#ffffff'], count: 80, radius: 1, power: 6, gravity: -6, maxSize: 0.5, maxLife: 1.3 });
        effects.ring(ev.x, ev.z, { color: '#ffe0a0', from: 0.5, to: 5, dur: 0.6, thickness: 0.22 });
        camera.shake(0.5);
        hud.banner(mine ? `Dein Inhibitor (${LN}) ist gefallen – Gegner schickt Super-Minions!` : `Inhibitor zerstört (${LN}) – deine Super-Minions kommen!`, mine ? 'bad' : 'good');
        break;
      }
      case 'inhibUp':
        effects.ring(ev.x, ev.z, { color: ev.team === 'blue' ? '#7fb8ff' : '#ff8a7a', from: 4, to: 0.5, dur: 0.8, thickness: 0.2 });
        if (ev.team === myTeamNow) hud.banner('Dein Inhibitor hat sich wieder aufgebaut', 'info');
        break;
      case 'chest': { // Battle Royale: Truhe geöffnet
        effects.burst(v3(ev.x, 0.7, ev.z), { colors: ['#8a5a1a', '#ffcf4a', '#fff6c8'], count: 26, radius: 0.4, power: 3, gravity: 4, maxLife: 0.8 });
        if (ev.id === playerId && e) {
          const it = ITEMS[ev.item];
          hud.floatText(e, it ? `${it.icon} ${it.name}${ev.upgrade ? ' ★' : ''}` : '+ Erfahrung ⭐', '#ffe08a', true);
          if (it) hud.banner(`🎁 ${ev.upgrade ? 'Meister-Teil' : 'Gefunden'}: ${it.icon} ${it.name}`, 'good');
        }
        break;
      }
      case 'chestDrop': effects.ring(ev.x, ev.z, { color: ev.boss ? '#ffd23a' : '#c08aff', from: 0.3, to: ev.boss ? 3.5 : 2.2, dur: 0.7, rise: 0.8 }); break;
      case 'miniBoss': // Mini-Boss besiegt
        hud.banner(`👑 ${ev.name} besiegt${ev.team === myTeamNow ? ' – hol dir die goldene Beute-Truhe!' : ''}`, ev.team === myTeamNow ? 'good' : 'info');
        effects.burst(v3(ev.x, 1.5, ev.z), { colors: ['#ffe08a', '#ffffff', '#ffb36b'], count: 70, radius: 1.2, power: 5, gravity: -3, maxSize: 0.5, maxLife: 1.0 });
        break;
      case 'jumpPad': // Sprungplattform: Start
        effects.burst(v3(ev.x, 0.4, ev.z), { colors: ['#2aff6a', '#c8ffd8', '#ffffff'], count: 34, radius: 0.6, power: 6, gravity: 6, maxLife: 0.6 });
        effects.ring(ev.x, ev.z, { color: '#6aff96', from: 0.4, to: 2.6, dur: 0.45, rise: 0.4 });
        break;
      case 'jumpLand':
        effects.ring(ev.x, ev.z, { color: '#c8ffd8', from: 0.3, to: 2.4, dur: 0.4 });
        effects.burst(v3(ev.x, 0.2, ev.z), { colors: ['#8a7a5a', '#c8b890', '#ffffff'], count: 20, radius: 0.5, power: 2.5, gravity: 4, maxLife: 0.5 });
        if (ev.id === playerId) camera.shake(0.35);
        break;
      case 'zoneNext':
        if (ev.phase === 0) hud.banner('🌀 Schonzeit: 1 Minute lang kein Kampf – sammle Truhen! Der Sturm kommt bald', 'info');
        else hud.banner(`🌀 Neuer Kreis auf der Minikarte – der Sturm zieht in ${Math.max(0, Math.round(ev.at - state.time))} s weiter`, 'info');
        break;
      case 'zoneShrink': hud.banner('🌀 Der Sturm zieht sich zusammen! Lauf in den weißen Kreis', 'bad'); break;
      case 'peaceEnd': hud.banner('⚔️ Die Schonzeit ist vorbei – jetzt wird gekämpft!', 'bad'); break;
      case 'teamOut': hud.royaleOut?.(royaleTeamName(ev.team, myTeamNow), ev.place, ev.team === myTeamNow); break;
      case 'latePhase': // Minute 20: Spätphase, damit Matches nicht endlos dauern
        hud.banner('⏳ Spätphase: Gebäude bröckeln, Inhibitoren bauen sich nicht mehr auf', 'bad');
        break;
      case 'campBuff': // Glutkrater: Buff-Lager besiegt
        if (e) {
          effects.burst(v3(ev.x, 1.2, ev.z), { colors: ev.buff === 'blue' ? ['#1a3a8a', '#5ab8ff', '#e8f6ff'] : ['#8a1a0a', '#ff6a2a', '#ffe0a0'], count: 40, radius: 0.8, power: 3, gravity: -3, maxLife: 1 });
          if (e.id === playerId) hud.banner(ev.buff === 'blue' ? '🔵 Blauer Buff: Fähigkeiten laden 90 s lang schneller' : '🔴 Roter Buff: Grundangriffe lassen 90 s lang brennen', 'good');
        }
        break;
      case 'gameOver':
        effects.burst(v3(ev.x, 2.5, ev.z), { colors: ['#ffffff', '#ffe08a', '#ff8a5a'], count: 160, radius: 1.5, power: 9, gravity: -5, maxSize: 0.8, maxLife: 1.8 });
        camera.shake(1);
        break;
      case 'gold': if (e && e.id === playerId && ev.amount >= 10) hud.floatText(e, '+' + ev.amount + ' 💰', '#ffd23a', false, 'gold'); break;
      case 'buy': if (e && e.id === playerId) { hud.floatText(e, 'Gekauft!', '#ffe08a', true); effects.ring(e.x, e.z, { color: '#ffd23a', from: 0.4, to: 2, dur: 0.5, rise: 1 }); } break;
      case 'bossSpawn':
        hud.banner?.(ev.which === 'A' ? '🗿 Boss A ist erwacht – besiegt ihn, dann kämpft er für euer Team!' : '🔮 Boss B ist erwacht – sein Sieg stärkt das ganze Team!', 'info');
        break;
      case 'bossSlain': {
        const mine = (ev.which === 'C' ? ev.by : ev.team) === myTeamNow;
        const txt = ev.which === 'A' ? (mine ? '🗿 Boss A besiegt – er erscheint an eurem Nexus und läuft über Mid!' : '🗿 Die Gegner haben Boss A besiegt – er kommt von ihrem Nexus über Mid!')
          : ev.which === 'B' ? (mine ? '🔮 Boss B besiegt – euer Team ist 2 Minuten stärker!' : '🔮 Die Gegner haben Boss B besiegt!')
            : (ev.team === myTeamNow ? 'Euer Boss-Begleiter ist gefallen!' : 'Der gegnerische Boss-Begleiter ist gefallen!');
        hud.banner?.(txt, mine ? 'good' : 'bad');
        if (ev.x !== undefined) {
          effects.burst(v3(ev.x, 1.5, ev.z), { colors: ['#ffe08a', '#ffffff', '#ffb36b'], count: 90, radius: 1.2, power: 6, gravity: -4, maxSize: 0.6, maxLife: 1.2 });
          effects.ring(ev.x, ev.z, { color: '#ffe08a', from: 0.5, to: 7, dur: 0.8, thickness: 0.25 });
        }
        break;
      }
      case 'companionOut': // Boss-Begleiter erscheint am Nexus
        effects.burst(v3(ev.x, 1.5, ev.z), { colors: ['#c9a46a', '#ffe08a', '#ffffff'], count: 70, radius: 1.5, power: 5, gravity: -3, maxSize: 0.6, maxLife: 1.1 });
        effects.ring(ev.x, ev.z, { color: '#ffe08a', from: 0.5, to: 6, dur: 0.7, thickness: 0.25 });
        break;
      case 'recallStart':
        if (e) effects.ring(e.x, e.z, { color: '#9fd8ff', from: 1.8, to: 0.4, dur: 4, rise: 0.4, thickness: 0.08 });
        break;
      case 'recallCancel': if (e && e.id === playerId) hud.floatText(e, 'Rückruf abgebrochen', '#ffd2a0'); break;
      case 'recalled':
        if (e) {
          effects.ring(e.x, e.z, { color: '#9fd8ff', from: 0.3, to: 2.4, dur: 0.6, rise: 1.4 });
          effects.burst(v3(e.x, 0.6, e.z), { colors: ['#4f8dff', '#9fd8ff', '#ffffff'], count: 30, power: 2.5, gravity: 2, maxLife: 0.7 });
          if (e.id === playerId) camera.snap(e);
        }
        break;
      case 'wave': if (ev.n === 1) hud.banner?.('Die Minions sind unterwegs!', 'info'); break;
      case 'parry':
        if (e) { hud.floatText(e, 'Parade!', '#ffe27a', true); effects.ring(e.x, e.z, { color: '#ffffff', from: 0.5, to: 2, dur: 0.3, y: 0.6 }); }
        break;
      case 'talent': if (e && !ev.quiet) hud.floatText(e, ev.name + '!', '#ffd27a', true); break;
      case 'counter': if (e) { hud.floatText(e, 'Konter!', '#ffd27a', true); effects.ring(e.x, e.z, { color: '#ffd27a', from: 0.5, to: 2.4, dur: 0.3, y: 0.6 }); } break;
      case 'shield': if (e) hud.floatText(e, '🛡 +' + ev.amount, '#bfe8ff', true); break;
      case 'shieldBreak': if (e) effects.burst(v3(e.x, 0.9, e.z), { colors: ['#7fb8ff', '#bfe8ff', '#ffffff'], count: 24, radius: 0.8, power: 3, maxLife: 0.4 }); break;
      case 'status': {
        if (!e) break;
        const txt = { shock: 'Erschüttert', stun: 'Betäubt', freeze: 'Eingefroren', root: 'Festgehalten', slow: 'Verlangsamt', mire: 'Stark verlangsamt', blind: 'Geblendet', mark: 'Markiert', haunt: 'Verflucht', knockup: 'Hochgeworfen', drag: 'Gegenwind', weak: 'Verhext', vul: 'Drachenfluch', poison: 'Vergiftet', push: '', shred: 'Rüstung geschwächt', link: 'Gekettet', sap: 'Geschwächt', exposed: 'Verwundbar', lag: 'Träge', grounded: 'Am Boden', fear: 'Verängstigt', revive: '🌸 Frühlingsschutz', bond: '🔌 Starkstrom' }[ev.kind];
        if (txt) hud.floatText(e, txt, '#ffe08a');
        break;
      }
      case 'death':
        if ((state.rift || state.royale) && e?.kind === 'creature') hud.killFeed?.(state, state.entities.find((x) => x.id === ev.by), e, myTeamNow);
        if (v && e.kind !== 'creature' && !e.def.wild) { effects.burst(e.structure ? v3(e.x, 2.5, e.z) : pos, { colors: ['#555566', '#9a96aa', '#e0dcea'], count: e.structure ? 60 : 12, power: e.structure ? 5 : 1.5, gravity: -3, maxLife: 0.8 }); break; }
        if (v) { v.animator?.play('death'); effects.burst(pos, { colors: ['#555566', '#9a96aa', '#e0dcea'], count: 30, power: 2, gravity: -1, maxLife: 0.9 }); }
        break;
      case 'respawn':
        if (v) {
          v.animator?.play('idle');
          effects.ring(e.x, e.z, { color: e.team === 'blue' ? '#7fb8ff' : '#ff8a7a', from: 0.3, to: 2.2, dur: 0.6, rise: 1 });
          if (e.id === playerId) camera.snap(e);
        }
        break;
      case 'levelUp':
        if (e) {
          effects.ring(e.x, e.z, { color: '#ffd23a', from: 0.4, to: 1.6, dur: 0.8, rise: 2.2, thickness: 0.08 });
          effects.burst(v3(e.x, 0.3, e.z), { colors: ['#b08a1a', '#ffd23a', '#fff6c8'], count: 26, power: 1.5, gravity: 3, maxLife: 0.9 });
        }
        break;
      case 'evolve':
        if (v) {
          effects.beam(e.x, e.z, colsOf(e.def.element)[2]);
          effects.burst(v3(e.x, 0.6, e.z), { colors: colsOf(e.def.element), count: 90, radius: 0.6, power: 5, gravity: 1, maxSize: 0.55, maxLife: 1.1 });
          setTimeout(() => {
            if (creatures.get(e.id) !== v) return; // inzwischen neu gestartet
            v.build(e.stage);
            v.animator?.play('evolve');
            effects.ring(e.x, e.z, { color: '#ffffff', from: 0.5, to: 5, dur: 0.6, thickness: 0.2 });
          }, 380);
          if (e.id === playerId) camera.shake(0.6);
          hud.evolveBanner(e);
        }
        break;
    }
  }

  // Schild-Blase und Schutz-Schimmer um eine Kreatur
  // Reichweite gegnerischer Türme als roter Kreis am Boden, sobald du in die Nähe kommst
  const towerRings = new Map();
  function syncTowerRings(state, myTeam) {
    const me = state.entities.find((x) => x.id === playerId);
    for (const t of state.entities) {
      if (t.kind !== 'tower') continue;
      let r = towerRings.get(t.id);
      const range = t.def.kit.A.range;
      const near = me && !me.dead && !t.dead && t.team !== myTeam && Math.hypot(me.x - t.x, me.z - t.z) < range + 7;
      if (!near) { if (r) r.setEnabled(false); continue; }
      if (!r) {
        r = B.MeshBuilder.CreateTorus('towerRange', { diameter: 2 * range, thickness: 0.1, tessellation: 72 }, scene);
        r.material = effects.glowMat('towerRangeMat', '#ff5a4a', 0.5);
        r.isPickable = false;
        r.position.set(t.x, 0.07, t.z);
        towerRings.set(t.id, r);
      }
      r.setEnabled(true);
      const aimed = t.targetId === me.id;
      r.material.alpha = aimed ? 0.75 + Math.sin(performance.now() / 90) * 0.2 : 0.4;
      r.scaling.y = aimed ? 2 : 1;
    }
  }

  function syncAura(v) {
    const e = v.e;
    // 09.12.: eigene Kreatur mit hellem Umriss, damit man sie sofort findet (auch dunkle Kreaturen auf dunklem Boden)
    if (e.id === playerId && v.model && v._outlineModel !== v.model) {
      v._outlineModel = v.model;
      if (!v.model.sprite) for (const m of v.model.meshes || []) if (m.getTotalVertices?.() > 0) { m.renderOutline = true; m.outlineColor = OUTLINE; m.outlineWidth = 0.035; }
    }
    // 09.12.: Leuchtspur beim Sprinten/Springen in der Elementfarbe
    const dashing = !!e.dash && !e.dead && !v._hidden;
    if (dashing && !v._dashTrail) {
      const sc = e.def.stages[e.stage].scale;
      const anchor = new B.TransformNode('dashAnchor', scene); anchor.parent = v.root; anchor.position.y = 0.75 * sc;
      v._dashAnchor = anchor;
      v._dashTrail = effects.trail(anchor, (ELEMENT_UI[e.def.element] || colsOf(e.def.element))[1], { width: 0.8 * sc, length: 24, alpha: 0.42, noGlow: true });
    } else if (!dashing && v._dashTrail) {
      effects.dropTrail(v._dashTrail, 0.35); const a = v._dashAnchor; setTimeout(() => a.dispose(), 400);
      v._dashTrail = null; v._dashAnchor = null;
    }
    const kind = e.dead || v._hidden ? null : e.shieldHp > 0 ? 'shield' : e.counterT > 0 ? 'counter' : e.guardT > 0 ? 'guard' : null;
    if (v._aura && v._auraKind !== kind) { v._aura.material.dispose(); v._aura.dispose(); v._aura = null; }
    if (!kind) { v._auraKind = null; return; }
    if (!v._aura) {
      const sc = e.def.stages[e.stage].scale;
      const hex = kind === 'counter' ? '#ffd27a' : (ELEMENT_UI[e.def.element] || colsOf(e.def.element))[1];
      const m = B.MeshBuilder.CreateSphere('aura', { diameter: 2.4 * sc, segments: 20 }, scene);
      m.material = effects.bubbleMat(hex); // 09.12.: Schutzblase – heller Rand, durchsichtige Mitte
      m.isPickable = false;
      // 08.12.: nicht im Leuchteffekt – sonst wird die Hülle zu einem grellen Ball, der die Kreatur verdeckt
      for (const l of scene.effectLayers || []) l.addExcludedMesh?.(m);
      v._aura = m; v._auraKind = kind;
    }
    const p = v.root.position;
    v._aura.position.set(p.x, p.y + 0.8 * e.def.stages[e.stage].scale, p.z);
    v._aura.scaling.setAll(1 + Math.sin(performance.now() / 180) * 0.03);
    v._aura.rotation.y += 0.01;
  }

  // Bildschirm-Position eines Punkts in der Welt (für Lebensbalken und Zahlen)
  const tmp = new B.Vector3();
  function toScreen(x, y, z) {
    const scale = engine.getHardwareScalingLevel();
    tmp.set(x, y, z);
    const p = B.Vector3.Project(tmp, B.Matrix.IdentityReadOnly, scene.getTransformMatrix(),
      camera.cam.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()));
    return { x: p.x * scale, y: p.y * scale, visible: p.z > 0 && p.z < 1 };
  }
  const headY = (e) => (creatures.get(e.id)?.height || 1.5) * e.def.stages[e.stage].scale;

  return {
    creatures,
    aim,
    toScreen,
    // Alles entfernen (für „Neu starten“)
    setArena(a) { ctx.shadowGen = a.shadowGen; },
    reset(newPlayerId) {
      creatures.forEach((v) => { if (v._aura) { v._aura.material.dispose(); v._aura.dispose(); } if (v._dashTrail) { v._dashTrail.dispose(); v._dashTrail = null; } v.dispose(); }); creatures.clear();
      towerRings.forEach((r) => { r.material.dispose(); r.dispose(); }); towerRings.clear();
      bolts.forEach((v) => { effects.retire(v.trail, 0.1); v.mesh.dispose(); }); bolts.clear();
      projectiles.forEach((v) => { effects.retire(v.trail, 0.1); effects.dropTrail(v.ribbon, 0.05); v.mesh.dispose(); }); projectiles.clear();
      zones.forEach((v) => { if (v.fire) { effects.retire(v.fire, 0.1); v.em.dispose(); } if (v.decal) { v.decal.material.dispose(); v.decal.dispose(); } }); zones.clear();
      aim.hide();
      clearPacks();
      clearChests();
      playerId = newPlayerId;
    },
    update(state, events, alpha, dt) {
      for (const e of state.entities) ensureCreature(e);
      // Ansichten von Einheiten entfernen, die es nicht mehr gibt (gefallene Minions)
      if (creatures.size > state.entities.length) {
        const ids = new Set(state.entities.map((x) => x.id));
        for (const [id, v] of creatures) if (!ids.has(id)) { if (v._aura) { v._aura.material.dispose(); v._aura.dispose(); } if (v._dashTrail) { v._dashTrail.dispose(); v._dashTrail = null; } v.dispose(); creatures.delete(id); }
      }
      for (const ev of events) onEvent(state, ev);
      for (const v of creatures.values()) v.update(dt, alpha);
      // Gegner im Gebüsch, die dein Team nicht sieht, werden ausgeblendet
      const myTeam = state.entities.find((x) => x.id === playerId)?.team || 'blue';
      for (const v of creatures.values()) {
        // im Gebüsch versteckt, eingegraben – oder im Klassisch-Modus im Nebel (niemand aus deinem Team in der Nähe)
        const hidden = (!!v.e.seen && v.e.seen[myTeam] === false) || v.e.burrowT > 0 || (!!(state.rift || state.royale) && !spotted(state, myTeam, v.e));
        if (v._hidden !== hidden) { v._hidden = hidden; v.root.setEnabled(!hidden); }
        syncAura(v);
      }
      syncTowerRings(state, myTeam);
      syncProjectiles(state, alpha);
      syncZones(state);
      syncPacks(state);
      syncAltar(state);
      syncShrines(state);
      syncChests(state);
      syncStorm(state);
      syncBolts(state, alpha);
      effects.update(dt);
      const me = state.entities.find((x) => x.id === playerId);
      if (me) {
        // Battle Royale: ausgeschieden, aber ein Mitspieler lebt noch → Kamera folgt ihm
        const mate = me.dead && state.royale ? state.entities.find((o) => o.kind === 'creature' && !o.dead && o.team === me.team && o !== me) : null;
        camera.update(dt, me.dead ? (mate ? creatures.get(mate.id)?.root.position || null : null) : creatures.get(me.id).root.position);
      }
      hud.updateBars(state.entities.map((e) => {
        const v = creatures.get(e.id);
        const p = toScreen(v.root.position.x, headY(e) + 0.05, v.root.position.z);
        if (v._hidden) p.visible = false;
        return { e, ...p };
      }), playerId);
      hud.tickFloaters(dt, (e) => {
        const v = creatures.get(e.id);
        return toScreen(v.root.position.x, headY(e) + 0.3, v.root.position.z);
      });
    },
  };
}
