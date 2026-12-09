// PLATZHALTER-Figuren (bis echte Modelle kommen), gebaut nach deinen Zeichnungen.
// Jede Kreatur hat zwei klar verschiedene Formen: Stufe 1 (jung) und Stufe 2 (entwickelt).
// Gemalter Look: Farben liegen als Verläufe direkt auf den Formen (helle Brust, dunkle Pfoten,
// Schatten unten), dazu Augen mit Iris und Glanzpunkt und ein heller Lichtsaum am Rand.
// Jede Funktion liefert die beweglichen Teile (mit Gelenken) für den Animator. Blickrichtung: +z.

import { SPRITE_META, SPRITE_SHEET } from '../data/sprites.js';
const BJ = () => window.BABYLON;
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function h1(n) { let h = Math.imul(n | 0, 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }

// ---------- Farbverläufe (Funktionen über die Form: p = Punkt, n = Richtung der Oberfläche) ----------
const C = {
  solid: (c) => () => c,
  // von oben nach unten (y: -0.5 … 0.5 der Grundform)
  vgrad: (top, bottom, from = -0.5, to = 0.5) => (p) => mix(bottom, top, sstep(from, to, p[1])),
  // Grundfarbe mit heller Bauch/Brust-Seite (Richtung dir) und Schatten unten
  belly: (base, bellyC, dir = [0, -0.6, 0.8], amt = 0.55) => (p, n) => {
    const d = n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2];
    return mix(base, bellyC, sstep(1 - amt - 0.15, 1 - amt + 0.15, d));
  },
  // Spitze andersfarbig (entlang einer Achse, z. B. Ohrspitze)
  tip: (base, tipC, axis = 1, from = 0.15, to = 0.5) => (p) => mix(base, tipC, sstep(from, to, p[axis])),
};

function makeMats(scene, name, look) {
  const B = BJ();
  const rim = B.Color3.FromHexString(look.rim || '#fff2dc');
  const skin = new B.StandardMaterial(name + 'skin', scene);
  skin.diffuseColor = B.Color3.White();
  skin.specularColor = new B.Color3(0.1, 0.1, 0.1);
  skin.specularPower = 20;
  skin.emissiveColor = B.Color3.White();
  skin.emissiveFresnelParameters = new B.FresnelParameters({ leftColor: rim.scale(0.42), rightColor: B.Color3.Black(), bias: 0.08, power: 2.4 });
  skin.metadata = { vcol: true };
  const shiny = new B.StandardMaterial(name + 'shiny', scene);   // Augen, Kristalle, Perlen
  shiny.diffuseColor = B.Color3.White();
  shiny.specularColor = new B.Color3(0.9, 0.9, 0.9);
  shiny.specularPower = 64;
  const glow = new B.StandardMaterial(name + 'glow', scene);     // Flammen, Leuchtteile
  glow.diffuseColor = B.Color3.White();
  glow.specularColor = B.Color3.Black();
  glow.emissiveColor = B.Color3.FromHexString(look.glow || look.accent).scale(0.75);
  const glint = new B.StandardMaterial(name + 'glint', scene);
  glint.diffuseColor = B.Color3.White(); glint.emissiveColor = B.Color3.White(); glint.specularColor = B.Color3.Black();
  return { body: skin, shiny, glow, glint };
}

// ---------- Baukasten ----------
function kit(scene, name, look, stage) {
  const B = BJ();
  const mats = makeMats(scene, name, look);
  const root = new B.TransformNode(name + 'root', scene);
  const meshes = [], eyesList = [], nodeList = [root]; // nodeList: alle Gelenke in fester Reihenfolge (Skelett der glatten Körper)
  let seed = 7;
  const paint = (mesh, colorFn, ao = 0.35) => {
    const pos = mesh.getVerticesData('position'), nor = mesh.getVerticesData('normal');
    const n = pos.length / 3, out = new Float32Array(n * 4);
    // Größe der Grundform, damit Verläufe immer von -0.5 bis 0.5 laufen
    let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity, maxR = 0;
    for (let i = 0; i < n; i++) { minY = Math.min(minY, pos[i * 3 + 1]); maxY = Math.max(maxY, pos[i * 3 + 1]); minZ = Math.min(minZ, pos[i * 3 + 2]); maxZ = Math.max(maxZ, pos[i * 3 + 2]); maxR = Math.max(maxR, Math.abs(pos[i * 3])); }
    const hy = Math.max(1e-4, maxY - minY), hz = Math.max(1e-4, maxZ - minZ);
    const s0 = seed++;
    for (let i = 0; i < n; i++) {
      const p = [pos[i * 3] / Math.max(1e-4, maxR * 2), (pos[i * 3 + 1] - minY) / hy - 0.5, (pos[i * 3 + 2] - minZ) / hz - 0.5];
      const nn = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]];
      let c = colorFn(p, nn);
      const shade = 1 - ao * sstep(0.1, -0.9, nn[1]);          // Unterseite dunkler
      const grain = 0.94 + h1(i * 31 + s0) * 0.1;                 // leichte gemalte Unruhe
      c = c.map((v) => v * shade * grain);
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 1;
    }
    mesh.setVerticesData('color', out);
  };
  const attach = (mesh, parent, pos, scl, rot, mat) => {
    mesh._clParent = parent; mesh.isPickable = false; mesh.material = mat || mats.body;
    if (pos) mesh.position.set(...pos);
    if (scl) mesh.scaling.set(...scl);
    if (rot) mesh.rotation.set(...rot);
    meshes.push(mesh);
    return mesh;
  };
  const k = {
    B, mats, root, meshes, eyesList, nodeList, look, stage,
    col: hex,
    node(parent, pos, rot) { const t = new B.TransformNode(name + 'n', scene); t.parent = parent; if (pos) t.position.set(...pos); if (rot) t.rotation.set(...rot); nodeList.push(t); return t; },
    emitter(parent, pos) { const e = new B.Mesh(name + 'em', scene); e.parent = parent; e.position.set(...pos); return e; },
    // Ellipsoid (Grundbaustein für Körper, Kopf, Muskeln)
    ell(parent, pos, size, colorFn, o = {}) {
      const m = B.MeshBuilder.CreateSphere('e', { diameter: 1, segments: o.seg || 14 }, scene);
      paint(m, typeof colorFn === 'function' ? colorFn : C.solid(colorFn), o.ao ?? 0.35);
      return attach(m, parent, pos, size, o.rot, o.mat);
    },
    // sich verjüngender Zylinder (Hals, Gliedmaßen), Mitte bei pos
    cyl(parent, pos, h, dTop, dBot, colorFn, o = {}) {
      const m = B.MeshBuilder.CreateCylinder('c', { height: h, diameterTop: dTop, diameterBottom: dBot, tessellation: o.tess || 12 }, scene);
      paint(m, typeof colorFn === 'function' ? colorFn : C.solid(colorFn), o.ao ?? 0.2);
      return attach(m, parent, pos, o.scl, o.rot, o.mat);
    },
    cone(parent, pos, h, d, colorFn, o = {}) { return k.cyl(parent, pos, h, 0, d, colorFn, { tess: 8, ...o }); },
    crystal(parent, pos, size, colorFn, o = {}) {
      const m = B.MeshBuilder.CreatePolyhedron('p', { type: 1, size }, scene);
      paint(m, typeof colorFn === 'function' ? colorFn : C.solid(colorFn), 0.15);
      return attach(m, parent, pos, o.scl, o.rot, o.mat || mats.shiny);
    },
    torus(parent, pos, d, t, colorFn, o = {}) {
      const m = B.MeshBuilder.CreateTorus('t', { diameter: d, thickness: t, tessellation: o.tess || 24 }, scene);
      paint(m, typeof colorFn === 'function' ? colorFn : C.solid(colorFn), 0.2);
      return attach(m, parent, pos, o.scl, o.rot, o.mat);
    },
    box(parent, pos, w, h, d, colorFn, o = {}) {
      const m = B.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene);
      paint(m, typeof colorFn === 'function' ? colorFn : C.solid(colorFn), 0.2);
      return attach(m, parent, pos, o.scl, o.rot, o.mat);
    },
    // Auge: weiß, farbige Iris, Pupille, Glanzpunkt. Blick nach vorne (+z), leicht zur Seite (side)
    eye(head, pos, d, iris, side, o = {}) {
      const holder = k.node(head, pos, [0, side * (o.out ?? 0.35), 0]);
      const sclera = hex(o.sclera || '#fbf6ee'), ir = hex(iris), pupil = hex('#120a06');
      const m = B.MeshBuilder.CreateSphere('eye', { diameter: 1, segments: 12 }, scene);
      paint(m, (p, n) => (n[2] > 0.9 ? pupil : n[2] > 0.62 ? mix(ir, ir.map((v) => v * 0.55), sstep(0.62, 0.9, n[2])) : sclera), 0.1);
      attach(m, holder, [0, 0, 0], [d * 1.1, d * 1.15 * (o.tall ?? 1.1), d * 0.75], null, mats.shiny);
      const g = B.MeshBuilder.CreateSphere('glint', { diameter: 1, segments: 6 }, scene);
      attach(g, holder, [d * 0.16, d * 0.22, d * 0.33], [d * 0.22, d * 0.22, d * 0.1], null, mats.glint);
      if (o.lid) k.ell(holder, [0, d * 0.62, -d * 0.04], [d * 1.2, d * 0.42, d * 0.8], o.lid, { rot: [0.35, 0, -0.25 * side] });
      eyesList.push(holder);
      return holder;
    },
    // Bein mit Knie: Hüfte → Oberschenkel → Knie → Unterschenkel → Pfote
    leg(parent, pos, o) {
      const hip = k.node(parent, pos);
      const L1 = o.upper, L2 = o.lower;
      k.ell(hip, [0, -L1 * 0.28, o.thigh ? -0.02 : 0], [o.w * 1.45, L1 * 1.0, o.w * (o.thigh ? 1.9 : 1.55)], o.top, { seg: 10 }); // Muskel
      k.cyl(hip, [0, -L1 / 2, 0], L1, o.w * 1.1, o.w * 0.85, C.solid(o.mid));
      const knee = k.node(hip, [0, -L1, 0], [o.kneeRot || 0, 0, 0]);
      k.cyl(knee, [0, -L2 / 2, 0], L2, o.w * 0.8, o.w * 0.62, C.vgrad(o.mid, o.foot, -0.5, 0.3));
      const pawDir = o.paw ?? 0.06;
      if (o.hoof) k.cyl(knee, [0, -L2 - o.w * 0.15, 0.01], o.w * 0.9, o.w * 0.6, o.w * 0.9, C.solid(o.foot), { mat: mats.shiny, tess: 8 });
      else k.ell(knee, [0, -L2 - o.w * 0.1, pawDir], [o.w * 1.25, o.w * 0.75, o.w * 1.7], o.foot, { seg: 10 });
      if (o.claws) for (const cx of [-1, 0, 1]) k.cone(knee, [cx * o.w * 0.35, -L2 - o.w * 0.15, pawDir + o.w * 0.9], o.w * 0.7, o.w * 0.28, o.claws, { rot: [Math.PI / 2.1, 0, 0], mat: mats.shiny, tess: 6 });
      hip.metadata = { knee, front: o.front, side: o.side, rest: 0, kneeRest: o.kneeRot || 0 };
      return hip;
    },
    // Schweif als Kette (jedes Glied hängt am vorigen → weiche Wellenbewegung)
    tail(parent, pos, segs, o = {}) {
      const base = k.node(parent, pos, [o.pitch ?? 0.5, o.yaw ?? 0, 0]);
      base.metadata = { baseYaw: o.yaw ?? 0, basePitch: o.pitch ?? 0.5, chain: [] };
      let cur = base;
      segs.forEach((s, i) => {
        const seg = k.node(cur, [0, 0, i === 0 ? 0 : -s.len * 0.85], [s.bend ?? 0.08, 0, 0]);
        seg.metadata = { rx: s.bend ?? 0.08 };
        k.ell(seg, [0, 0, -s.len * 0.5], [s.d * (s.flat ?? 1), s.d * (s.tall ?? 1), s.len * 1.7], s.color, { mat: s.mat, seg: 12 });
        if (s.extra) s.extra(seg);
        base.metadata.chain.push(seg);
        cur = seg;
      });
      base.metadata.tip = k.emitter(cur, [0, 0, -segs[segs.length - 1].len * 1.05]);
      return base;
    },
  };
  // Alle Teile, die am selben Gelenk hängen und dasselbe Material haben, zu EINEM Objekt verschmelzen.
  // Spart sehr viele Zeichenaufrufe (wichtig fürs iPhone), die Bewegungen bleiben gleich.
  k.finalize = () => {
    const groups = new Map();
    for (const m of meshes) {
      const { x: sx, y: sy, z: sz } = m.scaling, { x: rx, y: ry, z: rz } = m.rotation, { x: px, y: py, z: pz } = m.position;
      const cx = Math.cos(rx), snx = Math.sin(rx), cy = Math.cos(ry), sny = Math.sin(ry), cz = Math.cos(rz), snz = Math.sin(rz);
      const Rz = [[cz, snz, 0], [-snz, cz, 0], [0, 0, 1]], Rx = [[1, 0, 0], [0, cx, snx], [0, -snx, cx]], Ry = [[cy, 0, -sny], [0, 1, 0], [sny, 0, cy]];
      const mm = (a, b) => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
      const R = mm(mm(Rz, Rx), Ry);
      const L = [R[0].map((v) => v * sx), R[1].map((v) => v * sy), R[2].map((v) => v * sz)];
      const det = L[0][0] * (L[1][1] * L[2][2] - L[1][2] * L[2][1]) - L[0][1] * (L[1][0] * L[2][2] - L[1][2] * L[2][0]) + L[0][2] * (L[1][0] * L[2][1] - L[1][1] * L[2][0]);
      const iv = [[(L[1][1] * L[2][2] - L[1][2] * L[2][1]) / det, (L[0][2] * L[2][1] - L[0][1] * L[2][2]) / det, (L[0][1] * L[1][2] - L[0][2] * L[1][1]) / det],
        [(L[1][2] * L[2][0] - L[1][0] * L[2][2]) / det, (L[0][0] * L[2][2] - L[0][2] * L[2][0]) / det, (L[0][2] * L[1][0] - L[0][0] * L[1][2]) / det],
        [(L[1][0] * L[2][1] - L[1][1] * L[2][0]) / det, (L[0][1] * L[2][0] - L[0][0] * L[2][1]) / det, (L[0][0] * L[1][1] - L[0][1] * L[1][0]) / det]];
      const pos = m.getVerticesData('position'), nor = m.getVerticesData('normal');
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        pos[i] = x * L[0][0] + y * L[1][0] + z * L[2][0] + px; pos[i + 1] = x * L[0][1] + y * L[1][1] + z * L[2][1] + py; pos[i + 2] = x * L[0][2] + y * L[1][2] + z * L[2][2] + pz;
        const nx = nor[i], ny = nor[i + 1], nz = nor[i + 2];
        let ax = iv[0][0] * nx + iv[0][1] * ny + iv[0][2] * nz, ay = iv[1][0] * nx + iv[1][1] * ny + iv[1][2] * nz, az = iv[2][0] * nx + iv[2][1] * ny + iv[2][2] * nz;
        const l = Math.hypot(ax, ay, az) || 1; nor[i] = ax / l; nor[i + 1] = ay / l; nor[i + 2] = az / l;
      }
      if (det < 0) { const ind = m.getIndices(); for (let i = 0; i < ind.length; i += 3) { const t2 = ind[i + 1]; ind[i + 1] = ind[i + 2]; ind[i + 2] = t2; } m.setIndices?.(ind); }
      m.setVerticesData('position', pos); m.setVerticesData('normal', nor);
      // Alle Teile brauchen dieselben Datenarten, sonst lassen sie sich nicht verschmelzen
      const nv = pos.length / 3;
      if (!m.getVerticesData('uv')) m.setVerticesData('uv', new Float32Array(nv * 2));
      if (!m.getVerticesData('color')) m.setVerticesData('color', new Float32Array(nv * 4).fill(1));
      m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scaling.set(1, 1, 1);
      const key = m._clParent;
      if (!groups.has(key)) groups.set(key, new Map());
      const byMat = groups.get(key);
      if (!byMat.has(m.material)) byMat.set(m.material, []);
      byMat.get(m.material).push(m);
    }
    const merged = [];
    for (const [parent, byMat] of groups) {
      for (const [mat, list] of byMat) {
        const one = list.length === 1 ? list[0] : B.Mesh.MergeMeshes(list, true, true);
        one.parent = parent; one.material = mat; one.isPickable = false;
        merged.push(one);
      }
    }
    meshes.length = 0; meshes.push(...merged);
  };
  return k;
}

// ===================== Füchse =====================
function buildFox(k, look, stage, kick) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), accent: hex(look.accent) };
  const flame1 = hex('#ff5a12'), flame2 = hex('#ffd23f'), flame3 = hex('#fff6c8');
  // Proportionen: jung = rund und kurzbeinig, entwickelt = schlank, lange Beine
  const P = evo ? { by: 0.66, bs: [0.52, 0.48, 1.08], leg: [0.28, 0.31], w: 0.115, head: 0.52 } : { by: 0.52, bs: [0.52, 0.48, 0.86], leg: [0.22, 0.24], w: 0.105, head: 0.56 };
  const body = k.node(k.root, [0, P.by, 0]);
  k.ell(body, [0, 0, 0], P.bs, C.belly(c.body, c.belly, [0, -0.7, 0.7], 0.45), { seg: 18 });
  k.ell(body, [0, 0.02, P.bs[2] * 0.32], [P.bs[0] * 1.08, P.bs[1] * 1.12, P.bs[2] * 0.55], C.belly(c.body, c.belly, [0, -0.3, 1], 0.55)); // Brust
  k.ell(body, [0, 0.03, -P.bs[2] * 0.3], [P.bs[0] * 1.05, P.bs[1] * 1.0, P.bs[2] * 0.5], C.solid(c.body)); // Hüfte
  // Brustfell-Büschel
  for (let i = 0; i < 5; i++) k.cone(body, [(i - 2) * 0.06, -0.1 - Math.abs(i - 2) * 0.02, P.bs[2] * 0.52], 0.16, 0.1, C.solid(c.belly), { rot: [2.4, 0, (i - 2) * 0.2] });

  // Hals + Kopf
  const neck = k.node(body, [0, P.bs[1] * 0.28, P.bs[2] * 0.4], [0.3, 0, 0]);
  k.ell(neck, [0, 0.1, 0], [0.3, 0.38, 0.3], C.belly(c.body, c.belly, [0, 0, 1], 0.5));
  const head = k.node(neck, [0, 0.24, 0.04], [-0.3, 0, 0]);
  const hs = P.head;
  k.ell(head, [0, 0, 0], [hs * 0.9, hs * 0.78, hs * 0.82], C.belly(c.body, c.belly, [0, -0.8, 0.6], 0.42), { seg: 18 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.cone(head, [0.2 * s * hs / 0.5, -0.06 - i * 0.04, -0.02 - i * 0.02], 0.2 * hs / 0.5, 0.1 * hs / 0.5, C.solid(c.belly), { rot: [0.3, 0, -s * (1.6 + i * 0.25)] }); // Wangenfell
  const snout = k.node(head, [0, -0.07, hs * 0.38], [0.12, 0, 0]);
  k.ell(snout, [0, 0, 0.06], [hs * 0.34, hs * 0.24, hs * 0.52], C.belly(c.body, c.belly, [0, -0.8, 0.5], 0.4));
  k.ell(snout, [0, 0.03, hs * 0.3], [0.07, 0.055, 0.06], C.solid(hex('#1a0e08')), { mat: k.mats.shiny }); // Nase
  for (const s of [-1, 1]) k.eye(head, [0.12 * s * hs / 0.5, 0.05, hs * 0.33], 0.1 * hs / 0.5, look.iris || '#f0a020', s, { tall: 1.0 });
  // Ohren: groß, mit dunkler Spitze und hellem Inneren
  const ears = [];
  for (const s of [-1, 1]) {
    const ep = k.node(head, [0.15 * s * hs / 0.5, 0.17, -0.02], [-0.15, 0, -0.32 * s]);
    const eh = (evo ? 0.4 : 0.36) * hs / 0.5;
    k.cone(ep, [0, eh / 2, 0], eh, eh * 0.62, C.tip(c.body, c.dark, 1, 0.1, 0.45), { tess: 10, scl: [1, 1, 0.45] });
    k.cone(ep, [0, eh * 0.42, 0.035], eh * 0.75, eh * 0.4, C.solid(c.belly), { tess: 8, scl: [1, 1, 0.3] });
    if (look.flames && evo) k.cone(ep, [0, eh + 0.06, 0], 0.18, 0.12, C.vgrad(flame3, flame1), { mat: k.mats.glow });
    ears.push(ep);
  }
  if (look.headband) {
    k.torus(head, [0, 0.12, 0.0], hs * 0.98, 0.06, C.solid(c.accent), { rot: [0.3, 0, 0] });
    for (const s of [-1, 1]) {
      const rb = k.node(head, [0.05 * s, 0.1, -hs * 0.45], [-0.5, 0.35 * s, 0]);
      k.box(rb, [0, 0, -0.17], 0.07, 0.025, evo ? 0.5 : 0.34, C.solid(c.accent));
      ears.push(rb);
    }
  }

  // Beine (Reihenfolge: vorne links, vorne rechts, hinten links, hinten rechts)
  const legs = [];
  const lo = { upper: P.leg[0], lower: P.leg[1], w: P.w, top: C.solid(c.body), mid: c.body, foot: c.dark };
  for (const [x, z, front] of [[-0.15, 0.3, true], [0.15, 0.3, true], [-0.16, -0.3, false], [0.16, -0.3, false]]) {
    legs.push(k.leg(body, [x, -P.bs[1] * 0.18, z * P.bs[2] / 0.9], { ...lo, front, side: Math.sign(x), kneeRot: front ? 0.12 : -0.25, thigh: !front }));
  }
  // Schweife
  const tails = [], tips = [];
  const n = look.tails[Math.min(stage, look.tails.length - 1)];
  const big = evo ? 1.25 : 1;
  for (let i = 0; i < n; i++) {
    const yaw = n > 1 ? (i - (n - 1) / 2) * (n > 2 ? 0.36 : 0.45) : 0;
    const tongues = (seg, len, d, n2) => { for (let q = 0; q < n2; q++) { const a = (q / n2) * Math.PI * 2; k.cone(seg, [Math.cos(a) * d * 0.3, Math.sin(a) * d * 0.3, -len * 0.7], len * 1.1, d * 0.45, C.vgrad(flame3, flame1, -0.5, 0.5), { rot: [-Math.PI / 2 + Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35], mat: k.mats.glow, tess: 6 }); } };
    const segs = look.flames
      ? [{ len: 0.2 * big, d: 0.22 * big, color: C.solid(c.body) }, { len: 0.22 * big, d: 0.3 * big, color: C.belly(c.body, flame1, [0, 0, -1], 0.4) },
        { len: 0.22 * big, d: 0.3 * big, color: C.vgrad(flame2, flame1), mat: k.mats.glow, extra: (sg) => tongues(sg, 0.22 * big, 0.3 * big, 5) },
        { len: 0.2 * big, d: 0.22 * big, color: C.vgrad(flame3, flame2), mat: k.mats.glow, bend: 0.25, extra: (sg) => tongues(sg, 0.24 * big, 0.22 * big, 4) }]
      : [{ len: 0.22 * big, d: 0.24 * big, color: C.solid(c.body) }, { len: 0.26 * big, d: 0.36 * big, color: C.solid(c.body) },
        { len: 0.24 * big, d: 0.32 * big, color: C.vgrad(c.belly, c.body, -0.3, 0.3) }, { len: 0.18 * big, d: 0.2 * big, color: C.solid(c.belly), bend: 0.2 }];
    const t = k.tail(body, [0, 0.08, -P.bs[2] * 0.48], segs, { yaw, pitch: (evo ? 0.75 : 0.55) + Math.abs(yaw) * 0.3 });
    tails.push(t); tips.push(t.metadata.tip);
  }
  // Flammen-Mähne (entwickelter Flammfuchs)
  if (look.flames && evo) {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      k.cone(neck, [Math.cos(a) * 0.17, 0.05 + Math.sin(a) * 0.15, -0.05], 0.36, 0.14, C.vgrad(flame3, flame1), { rot: [-1.1 + Math.sin(a) * 0.3, 0, -Math.cos(a) * 1.0], mat: k.mats.glow });
    }
  }
  if (!look.flames) tips.length = 0;
  return { body, bodyY: P.by, head, neck, legs, tails, ears, tips, gait: 'quad', height: evo ? 1.75 : 1.45 };
}

// Kickfuchs, Stufe 2: steht aufrecht als Kämpfer (wie auf deiner Zeichnung)
function buildFoxFighter(k, look) {
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), accent: hex(look.accent), fur: hex(look.fur || '#c4522a') };
  const body = k.node(k.root, [0, 1.12, 0]);
  k.ell(body, [0, 0, 0], [0.5, 0.62, 0.38], C.belly(c.fur, c.belly, [0, 0.1, 1], 0.5), { seg: 18 }); // Oberkörper
  k.ell(body, [0, -0.3, -0.02], [0.44, 0.34, 0.34], C.solid(c.fur));                                   // Hüfte
  for (let i = 0; i < 5; i++) k.cone(body, [(i - 2) * 0.07, 0.12 - Math.abs(i - 2) * 0.03, 0.17], 0.18, 0.1, C.solid(c.belly), { rot: [2.2, 0, (i - 2) * 0.25] });
  const neck = k.node(body, [0, 0.3, 0.02]);
  const head = k.node(neck, [0, 0.2, 0.04]);
  k.ell(head, [0, 0, 0], [0.42, 0.37, 0.38], C.belly(c.fur, c.belly, [0, -0.8, 0.6], 0.42), { seg: 18 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.cone(head, [0.17 * s, -0.07 - i * 0.035, -0.02 - i * 0.02], 0.16, 0.08, C.solid(c.belly), { rot: [0.3, 0, -s * (1.6 + i * 0.25)] });
  const snout = k.node(head, [0, -0.06, 0.17], [0.15, 0, 0]);
  k.ell(snout, [0, 0, 0.05], [0.16, 0.12, 0.26], C.belly(c.fur, c.belly, [0, -0.8, 0.5], 0.4));
  k.ell(snout, [0, 0.025, 0.17], [0.06, 0.045, 0.05], C.solid(hex('#1a0e08')), { mat: k.mats.shiny });
  for (const s of [-1, 1]) k.eye(head, [0.09 * s, 0.04, 0.15], 0.085, look.iris || '#f0b020', s, { lid: C.solid(c.fur), tall: 0.85 });
  const ears = [];
  for (const s of [-1, 1]) {
    const ep = k.node(head, [0.12 * s, 0.14, -0.02], [-0.1, 0, -0.28 * s]);
    k.cone(ep, [0, 0.13, 0], 0.26, 0.2, C.tip(c.fur, c.dark, 1, 0.1, 0.45), { tess: 10, scl: [1, 1, 0.45] });
    k.cone(ep, [0, 0.1, 0.03], 0.19, 0.12, C.solid(c.belly), { scl: [1, 1, 0.3] });
    ears.push(ep);
  }
  k.torus(head, [0, 0.1, 0], 0.4, 0.05, C.solid(c.accent), { rot: [0.25, 0, 0] });
  for (const s of [-1, 1]) { const rb = k.node(head, [0.05 * s, 0.09, -0.19], [-0.45, 0.4 * s, 0]); k.box(rb, [0, 0, -0.24], 0.07, 0.025, 0.5, C.solid(c.accent)); ears.push(rb); }
  // Arme mit Bandagen-Fäusten
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.27 * s, 0.17, 0.02], [0, 0, 0.15 * s]);
    k.ell(sh, [0, -0.04, 0], [0.18, 0.2, 0.18], C.solid(c.fur));
    k.cyl(sh, [0, -0.17, 0], 0.3, 0.13, 0.11, C.solid(c.fur));
    const elbow = k.node(sh, [0, -0.32, 0], [-1.2, 0, 0]);
    k.cyl(elbow, [0, -0.13, 0], 0.26, 0.11, 0.1, C.vgrad(c.fur, c.dark));
    k.ell(elbow, [0, -0.3, 0.02], [0.16, 0.16, 0.17], C.solid(hex('#efe2c8')));          // Bandage-Faust
    k.torus(elbow, [0, -0.24, 0], 0.13, 0.03, C.solid(hex('#d9c8a6')), { rot: [0, 0, 0] });
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  // Beine (Sprunggelenk wie beim Fuchs)
  const legs = [];
  for (const s of [-1, 1]) {
    legs.push(k.leg(body, [0.15 * s, -0.36, 0], { upper: 0.42, lower: 0.4, w: 0.12, top: C.solid(c.fur), mid: c.fur, foot: c.dark, front: s < 0, side: s, kneeRot: 0.1, paw: 0.08 }));
  }
  const t = k.tail(body, [0, -0.36, -0.16], [{ len: 0.24, d: 0.24, color: C.solid(c.fur) }, { len: 0.26, d: 0.34, color: C.solid(c.fur) }, { len: 0.24, d: 0.3, color: C.vgrad(c.belly, c.fur, -0.3, 0.3) }, { len: 0.16, d: 0.18, color: C.solid(c.belly), bend: 0.2 }], { pitch: 2.3 });
  return { body, bodyY: 1.12, head, neck, legs, arms, tails: [t], ears, tips: [], gait: 'biped', height: 2.2, fighter: true };
}

// ===================== Korallen-Echse (Axolotl) =====================
function buildCoral(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), coral: hex(look.accent), fin: hex(look.extra), pearl: hex('#f6eefc') };
  const body = k.node(k.root, [0, 0.42, 0]);
  k.ell(body, [0, 0, 0], [0.66, 0.42, 1.0], C.belly(c.body, c.belly, [0, -1, 0.2], 0.5), { seg: 18 });
  k.ell(body, [0, 0.02, 0.36], [0.7, 0.45, 0.5], C.belly(c.body, c.belly, [0, -1, 0.3], 0.5));
  // Rückenpunkte
  for (let i = 0; i < 6; i++) k.ell(body, [((i % 2) - 0.5) * 0.24, 0.2, 0.3 - i * 0.14], [0.08, 0.04, 0.08], C.solid(c.dark));
  const neck = k.node(body, [0, 0.08, 0.48]);
  const head = k.node(neck, [0, 0.06, 0.12]);
  k.ell(head, [0, 0, 0.05], [0.62, 0.42, 0.5], C.belly(c.body, c.belly, [0, -1, 0.3], 0.45), { seg: 18 });
  k.ell(head, [0, -0.12, 0.17], [0.5, 0.12, 0.3], C.solid(hex('#d65a6a'))); // Maul
  for (const s of [-1, 1]) k.eye(head, [0.2 * s, 0.1, 0.18], 0.12, look.iris || '#2a7ad8', s, { out: 0.6 });
  // Korallen-Geweih (verzweigt); entwickelt: große Krone
  const ears = [];
  const coralBranch = (parent, len, depth, spread) => {
    k.cyl(parent, [0, len / 2, 0], len, 0.035 + depth * 0.012, 0.05 + depth * 0.015, C.vgrad(mix(c.coral, hex('#ffd0c8'), 0.4), c.coral));
    k.ell(parent, [0, len, 0], [0.07, 0.07, 0.07], C.solid(mix(c.coral, hex('#ffe0d8'), 0.5)));
    if (depth <= 0) return;
    for (const s of [-1, 1]) {
      const b = k.node(parent, [0, len * (0.55 + 0.2 * (s > 0)), 0], [0.2 * s, 0, spread * s]);
      coralBranch(b, len * 0.62, depth - 1, spread);
    }
  };
  for (const s of [-1, 1]) for (let j = 0; j < (evo ? 3 : 2); j++) {
    const base = k.node(head, [0.24 * s, 0.08 + j * 0.03, -0.06 - j * 0.1], [-0.3 - j * 0.25, 0, -1.0 * s - j * 0.2 * s]);
    coralBranch(base, evo ? 0.32 : 0.24, evo ? 2 : 1, 0.6);
    ears.push(base);
  }
  // Perlenkette
  const pearls = evo ? 13 : 9;
  for (let i = 0; i < pearls; i++) {
    const t = -1.35 + (2.7 * i) / (pearls - 1);
    k.ell(body, [Math.sin(t) * 0.33, 0.0 - Math.cos(t) * 0.14, 0.5 - (1 - Math.cos(t)) * 0.1], [0.11, 0.11, 0.11], C.vgrad(c.pearl, mix(c.pearl, c.fin, 0.4)), { mat: k.mats.shiny });
  }
  if (evo) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.ell(body, [0.3 * s + (i % 2) * 0.06 * s, 0.18 + (i > 1 ? 0.06 : 0), 0.25 - i * 0.05], [0.1, 0.1, 0.1], C.solid(c.pearl), { mat: k.mats.shiny });
  // Rückenflosse (entwickelt)
  if (evo) for (let i = 0; i < 5; i++) k.ell(body, [0, 0.28 - Math.abs(i - 2) * 0.03, 0.15 - i * 0.12], [0.03, 0.26 - Math.abs(i - 2) * 0.04, 0.16], C.vgrad(c.fin, c.body), { mat: k.mats.shiny });
  const legs = [];
  for (const [x, z, front] of [[-0.3, 0.3, true], [0.3, 0.3, true], [-0.3, -0.32, false], [0.3, -0.32, false]]) {
    const hip = k.leg(body, [x, -0.08, z], { upper: 0.2, lower: 0.2, w: 0.11, top: C.solid(c.body), mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.2 : -0.2, claws: hex('#e8f4f0') });
    hip.rotation.z = -0.35 * Math.sign(x); // seitlich gespreizt wie eine Echse
    hip.metadata.splay = -0.35 * Math.sign(x);
    legs.push(hip);
  }
  const t = k.tail(body, [0, 0.0, -0.48], [{ len: 0.3, d: 0.36, color: C.solid(c.body) }, { len: 0.3, d: 0.28, color: C.solid(c.body) }, { len: 0.26, d: 0.2, color: C.solid(c.dark),
    extra: (seg) => k.ell(seg, [0, 0.08, -0.25], [0.06, evo ? 0.85 : 0.6, 0.7], C.vgrad(mix(c.fin, hex('#ffffff'), 0.3), c.fin), { mat: k.mats.shiny }) }], { pitch: 0.15 });
  return { body, bodyY: 0.42, head, neck, legs, tails: [t], ears, tips: [], gait: 'quad', height: evo ? 1.7 : 1.45 };
}

// ===================== Waldgolem =====================
function buildGolem(k, look, stage) {
  const evo = stage > 0;
  const c = { bark: hex(look.body), light: hex(look.belly), dark: hex(look.dark), leaf: hex(look.accent), leaf2: hex(look.extra), moss: hex('#6f9a3a') };
  const barkC = (p) => mix(c.dark, c.bark, 0.55 + 0.45 * Math.sin(p[0] * 40 + p[2] * 25) * 0.5 + 0.2); // Holzfasern
  const S = evo ? 1 : 0.72;
  const bodyY = evo ? 1.45 : 0.95;
  const body = k.node(k.root, [0, bodyY, 0]);
  k.ell(body, [0, 0, 0], [1.2 * S, 1.1 * S, 0.85 * S], barkC, { seg: 16 });
  k.ell(body, [0, -0.28 * S, 0.08 * S], [0.95 * S, 0.7 * S, 0.75 * S], C.solid(c.light));
  for (let i = 0; i < 8; i++) { // gedrehte Holzstränge
    const a = (i / 8) * Math.PI * 2;
    k.ell(body, [Math.cos(a) * 0.46 * S, 0, Math.sin(a) * 0.33 * S], [0.18 * S, 0.95 * S, 0.16 * S], C.vgrad(c.bark, c.dark), { rot: [Math.sin(a) * 0.2, 0, Math.cos(a) * 0.25] });
  }
  // leuchtendes Herz (Samen)
  k.ell(body, [0, 0.05 * S, 0.4 * S], [0.3 * S, 0.36 * S, 0.18 * S], C.vgrad(hex('#d8ff8a'), c.leaf), { mat: k.mats.glow });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; k.ell(body, [Math.cos(a) * 0.17 * S, 0.05 * S + Math.sin(a) * 0.21 * S, 0.43 * S], [0.2 * S, 0.08 * S, 0.04 * S], C.solid(c.leaf2), { rot: [0, 0, a] }); }
  // Moos-Flecken
  for (let i = 0; i < (evo ? 9 : 5); i++) { const a = h1(i + 3) * Math.PI * 2; k.ell(body, [Math.cos(a) * 0.48 * S, 0.3 * S + h1(i) * 0.2 * S, Math.sin(a) * 0.32 * S], [0.22 * S, 0.1 * S, 0.22 * S], C.solid(c.moss), { seg: 8 }); }
  const neck = k.node(body, [0, 0.55 * S, 0.12 * S]);
  const head = k.node(neck, [0, 0.12 * S, 0]);
  k.ell(head, [0, 0, 0], [0.58 * S, 0.5 * S, 0.52 * S], barkC, { seg: 16 });
  k.ell(head, [0, -0.12 * S, 0.18 * S], [0.4 * S, 0.12 * S, 0.1 * S], C.solid(hex('#2a1608'))); // Mund
  for (let i = 0; i < 4; i++) k.cone(head, [(i - 1.5) * 0.07 * S, -0.1 * S, 0.22 * S], 0.06 * S, 0.04 * S, C.solid(hex('#f4ead0')), { rot: [Math.PI, 0, 0] });
  for (const s of [-1, 1]) k.eye(head, [0.13 * s * S, 0.06 * S, 0.21 * S], 0.11 * S, look.iris || '#f0a020', s, { lid: barkC, tall: 0.85 });
  // Blätterkrone
  const ears = [];
  const leaves = evo ? 12 : 5;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2;
    const lp = k.node(head, [Math.cos(a) * 0.16 * S, 0.22 * S, Math.sin(a) * 0.14 * S], [0.5 + (i % 2) * 0.3, -a + Math.PI / 2, 0]);
    k.ell(lp, [0, 0.12 * S, 0], [0.2 * S, 0.34 * S, 0.06 * S], C.vgrad(mix(c.leaf, hex('#e8ffb0'), 0.3), c.leaf2));
    ears.push(lp);
  }
  if (!evo) { const sp = k.node(head, [0, 0.25 * S, 0]); k.cyl(sp, [0, 0.12, 0], 0.24, 0.03, 0.05, C.solid(c.dark)); k.ell(sp, [0.08, 0.24, 0], [0.18, 0.06, 0.12], C.solid(c.leaf), { rot: [0, 0, -0.5] }); ears.push(sp); }
  // Arme mit großen Fäusten
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.62 * s * S, 0.28 * S, 0.02], [0, 0, 0.2 * s]);
    k.ell(sh, [0, 0, 0], [0.45 * S, 0.42 * S, 0.42 * S], barkC);
    if (evo) for (let i = 0; i < 3; i++) k.ell(sh, [0.05 * s, 0.2, -0.05 + i * 0.08], [0.14, 0.26, 0.05], C.solid(c.leaf), { rot: [0.3, 0, -0.6 * s] });
    k.cyl(sh, [0, -0.36 * S, 0], 0.62 * S, 0.3 * S, 0.24 * S, C.vgrad(c.bark, c.dark));
    const elbow = k.node(sh, [0, -0.66 * S, 0], [-0.25, 0, 0]);
    k.cyl(elbow, [0, -0.22 * S, 0], 0.5 * S, 0.26 * S, 0.3 * S, barkC);
    k.ell(elbow, [0, -0.55 * S, 0.05 * S], [0.56 * S, 0.5 * S, 0.56 * S], barkC);
    for (let i = 0; i < 3; i++) k.ell(elbow, [(i - 1) * 0.16 * S, -0.62 * S, 0.25 * S], [0.14 * S, 0.14 * S, 0.16 * S], C.solid(c.dark));
    k.ell(elbow, [0, -0.4 * S, 0.1], [0.3 * S, 0.12 * S, 0.3 * S], C.solid(c.moss), { seg: 8 });
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  const legs = [];
  for (const s of [-1, 1]) legs.push(k.leg(body, [0.3 * s * S, -0.45 * S, 0], { upper: 0.42 * S, lower: 0.42 * S, w: 0.2 * S, top: barkC, mid: c.bark, foot: c.dark, front: s < 0, side: s, kneeRot: 0.05, paw: 0.1 * S }));
  return { body, bodyY, head, neck, legs, arms, tails: [], ears, tips: [], gait: 'biped', height: evo ? 2.9 : 2.0 };
}

// ===================== Sturmfalke =====================
function buildBird(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), white: hex(look.belly), dark: hex(look.dark), beak: hex(look.accent), light: hex(look.extra) };
  const S = evo ? 1.1 : 0.85;
  const body = k.node(k.root, [0, 1.35, 0]);
  k.ell(body, [0, 0, 0], [0.5 * S, 0.5 * S, 0.85 * S], C.belly(c.body, c.white, [0, -0.5, 0.9], 0.5), { seg: 18 });
  k.ell(body, [0, 0.05 * S, 0.24 * S], [0.48 * S, 0.5 * S, 0.45 * S], C.belly(c.body, c.white, [0, -0.3, 1], 0.6));
  const neck = k.node(body, [0, 0.22 * S, 0.3 * S]);
  const head = k.node(neck, [0, 0.08 * S, 0.06 * S]);
  k.ell(head, [0, 0, 0], [0.38 * S, 0.36 * S, 0.42 * S], C.solid(c.white), { seg: 16 });
  const beak = k.node(head, [0, -0.02 * S, 0.2 * S]);
  k.ell(beak, [0, 0, 0.04 * S], [0.14 * S, 0.12 * S, 0.2 * S], C.vgrad(c.beak, mix(c.beak, hex('#8a5a10'), 0.5)), { mat: k.mats.shiny });
  k.cone(beak, [0, -0.02 * S, 0.14 * S], 0.12 * S, 0.08 * S, C.solid(mix(c.beak, hex('#5a3a08'), 0.5)), { rot: [2.2, 0, 0], mat: k.mats.shiny });
  for (const s of [-1, 1]) k.eye(head, [0.12 * s * S, 0.05 * S, 0.12 * S], 0.08 * S, look.iris || '#2f7ad8', s, { lid: C.solid(c.white), tall: 0.8, out: 0.7 });
  const ears = [];
  // Federkrone (entwickelt größer)
  for (let i = 0; i < (evo ? 5 : 2); i++) { const cp = k.node(head, [0, 0.14 * S, -0.08 * S - i * 0.04], [-1.2 - i * 0.15, 0, 0]); k.ell(cp, [0, 0.14 * S, 0], [0.05 * S, 0.32 * S, 0.1 * S], C.vgrad(c.light, c.body)); ears.push(cp); }
  // Flügel aus zwei Gelenken mit Federn
  const wings = [];
  const span = evo ? 1.45 : 0.95;
  for (const s of [-1, 1]) {
    const wp = k.node(body, [0.2 * s * S, 0.15 * S, 0.08 * S]);
    k.ell(wp, [0.3 * s * span, 0, -0.05], [0.7 * span, 0.12, 0.5 * S], C.belly(c.body, c.white, [0, -1, 0], 0.4));
    const outer = k.node(wp, [0.6 * s * span, 0, 0]);
    k.ell(outer, [0.3 * s * span, 0, -0.1], [0.65 * span, 0.08, 0.42 * S], C.vgrad(c.light, c.dark));
    const nf = evo ? 6 : 4;
    for (let i = 0; i < nf; i++) {
      const f = k.node(outer, [(0.35 + i * 0.09) * s * span, 0, -0.12 - i * 0.03], [0, s * (0.25 - i * 0.12), 0]);
      k.ell(f, [0.06 * s, 0, -0.16 * S], [0.2, 0.05, 0.55 * S], C.tip(c.body, c.dark, 2, 0.1, -0.5));
    }
    wp.metadata = { outer, side: s };
    wings.push(wp);
  }
  const t = k.node(body, [0, 0.02, -0.3 * S], [0.25, 0, 0]);
  t.metadata = { baseYaw: 0, basePitch: 0.25, chain: [] };
  for (const yaw of evo ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.25, 0, 0.25]) k.ell(t, [Math.sin(yaw) * 0.18, 0, -0.3 * S * (evo ? 1.3 : 1)], [0.16, 0.05, (evo ? 0.85 : 0.6) * S], C.tip(c.body, c.dark, 2, 0.1, -0.5), { rot: [0, yaw, 0] });
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = k.node(body, [0.13 * s * S, -0.3 * S, 0.05]);
    k.cyl(hip, [0, -0.08, 0], 0.18, 0.08, 0.06, C.solid(c.white));
    k.cyl(hip, [0, -0.22, 0], 0.16, 0.05, 0.05, C.solid(c.beak), { mat: k.mats.shiny });
    for (const a of [-0.5, 0, 0.5]) k.cone(hip, [Math.sin(a) * 0.05, -0.3, 0.05], 0.12, 0.05, C.solid(hex('#3a2a10')), { rot: [Math.PI / 2, a, 0], mat: k.mats.shiny });
    hip.metadata = { side: s };
    legs.push(hip);
  }
  return { body, bodyY: 1.35, head, neck, legs, wings, tails: [t], ears, tips: [], gait: 'fly', height: 2.3 };
}

// ===================== Sandschuppen (Schuppentier) =====================
function buildPangolin(k, look, stage) {
  const evo = stage > 0;
  const c = { scale: hex(look.body), light: hex(look.belly), dark: hex(look.dark), claw: hex(look.accent), skin: hex('#8a6a4a') };
  const body = k.node(k.root, [0, 0.52, 0]);
  k.ell(body, [0, 0, 0], [0.7, 0.64, 1.1], C.solid(c.skin), { seg: 16 });
  // Schuppenreihen (überlappend), entwickelt mit Stacheln
  const rows = 8;
  for (let r = 0; r < rows; r++) {
    const z = 0.46 - r * 0.13, arc = 0.32 + Math.sin((r / rows) * Math.PI) * 0.06;
    const per = 5;
    for (let i = 0; i < per; i++) {
      const a = -1.25 + (2.5 * i) / (per - 1) + (r % 2) * 0.12;
      const x = Math.sin(a) * arc, y = Math.cos(a) * arc * 0.95;
      const sc = k.node(body, [x, y, z], [-0.55, 0, -a * 0.9]);
      k.ell(sc, [0, 0, -0.05], [0.24, 0.07, 0.24], C.tip(mix(c.scale, c.light, 0.15), c.dark, 2, 0.2, -0.5));
      if (evo && i === 2) k.cone(sc, [0, 0.08, -0.04], 0.22, 0.12, C.vgrad(c.claw, c.dark), { rot: [-0.5, 0, 0], mat: k.mats.shiny });
    }
  }
  const neck = k.node(body, [0, 0.04, 0.5]);
  const head = k.node(neck, [0, -0.04, 0.1], [0.25, 0, 0]);
  k.ell(head, [0, 0, 0], [0.4, 0.36, 0.42], C.belly(c.skin, c.light, [0, -1, 0.3], 0.5), { seg: 14 });
  for (let i = 0; i < 3; i++) k.ell(head, [0, 0.12, -0.04 - i * 0.08], [0.32 - i * 0.03, 0.08, 0.2], C.tip(c.scale, c.dark, 2, 0.2, -0.5), { rot: [-0.4, 0, 0] });
  const snout = k.node(head, [0, -0.05, 0.18], [0.3, 0, 0]);
  k.cyl(snout, [0, 0, 0.16], 0.36, 0.1, 0.2, C.vgrad(c.skin, c.light), { rot: [Math.PI / 2, 0, 0] });
  k.ell(snout, [0, 0, 0.35], [0.1, 0.08, 0.06], C.solid(hex('#2a1a10')), { mat: k.mats.shiny });
  for (const s of [-1, 1]) k.eye(head, [0.13 * s, 0.06, 0.13], 0.075, look.iris || '#3a2410', s, { tall: 0.9, out: 0.6 });
  if (evo) k.cone(head, [0, 0.2, 0.1], 0.3, 0.12, C.vgrad(c.claw, c.dark), { rot: [0.5, 0, 0], mat: k.mats.shiny }); // Horn
  const legs = [];
  for (const [x, z, front] of [[-0.27, 0.32, true], [0.27, 0.32, true], [-0.28, -0.32, false], [0.28, -0.32, false]]) {
    legs.push(k.leg(body, [x, -0.22, z], { upper: 0.18, lower: 0.18, w: evo ? 0.15 : 0.13, top: C.solid(c.skin), mid: c.skin, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.15 : -0.15, claws: c.claw }));
  }
  const tailSegs = [];
  for (let i = 0; i < 5; i++) tailSegs.push({ len: 0.2, d: 0.42 - i * 0.06, color: C.tip(c.scale, c.dark, 2, 0.2, -0.5), tall: 0.75, extra: evo ? (seg) => k.cone(seg, [0, 0.14 - i * 0.015, -0.08], 0.18, 0.1, C.solid(c.claw), { rot: [-0.6, 0, 0], mat: k.mats.shiny }) : null });
  const t = k.tail(body, [0, -0.02, -0.55], tailSegs, { pitch: -0.15 });
  return { body, bodyY: 0.52, head, neck, legs, tails: [t], ears: [], tips: [], gait: 'quad', height: evo ? 1.7 : 1.45 };
}

// ===================== Eisgeist =====================
function buildGhost(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), light: hex(look.belly), dark: hex(look.dark), glowC: hex(look.accent) };
  k.mats.body.alpha = 0.88;
  k.mats.body.emissiveColor = k.B.Color3.FromHexString(look.body).scale(0.25).add(k.B.Color3.White().scale(0.5));
  const S = evo ? 1.15 : 0.85;
  const body = k.node(k.root, [0, 1.05, 0]);
  k.ell(body, [0, 0.12 * S, 0], [0.8 * S, 0.85 * S, 0.75 * S], C.vgrad(c.light, c.body, -0.5, 0.5), { seg: 18 });
  // Haar-/Flammensträhnen nach oben und hinten
  const ears = [];
  for (let i = 0; i < (evo ? 9 : 6); i++) {
    const a = (i / (evo ? 9 : 6)) * Math.PI - Math.PI / 2;
    const st = k.node(body, [Math.sin(a) * 0.25 * S, 0.42 * S, -0.08 * S], [-0.9, 0, -a * 0.6]);
    k.ell(st, [0, 0.16 * S, 0], [0.16 * S, 0.45 * S, 0.12 * S], C.vgrad(c.light, c.body));
    ears.push(st);
  }
  const head = k.node(body, [0, 0.12 * S, 0.3 * S]);
  for (const s of [-1, 1]) k.eye(head, [0.15 * s * S, 0.05 * S, 0.02], 0.2 * S, look.iris || '#9a4aff', s, { sclera: '#1a0a3a', tall: 1.1, out: 0.25 });
  k.mats.shiny.emissiveColor = k.B.Color3.FromHexString(look.iris || '#9a4aff').scale(0.35);
  k.ell(head, [0, -0.18 * S, 0.05], [0.1 * S, 0.06 * S, 0.04], C.solid(hex('#1a0a3a')));
  // wehende Schleier-Schweife (Kette)
  const tails = [];
  const n = evo ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const yaw = (i - (n - 1) / 2) * 0.5;
    tails.push(k.tail(body, [0, -0.2 * S, -0.1 * S], [{ len: 0.3 * S, d: 0.45 * S, color: C.solid(c.body) }, { len: 0.3 * S, d: 0.34 * S, color: C.solid(c.body) }, { len: 0.28 * S, d: 0.24 * S, color: C.solid(c.light) }, { len: 0.22 * S, d: 0.14 * S, color: C.solid(c.light), bend: 0.3 }], { yaw, pitch: 1.05 }));
  }
  // Arme (entwickelt mit Krallen)
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.36 * s * S, 0.05, 0.12 * S], [0, 0, 0.8 * s]);
    k.ell(sh, [0, -0.18 * S, 0], [0.18 * S, 0.42 * S, 0.18 * S], C.vgrad(c.light, c.body));
    const elbow = k.node(sh, [0, -0.36 * S, 0], [-0.6, 0, 0]);
    k.ell(elbow, [0, -0.14 * S, 0], [0.14 * S, 0.34 * S, 0.14 * S], C.vgrad(c.body, c.light));
    if (evo) for (const a of [-0.4, 0, 0.4]) k.cone(elbow, [Math.sin(a) * 0.06, -0.34 * S, 0.03], 0.2, 0.05, C.solid(c.light), { rot: [Math.PI + 0.3, 0, a] });
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  const tips = [k.emitter(body, [0, -0.2, -0.3])];
  return { body, bodyY: 1.05, head, legs: [], arms, tails, ears, tips, gait: 'hover', height: evo ? 2.4 : 1.9 };
}

// ===================== Blitzschnecke =====================
function buildSnail(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), light: hex(look.belly), dark: hex(look.dark), bolt: hex(look.accent), shell: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.9);
  const S = evo ? 1.15 : 0.9;
  const body = k.node(k.root, [0, 0.24, 0]);
  k.ell(body, [0, 0, 0.1], [0.62 * S, 0.36 * S, 1.45 * S], C.belly(c.body, c.light, [0, -0.2, 1], 0.5), { seg: 16 });
  const neck = k.node(body, [0, 0.12 * S, 0.62 * S], [0.25, 0, 0]);
  k.ell(neck, [0, 0.2 * S, 0], [0.42 * S, 0.62 * S, 0.42 * S], C.belly(c.body, c.light, [0, 0, 1], 0.5));
  const head = k.node(neck, [0, 0.42 * S, 0.02], [-0.25, 0, 0]);
  k.ell(head, [0, 0, 0.04], [0.44 * S, 0.4 * S, 0.42 * S], C.belly(c.body, c.light, [0, -0.5, 0.8], 0.5), { seg: 16 });
  k.ell(head, [0, -0.1 * S, 0.17 * S], [0.22 * S, 0.06 * S, 0.06], C.solid(hex('#6a2a1a'))); // Lächeln
  for (const s of [-1, 1]) k.eye(head, [0.11 * s * S, 0.03, 0.16 * S], 0.11 * S, look.iris || '#3a2a08', s, { tall: 1.1 });
  const ears = [], tips = [];
  for (const s of [-1, 1]) {
    const ap = k.node(head, [0.1 * s * S, 0.16 * S, 0], [-0.2, 0, -0.35 * s]);
    k.cyl(ap, [0, 0.22 * S, 0], 0.44 * S, 0.035, 0.05, C.solid(c.body));
    k.ell(ap, [0, 0.46 * S, 0], [0.16 * S * (evo ? 1.3 : 1), 0.16 * S * (evo ? 1.3 : 1), 0.16 * S * (evo ? 1.3 : 1)], C.solid(hex('#fff6b0')), { mat: k.mats.glow });
    tips.push(k.emitter(ap, [0, 0.46 * S, 0]));
    ears.push(ap);
  }
  // Schneckenhaus: großes Gehäuse, an beiden Seiten eine leuchtende Blitz-Spirale
  const shell = k.node(body, [0, 0.5 * S, -0.34 * S]);
  const sz = (evo ? 1.2 : 1) * S;
  k.ell(shell, [0, 0, 0], [0.72 * sz, 0.98 * sz, 1.0 * sz], C.belly(c.shell, mix(c.shell, c.dark, 0.6), [0, -1, 0], 0.5), { seg: 18 });
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const d = (0.82 - i * 0.16) * sz, off = i * 0.035 * sz;
      k.torus(shell, [sd * (0.33 - i * 0.012) * sz, -off, off * 0.6], d, 0.04 * sz, C.solid(c.bolt), { rot: [0, 0, Math.PI / 2], mat: k.mats.glow, tess: 20 });
    }
    k.ell(shell, [sd * 0.34 * sz, -0.16 * sz, 0.1 * sz], [0.06 * sz, 0.14 * sz, 0.14 * sz], C.solid(hex('#fff6b0')), { mat: k.mats.glow });
  }
  if (evo) for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    k.crystal(shell, [0, Math.cos(a) * 0.48 * sz, Math.sin(a) * 0.5 * sz], 0.1, C.vgrad(hex('#ffffff'), c.bolt), { scl: [0.5, 2.6, 0.5], rot: [a, 0, 0], mat: k.mats.glow });
  }
  return { body, bodyY: 0.24, head, neck, legs: [], tails: [], ears, tips, shell, gait: 'slither', height: evo ? 2.0 : 1.6 };
}

// ===================== Kristalldrache =====================
function buildDragon(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), cr1: hex(look.accent), cr2: hex(look.extra) };
  const crystalC = C.vgrad(mix(c.cr2, hex('#ffffff'), 0.4), c.cr1);
  const by = evo ? 0.75 : 0.55;
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, 0], evo ? [0.6, 0.55, 1.15] : [0.56, 0.5, 0.92], C.belly(c.body, c.belly, [0, -1, 0.3], 0.5), { seg: 18 });
  k.ell(body, [0, 0.02, 0.32], [0.6, 0.55, 0.5], C.belly(c.body, c.belly, [0, -0.6, 0.8], 0.5));
  // Hals (entwickelt länger)
  const neck = k.node(body, [0, 0.2, 0.42], [0.55, 0, 0]);
  const nl = evo ? 0.5 : 0.3;
  k.ell(neck, [0, nl / 2, 0], [0.3, nl * 1.45, 0.32], C.belly(c.body, c.belly, [0, 0, 1], 0.5));
  const head = k.node(neck, [0, nl, 0.02], [-0.55, 0, 0]);
  k.ell(head, [0, 0, 0], [0.42, 0.38, 0.46], C.belly(c.body, c.belly, [0, -1, 0.3], 0.5), { seg: 16 });
  const snout = k.node(head, [0, -0.05, 0.22]);
  k.ell(snout, [0, 0, 0.08], [0.3, 0.2, 0.36], C.belly(c.body, c.belly, [0, -1, 0.2], 0.45));
  k.ell(snout, [0, -0.07, 0.1], [0.26, 0.06, 0.3], C.solid(hex('#c43a4a'))); // Maul
  for (const s of [-1, 1]) k.cone(snout, [0.06 * s, -0.05, 0.2], 0.06, 0.03, C.solid(hex('#ffffff')), { rot: [Math.PI, 0, 0] });
  for (const s of [-1, 1]) k.eye(head, [0.13 * s, 0.07, 0.15], 0.1, look.iris || '#3a8aff', s, { tall: 0.9, out: 0.5 });
  // Kristallkrone
  const ears = [];
  for (let i = 0; i < (evo ? 7 : 3); i++) {
    const a = (i - ((evo ? 7 : 3) - 1) / 2) * 0.35;
    const cp = k.node(head, [Math.sin(a) * 0.15, 0.15, -0.08 - Math.abs(a) * 0.05], [-0.9 + Math.abs(a) * 0.3, 0, -a * 1.2]);
    k.crystal(cp, [0, 0.15, 0], 0.09, crystalC, { scl: [0.6, 2.6 - Math.abs(a), 0.6] });
    ears.push(cp);
  }
  // Kristalle entlang des Rückens
  const n = evo ? 9 : 5;
  for (let i = 0; i < n; i++) {
    const sz = 0.07 + Math.sin((i / n) * Math.PI) * 0.06 * (evo ? 1.4 : 1);
    k.crystal(body, [0, 0.26, 0.3 - i * (evo ? 0.13 : 0.15)], sz, crystalC, { scl: [0.6, 2.4, 1], rot: [-0.45, 0, 0] });
  }
  // Kristallflügel (entwickelt)
  const wings = [];
  if (evo) for (const s of [-1, 1]) {
    const wp = k.node(body, [0.22 * s, 0.25, 0.1], [0, 0, -0.5 * s]);
    k.ell(wp, [0.12 * s, 0.04, 0], [0.3, 0.14, 0.18], C.solid(c.body));
    const outer = k.node(wp, [0.25 * s, 0.05, 0]);
    for (let i = 0; i < 5; i++) {
      const a = -0.35 + i * 0.28;
      const f = k.node(outer, [0, 0, 0], [0, s * a, 0]);
      k.crystal(f, [0.42 * s, 0, 0], 0.14, C.vgrad(mix(c.cr2, hex('#ffffff'), 0.5), c.cr1), { scl: [3.2 - i * 0.35, 0.25, 0.9] });
    }
    wp.metadata = { outer, side: s };
    wings.push(wp);
  }
  const legs = [];
  for (const [x, z, front] of [[-0.2, 0.3, true], [0.2, 0.3, true], [-0.22, -0.3, false], [0.22, -0.3, false]]) {
    legs.push(k.leg(body, [x, -0.15, z], { upper: evo ? 0.3 : 0.22, lower: evo ? 0.32 : 0.24, w: 0.13, top: C.solid(c.body), mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.15 : -0.3, thigh: !front, claws: hex('#e8f0ff') }));
  }
  const segs = [];
  const tn = evo ? 6 : 4;
  for (let i = 0; i < tn; i++) segs.push({ len: 0.24, d: 0.32 - i * (0.24 / tn), color: C.belly(c.body, c.belly, [0, -1, 0], 0.5), extra: (seg) => k.crystal(seg, [0, 0.12 - i * 0.015, -0.1], 0.06, crystalC, { scl: [0.5, 2, 1], rot: [-0.6, 0, 0] }) });
  segs[segs.length - 1].extra = (seg) => k.crystal(seg, [0, 0.05, -0.28], 0.14, crystalC, { scl: [0.5, 1.6, 2.2] });
  const t = k.tail(body, [0, 0.0, -0.5], segs, { pitch: 0.12 });
  return { body, bodyY: by, head, neck, legs, wings, tails: [t], ears, tips: [], gait: 'quad', height: evo ? 2.1 : 1.6 };
}

// ===================== Eishirsch =====================
function buildDeer(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), white: hex(look.belly), dark: hex(look.dark), ice: hex(look.accent) };
  const by = evo ? 1.08 : 0.78;
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, 0], evo ? [0.5, 0.5, 1.05] : [0.42, 0.42, 0.8], C.belly(c.body, c.white, [0, -1, 0.2], 0.5), { seg: 18 });
  if (!evo) for (let i = 0; i < 8; i++) k.ell(body, [((i % 3) - 1) * 0.12, 0.17, 0.25 - i * 0.07], [0.07, 0.03, 0.07], C.solid(c.white)); // Kitz-Punkte
  // Frost-Mähne an der Brust
  for (let i = 0; i < (evo ? 9 : 4); i++) k.cone(body, [((i % 3) - 1) * 0.1, -0.05 - (i % 2) * 0.05, 0.42 + (i > 4 ? 0.04 : 0)], evo ? 0.3 : 0.2, 0.12, C.vgrad(c.white, mix(c.white, c.ice, 0.3)), { rot: [2.3, 0, ((i % 3) - 1) * 0.3], mat: look.flame ? k.mats.glow : undefined });
  if (look.flame) for (let i = 0; i < (evo ? 6 : 3); i++) k.ell(body, [0.2 * (i % 2 ? 1 : -1), 0.05 - i * 0.02, 0.2 - i * 0.14], [0.04, 0.16, 0.2], C.solid(c.ice), { mat: k.mats.glow, rot: [0, 0, 0.5 * (i % 2 ? 1 : -1)] }); // Glutzeichnung
  const neck = k.node(body, [0, 0.18, 0.36], [0.45, 0, 0]);
  const nl = evo ? 0.55 : 0.42;
  k.ell(neck, [0, nl / 2, 0], [0.24, nl * 1.45, 0.3], C.belly(c.body, c.white, [0, 0, 1], 0.5));
  const head = k.node(neck, [0, nl, 0.03], [-0.45, 0, 0]);
  k.ell(head, [0, 0, 0], [0.3, 0.3, 0.38], C.belly(c.body, c.white, [0, -1, 0.3], 0.45), { seg: 16 });
  k.ell(head, [0, -0.06, 0.18], [0.18, 0.16, 0.24], C.belly(c.body, c.white, [0, -1, 0.3], 0.45));
  k.ell(head, [0, -0.04, 0.3], [0.07, 0.05, 0.04], C.solid(hex('#2a2a3a')), { mat: k.mats.shiny });
  for (const s of [-1, 1]) k.eye(head, [0.11 * s, 0.05, 0.1], 0.085, look.iris || '#3a9aff', s, { tall: 0.95, out: 0.6 });
  const ears = [];
  for (const s of [-1, 1]) {
    const ep = k.node(head, [0.14 * s, 0.1, -0.06], [0, 0, -1.2 * s]);
    k.ell(ep, [0, 0.12, 0], [0.12, 0.28, 0.05], C.belly(c.body, c.white, [0, 0, 1], 0.5));
    ears.push(ep);
  }
  // Eis-Geweih: Kitz kleine Stummel, entwickelt riesig verzweigt
  const flame = !!look.flame; // Fackelhirsch (Welle 2): Geweih aus Flammen
  if (flame) k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.95);
  const ice = flame ? C.vgrad(hex(look.extra || '#ffd23f'), c.ice) : C.vgrad(mix(c.ice, hex('#ffffff'), 0.5), c.ice);
  const branch = (parent, len, depth) => {
    k.cyl(parent, [0, len / 2, 0], len, 0.03 + depth * 0.01, 0.05 + depth * 0.012, ice, { mat: flame ? k.mats.glow : k.mats.shiny });
    if (depth <= 0) { if (flame) k.cone(parent, [0, len + 0.06, 0], 0.16, 0.08, ice, { mat: k.mats.glow }); else k.crystal(parent, [0, len, 0], 0.05, ice, { scl: [0.6, 2, 0.6] }); return; }
    for (let i = 0; i < 2; i++) {
      const b = k.node(parent, [0, len * (0.45 + i * 0.4), 0], [-0.2, 0, (i ? -0.55 : 0.6)]);
      branch(b, len * 0.6, depth - 1);
    }
    const top = k.node(parent, [0, len, 0], [0.2, 0, 0.15]);
    branch(top, len * 0.7, depth - 1);
  };
  for (const s of [-1, 1]) {
    const base = k.node(head, [0.08 * s, 0.16, -0.05], [-0.35, 0, -0.45 * s]);
    if (evo) branch(base, 0.42, 2); else branch(base, 0.16, 0);
    ears.push(base);
  }
  const legs = [];
  const L = evo ? [0.42, 0.46] : [0.32, 0.34];
  for (const [x, z, front] of [[-0.13, 0.32, true], [0.13, 0.32, true], [-0.14, -0.32, false], [0.14, -0.32, false]]) {
    legs.push(k.leg(body, [x, -0.18, z * (evo ? 1.15 : 0.9)], { upper: L[0], lower: L[1], w: 0.085, top: C.solid(c.body), mid: c.body, foot: hex('#3a3a48'), front, side: Math.sign(x), kneeRot: front ? 0.1 : -0.35, thigh: !front, paw: 0.02, hoof: true }));
  }
  const t = k.tail(body, [0, 0.12, -0.42], [{ len: 0.12, d: 0.16, color: C.solid(c.body) }, { len: 0.12, d: 0.14, color: C.solid(look.flame ? c.ice : c.white), mat: look.flame ? k.mats.glow : undefined }], { pitch: 1.0 });
  const tips = evo ? [0, 1, 2, 3].map((i) => k.emitter(head, [(i % 2 ? 1 : -1) * 0.4, 0.7 + (i > 1 ? 0.25 : 0), -0.15])) : [];
  return { body, bodyY: by, head, neck, legs, tails: [t], ears, tips, gait: 'quad', height: evo ? 2.6 : 1.8 };
}

// ===================== Auswahl =====================

// ===================== Welle 1: eigene Formen statt geliehener Körper =====================
// Blütenmotte: runder Pelzkörper, zwei Paar große Blütenflügel mit Augenflecken, Fühler
function buildMoth(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), white: hex(look.belly), dark: hex(look.dark), green: hex(look.accent), gold: hex(look.extra) };
  const S = evo ? 1.1 : 0.85;
  const body = k.node(k.root, [0, 1.3, 0]);
  const fuzz = (p) => mix(c.white, c.body, 0.35 + 0.35 * Math.sin(p[1] * 30) * 0.5 + 0.3 * sstep(-0.2, 0.5, -p[2]));
  k.ell(body, [0, 0, 0.05 * S], [0.46 * S, 0.44 * S, 0.5 * S], fuzz, { seg: 16 });          // Brust (flauschig)
  for (let i = 0; i < 4; i++) k.ell(body, [0, -0.03 * S * i, -(0.32 + i * 0.17) * S], [(0.36 - i * 0.06) * S, (0.34 - i * 0.05) * S, 0.24 * S], C.solid(i % 2 ? c.body : mix(c.body, c.dark, 0.35)), { seg: 12 }); // Hinterleib in Ringen
  const neck = k.node(body, [0, 0.12 * S, 0.34 * S]);
  const head = k.node(neck, [0, 0.04 * S, 0.08 * S]);
  k.ell(head, [0, 0, 0], [0.34 * S, 0.32 * S, 0.3 * S], fuzz, { seg: 14 });
  k.ell(head, [0, -0.14 * S, 0.06 * S], [0.42 * S, 0.12 * S, 0.24 * S], C.solid(c.white)); // Pelzkragen
  for (const s of [-1, 1]) k.eye(head, [0.11 * s * S, 0.03 * S, 0.11 * S], 0.12 * S, look.iris || '#c04aa8', s, { tall: 1.1, out: 0.6 });
  k.torus(head, [0, -0.1 * S, 0.17 * S], 0.08 * S, 0.02 * S, C.solid(c.dark), { rot: [0, Math.PI / 2, 0] }); // eingerollter Rüssel
  // Fühler mit Federspitzen
  const ears = [];
  for (const s of [-1, 1]) {
    const an = k.node(head, [0.07 * s * S, 0.13 * S, 0.06 * S], [-0.5, 0, -0.45 * s]);
    k.cyl(an, [0, 0.2 * S, 0], 0.4 * S, 0.015 * S, 0.025 * S, C.solid(c.dark));
    k.ell(an, [0, 0.42 * S, 0], [0.12 * S, 0.2 * S, 0.04 * S], C.vgrad(c.gold, c.body));
    ears.push(an);
  }
  // Flügel: großes Vorderpaar + kleineres Hinterpaar, flach wie Blütenblätter, mit Augenfleck
  const wings = [];
  const span = evo ? 1.35 : 1;
  const wingCol = (base, edge) => (p) => {
    const r = Math.hypot(p[0] * 2 - 0.2, p[2] * 1.6);
    const d = Math.hypot(p[0] * 2 - 0.45, p[2] * 1.4 + 0.05);
    let col = mix(base, edge, sstep(0.55, 0.95, r));
    col = mix(col, c.gold, sstep(0.3, 0.18, d) * 0.9);
    return mix(col, c.dark, sstep(0.12, 0.05, d));
  };
  for (const s of [-1, 1]) {
    const wp = k.node(body, [0.18 * s * S, 0.2 * S, 0.05 * S], [0, 0, 0.25 * s]);
    k.ell(wp, [0.45 * s * span, 0.02, 0.18 * S], [0.95 * span, 0.04, 0.85 * S], wingCol(c.body, c.green), { seg: 16, rot: [0, -0.35 * s, 0] });
    const outer = k.node(wp, [0.1 * s * span, -0.03, -0.1 * S]);
    k.ell(outer, [0.32 * s * span, 0, -0.32 * S], [0.65 * span, 0.04, 0.6 * S], wingCol(mix(c.body, c.white, 0.35), c.green), { seg: 14, rot: [0, 0.45 * s, 0] });
    if (evo) k.ell(outer, [0.45 * s * span, 0, -0.62 * S], [0.14 * span, 0.03, 0.45 * S], C.solid(c.green), { rot: [0, 0.6 * s, 0] }); // Schwanzzipfel
    wp.metadata = { outer, side: s };
    wings.push(wp);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = k.node(body, [0.14 * s * S, -0.3 * S, 0.1]);
    k.cyl(hip, [0, -0.12, 0], 0.26, 0.04, 0.03, C.solid(c.dark));
    hip.metadata = { side: s };
    legs.push(hip);
  }
  return { body, bodyY: 1.3, head, neck, legs, wings, tails: [], ears, tips: [], gait: 'fly', height: 2.2 };
}

// Stromreiher: langer Hals, Dolchschnabel, Blitz-Schopf, lange Stelzenbeine
function buildHeron(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), white: hex(look.belly), dark: hex(look.dark), bolt: hex(look.accent), light: hex(look.extra) };
  const S = evo ? 1.1 : 0.85;
  const body = k.node(k.root, [0, 1.55, 0]);
  k.ell(body, [0, 0, -0.05 * S], [0.42 * S, 0.42 * S, 0.95 * S], C.belly(c.body, c.white, [0, -0.6, 0.6], 0.45), { seg: 16, rot: [-0.25, 0, 0] });
  // Hals in zwei Stücken (S-Kurve)
  k.cyl(body, [0, 0.28 * S, 0.38 * S], 0.4 * S, 0.12 * S, 0.2 * S, C.solid(c.white), { rot: [0.5, 0, 0] });
  k.cyl(body, [0, 0.56 * S, 0.5 * S], 0.32 * S, 0.11 * S, 0.12 * S, C.solid(c.white), { rot: [-0.2, 0, 0] });
  const neck = k.node(body, [0, 0.76 * S, 0.5 * S]);
  const head = k.node(neck, [0, 0.06 * S, 0.06 * S]);
  k.ell(head, [0, 0, 0], [0.24 * S, 0.24 * S, 0.34 * S], C.vgrad(c.dark, c.white, -0.1, 0.4), { seg: 14 });
  const beak = look.crane ? hex('#c8b070') : c.bolt;
  k.cone(head, [0, -0.03 * S, 0.42 * S], 0.62 * S, 0.1 * S, C.vgrad(beak, mix(beak, c.dark, 0.5)), { rot: [Math.PI / 2, 0, 0], mat: k.mats.shiny }); // Dolchschnabel
  for (const s of [-1, 1]) k.eye(head, [0.09 * s * S, 0.04 * S, 0.06 * S], 0.07 * S, look.iris || '#3a7ad8', s, { tall: 0.8, out: 0.8 });
  // Blitz-Schopf nach hinten (leuchtet) – Kranich (Welle 2): rote Haube und lange Schmuckfedern
  const ears = [];
  if (look.crane) {
    k.ell(head, [0, 0.1 * S, -0.02 * S], [0.18 * S, 0.08 * S, 0.2 * S], C.solid(c.bolt));
    for (let i = 0; i < (evo ? 5 : 3); i++) { const cp = k.node(head, [0, 0.1 * S, -0.1 * S], [-2.3 + i * 0.15, (i - (evo ? 2 : 1)) * 0.25, 0]); k.ell(cp, [0, 0.2 * S, 0], [0.05 * S, 0.42 * S, 0.03 * S], C.tip(c.white, c.bolt, 1, -0.1, 0.5)); ears.push(cp); }
  } else for (let i = 0; i < (evo ? 4 : 2); i++) {
    const cp = k.node(head, [0, 0.08 * S, -0.12 * S - i * 0.03], [-2.1 + i * 0.12, 0, 0]);
    k.box(cp, [0, 0.12 * S, 0], 0.03 * S, 0.24 * S, 0.06 * S, C.solid(c.bolt), { rot: [0, 0, 0.5], mat: k.mats.glow });
    k.box(cp, [0.03 * S, 0.3 * S, 0], 0.03 * S, 0.2 * S, 0.06 * S, C.solid(c.bolt), { rot: [0, 0, -0.5], mat: k.mats.glow });
    ears.push(cp);
  }
  // breite Flügel mit dunklen Schwungfedern
  const wings = [];
  const span = evo ? 1.5 : 1.05;
  for (const s of [-1, 1]) {
    const wp = k.node(body, [0.2 * s * S, 0.12 * S, 0.05 * S]);
    k.ell(wp, [0.32 * s * span, 0, -0.1], [0.75 * span, 0.1, 0.6 * S], C.belly(c.body, c.white, [0, -1, 0], 0.35));
    const outer = k.node(wp, [0.62 * s * span, 0, 0]);
    k.ell(outer, [0.32 * s * span, 0, -0.14], [0.7 * span, 0.07, 0.48 * S], C.vgrad(c.body, c.dark));
    for (let i = 0; i < (evo ? 5 : 3); i++) {
      const f = k.node(outer, [(0.4 + i * 0.1) * s * span, 0, -0.18 - i * 0.03], [0, s * (0.2 - i * 0.12), 0]);
      k.ell(f, [0.05 * s, 0, -0.16 * S], [0.18, 0.04, 0.55 * S], C.tip(c.dark, c.bolt, 2, -0.2, -0.5));
    }
    wp.metadata = { outer, side: s };
    wings.push(wp);
  }
  const t = k.node(body, [0, -0.05, -0.75 * S], [0.35, 0, 0]);
  t.metadata = { baseYaw: 0, basePitch: 0.35, chain: [] };
  for (const yaw of [-0.2, 0, 0.2]) k.ell(t, [Math.sin(yaw) * 0.12, 0, -0.18 * S], [0.12, 0.04, 0.45 * S], C.tip(c.body, c.dark, 2, 0.1, -0.5), { rot: [0, yaw, 0] });
  // lange Stelzenbeine
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = k.node(body, [0.12 * s * S, -0.3 * S, 0]);
    k.cyl(hip, [0, -0.3, 0], 0.6, 0.05, 0.035, C.solid(look.crane ? c.dark : c.bolt), { mat: k.mats.shiny });
    k.ell(hip, [0, -0.6, 0], [0.07, 0.07, 0.07], C.solid(look.crane ? c.dark : c.bolt));
    k.cyl(hip, [0, -0.85, 0.04], 0.5, 0.035, 0.03, C.solid(c.bolt), { mat: k.mats.shiny, rot: [0.15, 0, 0] });
    for (const a of [-0.6, 0, 0.6]) k.cone(hip, [Math.sin(a) * 0.08, -1.1, 0.12], 0.22, 0.04, C.solid(c.dark), { rot: [Math.PI / 2, a, 0] });
    hip.metadata = { side: s };
    legs.push(hip);
  }
  return { body, bodyY: 1.55, head, neck, legs, wings, tails: [t], ears, tips: [], gait: 'fly', height: 2.7 };
}

// Schneeeule: kugelrund, großer Kopf mit Gesichtsschleier, Riesenaugen, Federohren, puschelige Füße
function buildOwl(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), white: hex(look.belly), dark: hex(look.dark), ice: hex(look.accent), light: hex(look.extra) };
  const S = evo ? 1.12 : 0.9;
  const speck = (p) => mix(c.body, c.dark, sstep(0.82, 0.95, h1(Math.floor(p[0] * 9 + 9) * 31 + Math.floor(p[1] * 9 + 9) * 7 + Math.floor(p[2] * 9 + 9))) * 0.6);
  const body = k.node(k.root, [0, 1.15, 0]);
  k.ell(body, [0, 0, 0], [0.7 * S, 0.78 * S, 0.68 * S], speck, { seg: 18 });
  k.ell(body, [0, -0.08 * S, 0.2 * S], [0.55 * S, 0.6 * S, 0.4 * S], C.solid(c.white));
  const neck = k.node(body, [0, 0.42 * S, 0.06 * S]);
  const head = k.node(neck, [0, 0.12 * S, 0]);
  k.ell(head, [0, 0, 0], [0.66 * S, 0.56 * S, 0.56 * S], speck, { seg: 18 });
  // Gesichtsschleier (zwei helle Scheiben) + kleiner Hakenschnabel
  for (const s of [-1, 1]) k.ell(head, [0.14 * s * S, 0.02 * S, 0.22 * S], [0.3 * S, 0.32 * S, 0.12 * S], C.solid(mix(c.white, c.light, 0.4)), { rot: [0, 0.35 * s, 0] });
  k.cone(head, [0, -0.08 * S, 0.3 * S], 0.12 * S, 0.08 * S, C.solid(hex('#3a3428')), { rot: [2.4, 0, 0], mat: k.mats.shiny });
  for (const s of [-1, 1]) k.eye(head, [0.14 * s * S, 0.04 * S, 0.27 * S], 0.17 * S, look.iris || '#ffcf3a', s, { tall: 1, out: 0.25 });
  // Federohren
  const ears = [];
  for (const s of [-1, 1]) {
    const ea = k.node(head, [0.22 * s * S, 0.22 * S, 0.02], [-0.2, 0, -0.35 * s]);
    k.cone(ea, [0, 0.1 * S, 0], 0.24 * S, 0.12 * S, C.vgrad(c.ice, c.body));
    ears.push(ea);
  }
  if (evo) k.ell(head, [0, 0.27 * S, -0.05 * S], [0.4 * S, 0.06 * S, 0.3 * S], C.solid(c.ice), { mat: k.mats.glow }); // Eiskrone
  // runde, kurze Flügel
  const wings = [];
  const span = evo ? 1.25 : 0.85;
  for (const s of [-1, 1]) {
    const wp = k.node(body, [0.5 * s * S, 0.1 * S, -0.02]);
    k.ell(wp, [0.22 * s * span, -0.05, -0.05], [0.55 * span, 0.12, 0.62 * S], C.belly(c.body, c.light, [0, -1, 0], 0.4));
    const outer = k.node(wp, [0.45 * s * span, 0, 0]);
    k.ell(outer, [0.25 * s * span, -0.02, -0.1], [0.55 * span, 0.08, 0.55 * S], C.tip(c.body, c.ice, 0, 0.1, 0.5));
    wp.metadata = { outer, side: s };
    wings.push(wp);
  }
  const t = k.node(body, [0, -0.25 * S, -0.55 * S], [0.6, 0, 0]);
  t.metadata = { baseYaw: 0, basePitch: 0.6, chain: [] };
  k.ell(t, [0, 0, -0.12 * S], [0.36 * S, 0.06, 0.3 * S], C.tip(c.body, c.dark, 2, 0, -0.5));
  // puschelige Füße mit Krallen
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = k.node(body, [0.22 * s * S, -0.34 * S, 0.12]);
    k.ell(hip, [0, -0.08, 0.04], [0.26 * S, 0.18 * S, 0.3 * S], C.solid(c.white));
    for (const a of [-0.45, 0, 0.45]) k.cone(hip, [Math.sin(a) * 0.08, -0.14, 0.18], 0.12, 0.05, C.solid(hex('#2a2620')), { rot: [Math.PI / 2, a, 0], mat: k.mats.shiny });
    hip.metadata = { side: s };
    legs.push(hip);
  }
  return { body, bodyY: 1.15, head, neck, legs, wings, tails: [t], ears, tips: [], gait: 'fly', height: 2.3 };
}

// Kiesboxer (Steinkörper, Boxhandschuhe, Stirnband) und Phantomritter (Rüstung, Helm, Schwert, Schild)
function buildStoneBiped(k, look, stage, kind) {
  const evo = stage > 0;
  const knight = kind === 'knight';
  const c = { main: hex(look.body), light: hex(look.belly), dark: hex(look.dark), acc: hex(look.accent), extra: hex(look.extra) };
  const rockC = (p) => mix(c.dark, c.main, 0.55 + 0.4 * (h1(Math.floor(p[0] * 7 + 7) * 13 + Math.floor(p[1] * 7 + 7) * 5 + Math.floor(p[2] * 7 + 7)) - 0.3));
  const plate = (p, n) => mix(c.main, c.light, sstep(0.2, 0.8, n[1] * 0.5 + n[2] * 0.6));
  const skin = knight ? plate : rockC;
  const S = evo ? 1 : 0.74;
  const bodyY = evo ? 1.45 : 0.98;
  const body = k.node(k.root, [0, bodyY, 0]);
  if (knight) {
    k.ell(body, [0, 0.05 * S, 0], [1.0 * S, 1.05 * S, 0.72 * S], skin, { seg: 16 });                       // Brustpanzer
    k.box(body, [0, 0.1 * S, 0.33 * S], 0.12 * S, 0.7 * S, 0.06 * S, C.solid(c.acc), { mat: k.mats.glow }); // leuchtende Naht
    k.cyl(body, [0, -0.45 * S, 0], 0.35 * S, 0.9 * S, 0.8 * S, C.solid(c.dark));                          // Gürtel
    for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; k.box(body, [Math.sin(a) * 0.42 * S, -0.7 * S, Math.cos(a) * 0.3 * S], 0.22 * S, 0.36 * S, 0.05 * S, C.vgrad(c.main, c.dark), { rot: [0.15, a, 0] }); }
  } else {
    k.ell(body, [0, 0, 0], [1.15 * S, 1.0 * S, 0.85 * S], skin, { seg: 12 });
    for (let i = 0; i < 7; i++) { const a = h1(i + 11) * Math.PI * 2; k.crystal(body, [Math.cos(a) * 0.5 * S, (h1(i + 2) - 0.3) * 0.6 * S, Math.sin(a) * 0.36 * S], 0.12 * S, C.solid(mix(c.extra, c.main, h1(i))), { mat: k.mats.body }); } // Kiesel
    k.ell(body, [0, -0.2 * S, 0.3 * S], [0.7 * S, 0.5 * S, 0.3 * S], C.solid(c.light));
  }
  const neck = k.node(body, [0, 0.55 * S, 0.08 * S]);
  const head = k.node(neck, [0, 0.12 * S, 0]);
  const ears = [];
  if (knight) {
    k.ell(head, [0, 0.02 * S, 0], [0.5 * S, 0.56 * S, 0.52 * S], skin, { seg: 16 });                       // Helm
    k.box(head, [0, 0.04 * S, 0.24 * S], 0.36 * S, 0.06 * S, 0.06 * S, C.solid(c.acc), { mat: k.mats.glow }); // Sehschlitz
    k.box(head, [0, -0.1 * S, 0.24 * S], 0.06 * S, 0.22 * S, 0.06 * S, C.solid(c.dark));
    for (let i = 0; i < (evo ? 7 : 4); i++) { const pl = k.node(head, [0, 0.28 * S, 0.12 * S - i * 0.08 * S], [-0.6 - i * 0.15, 0, 0]); k.ell(pl, [0, 0.14 * S, 0], [0.08 * S, 0.3 * S, 0.12 * S], C.vgrad(c.extra, c.acc)); ears.push(pl); }
  } else {
    k.ell(head, [0, 0, 0], [0.56 * S, 0.46 * S, 0.5 * S], skin, { seg: 12 });
    k.box(head, [0, 0.12 * S, 0.02], 0.62 * S, 0.1 * S, 0.5 * S, C.solid(c.acc));                        // Stirnband
    for (const s of [-1, 1]) { const tb = k.node(head, [0.3 * s * S, 0.12 * S, -0.15 * S], [0.6, 0, 0.4 * s]); k.box(tb, [0, -0.12 * S, 0], 0.08 * S, 0.26 * S, 0.03 * S, C.solid(c.acc)); ears.push(tb); }
    for (const s of [-1, 1]) k.eye(head, [0.12 * s * S, 0.0, 0.21 * S], 0.11 * S, look.iris || '#ffb02a', s, { lid: skin, tall: 0.75 });
    k.ell(head, [0, -0.15 * S, 0.2 * S], [0.3 * S, 0.08 * S, 0.1 * S], C.solid(c.dark));
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.6 * s * S, 0.3 * S, 0.02], [0, 0, 0.2 * s]);
    if (knight) k.ell(sh, [0.05 * s, 0.08, 0], [0.55 * S, 0.3 * S, 0.5 * S], C.vgrad(c.light, c.dark), { rot: [0, 0, -0.3 * s] }); // Schulterplatte
    else k.ell(sh, [0, 0, 0], [0.42 * S, 0.4 * S, 0.4 * S], skin);
    k.cyl(sh, [0, -0.34 * S, 0], 0.58 * S, 0.26 * S, 0.22 * S, C.vgrad(c.main, c.dark));
    const elbow = k.node(sh, [0, -0.62 * S, 0], [-0.25, 0, 0]);
    k.cyl(elbow, [0, -0.22 * S, 0], 0.46 * S, 0.22 * S, 0.26 * S, skin);
    if (knight) {
      k.ell(elbow, [0, -0.5 * S, 0.05 * S], [0.3 * S, 0.28 * S, 0.3 * S], C.solid(c.dark));
      if (s > 0) { // Schwert mit leuchtender Klinge
        k.box(elbow, [0, -0.5 * S, 0.25 * S], 0.32 * S, 0.06 * S, 0.06 * S, C.solid(c.extra));
        k.box(elbow, [0, -0.5 * S, 0.85 * S], 0.12 * S, 0.04 * S, 1.1 * S, C.vgrad(c.extra, c.acc), { mat: k.mats.glow });
      } else { // Schild
        k.ell(elbow, [-0.12 * S, -0.35 * S, 0.12 * S], [0.12 * S, 0.8 * S, 0.62 * S], C.belly(c.main, c.acc, [-1, 0, 0], 0.3));
        k.crystal(elbow, [-0.2 * S, -0.35 * S, 0.12 * S], 0.1 * S, C.solid(c.acc), { mat: k.mats.glow });
      }
    } else { // Boxhandschuhe
      const glove = mix(hex('#d8402a'), c.acc, 0.2);
      k.ell(elbow, [0, -0.58 * S, 0.08 * S], [0.62 * S, 0.58 * S, 0.66 * S], C.belly(glove, mix(glove, hex('#ffffff'), 0.4), [0, 0.4, 0.9], 0.35), { mat: k.mats.shiny });
      k.cyl(elbow, [0, -0.3 * S, 0], 0.14 * S, 0.34 * S, 0.34 * S, C.solid(hex('#f4ead0')));
    }
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  const legs = [];
  for (const s of [-1, 1]) legs.push(k.leg(body, [0.3 * s * S, -0.45 * S, 0], { upper: 0.42 * S, lower: 0.42 * S, w: 0.2 * S, top: skin, mid: c.main, foot: c.dark, front: s < 0, side: s, kneeRot: 0.05, paw: 0.1 * S, hoof: knight }));
  return { body, bodyY, head, neck, legs, arms, tails: [], ears, tips: [], gait: 'biped', height: evo ? 2.9 : 2.0 };
}


// ===================== Welle 1, Teil 2 (23.11.): eigene Formen statt geliehener Körper =====================
// Magmolch: flacher Feuer-Salamander, Basalthaut mit glühenden Rissen, gespreizte Beine, dicker Schwanz
function buildNewt(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), lava: hex(look.accent), gold: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.95);
  const S = evo ? 1.2 : 0.95, by = 0.3 * S;
  const skin = (p, n) => mix(mix(c.dark, c.body, 0.5 + 0.5 * h1(Math.floor(p[0] * 9 + 9) * 7 + Math.floor(p[2] * 9 + 9) * 3)), c.belly, sstep(0.3, 0.9, -n[1]) * 0.8);
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, -0.05], [0.72 * S, 0.34 * S, 1.2 * S], skin, { seg: 18 });
  k.ell(body, [0, 0.02, 0.34 * S], [0.68 * S, 0.34 * S, 0.5 * S], skin);
  // glühende Risse auf dem Rücken
  for (let i = 0; i < (evo ? 12 : 8); i++) {
    const z = 0.4 * S - i * 0.09 * S, x = (h1(i + 5) - 0.5) * 0.4 * S;
    k.ell(body, [x, 0.16 * S, z], [0.05 * S, 0.02, (0.12 + h1(i) * 0.1) * S], C.solid(c.lava), { mat: k.mats.glow, rot: [0, (h1(i + 9) - 0.5) * 1.6, 0] });
  }
  if (evo) for (let i = 0; i < 5; i++) k.crystal(body, [0, 0.2 * S, 0.3 * S - i * 0.18 * S], 0.08 * S, C.vgrad(c.gold, c.lava), { scl: [0.6, 2.2 - Math.abs(i - 2) * 0.3, 0.8], rot: [-0.4, 0, 0], mat: k.mats.glow }); // Glut-Schlote
  const neck = k.node(body, [0, 0.04, 0.55 * S]);
  const head = k.node(neck, [0, 0.03, 0.12 * S]);
  k.ell(head, [0, 0, 0.08 * S], [0.66 * S, 0.3 * S, 0.5 * S], skin, { seg: 16 });                  // flacher, breiter Kopf
  k.ell(head, [0, -0.07 * S, 0.24 * S], [0.56 * S, 0.06 * S, 0.24 * S], C.solid(hex('#5a1a0e')));  // breites Maul
  for (const s of [-1, 1]) k.eye(head, [0.22 * s * S, 0.12 * S, 0.12 * S], 0.12 * S, look.iris || '#ffcf3a', s, { out: 0.7, tall: 0.85, lid: C.solid(c.dark) });
  for (const s of [-1, 1]) k.ell(head, [0.3 * s * S, 0.0, 0.05 * S], [0.1 * S, 0.12 * S, 0.1 * S], C.solid(c.lava), { mat: k.mats.glow }); // glühende Wangen
  const legs = [];
  for (const [x, z, front] of [[-0.3, 0.34, true], [0.3, 0.34, true], [-0.32, -0.34, false], [0.32, -0.34, false]]) {
    const hip = k.leg(body, [x * S, -0.04, z * S], { upper: 0.2 * S, lower: 0.18 * S, w: 0.12 * S, top: skin, mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.3 : -0.3, claws: c.gold });
    hip.rotation.z = -0.55 * Math.sign(x); hip.metadata.splay = -0.55 * Math.sign(x); // weit gespreizt wie ein Molch
    legs.push(hip);
  }
  const segs = [];
  const tn = evo ? 5 : 4;
  for (let i = 0; i < tn; i++) segs.push({ len: 0.26 * S, d: (0.38 - i * 0.07) * S, flat: 1.1, tall: 0.8, color: skin, extra: (seg) => k.ell(seg, [0, 0.07 * S * (1 - i * 0.15), -0.12 * S], [0.04 * S, 0.02, 0.18 * S], C.solid(c.lava), { mat: k.mats.glow }) });
  const t = k.tail(body, [0, 0, -0.62 * S], segs, { pitch: 0.12 });
  return { body, bodyY: by, head, neck, legs, tails: [t], ears: [], tips: [k.emitter(body, [0, 0.25 * S, 0])], gait: 'quad', height: evo ? 1.4 : 1.1 };
}

// Wellenotter: langer Otterkörper, runder Kopf mit Schnurrhaaren, Flossen an Wangen und Armen, Schweif als Welle
function buildOtter(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), water: hex(look.accent) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.7);
  const S = evo ? 1.15 : 0.9, by = 0.5 * S;
  const fur = C.belly(c.body, c.belly, [0, -0.6, 0.8], 0.5);
  const fin = C.vgrad(mix(c.water, hex('#ffffff'), 0.5), c.water);
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, -0.05], [0.5 * S, 0.46 * S, 1.15 * S], fur, { seg: 18 });
  k.ell(body, [0, 0.04, 0.36 * S], [0.52 * S, 0.5 * S, 0.5 * S], fur);
  if (evo) for (let i = 0; i < 4; i++) k.ell(body, [0, 0.24 * S, 0.2 * S - i * 0.16 * S], [0.03, (0.18 - i * 0.02) * S, 0.14 * S], fin, { mat: k.mats.shiny }); // Rückenflosse
  const neck = k.node(body, [0, 0.16 * S, 0.5 * S], [0.25, 0, 0]);
  k.ell(neck, [0, 0.1 * S, 0], [0.36 * S, 0.36 * S, 0.34 * S], fur);
  const head = k.node(neck, [0, 0.24 * S, 0.06 * S], [-0.25, 0, 0]);
  k.ell(head, [0, 0, 0], [0.46 * S, 0.4 * S, 0.42 * S], fur, { seg: 16 });
  k.ell(head, [0, -0.07 * S, 0.17 * S], [0.28 * S, 0.2 * S, 0.22 * S], C.solid(c.belly));         // Schnauze
  k.ell(head, [0, -0.01 * S, 0.28 * S], [0.1 * S, 0.07 * S, 0.06 * S], C.solid(hex('#1a1a2a')), { mat: k.mats.shiny }); // Nase
  for (const s of [-1, 1]) {
    k.eye(head, [0.13 * s * S, 0.07 * S, 0.15 * S], 0.1 * S, look.iris || '#2a7ad8', s, { tall: 1.05 });
    for (let w = 0; w < 3; w++) k.cyl(head, [0.17 * s * S, -0.06 * S - w * 0.025, 0.2 * S], 0.22 * S, 0.006, 0.012, C.solid(hex('#f4f8ff')), { rot: [0, 0, Math.PI / 2 + s * (0.1 - w * 0.12)] }); // Schnurrhaare
  }
  const ears = [];
  for (const s of [-1, 1]) {
    const ep = k.node(head, [0.17 * s * S, 0.15 * S, -0.04 * S]);
    k.ell(ep, [0, 0.03, 0], [0.1 * S, 0.09 * S, 0.05 * S], C.solid(c.dark));
    ears.push(ep);
    const cf = k.node(head, [0.21 * s * S, -0.02, -0.05 * S], [0, -0.5 * s, -0.4 * s]); // Wangenflosse
    k.ell(cf, [0.1 * s * S, 0, -0.05], [0.18 * S, 0.04, 0.24 * S], fin, { mat: k.mats.shiny });
    ears.push(cf);
  }
  const legs = [];
  for (const [x, z, front] of [[-0.2, 0.36, true], [0.2, 0.36, true], [-0.22, -0.36, false], [0.22, -0.36, false]]) {
    const hip = k.leg(body, [x * S, -0.14 * S, z * S], { upper: 0.2 * S, lower: 0.2 * S, w: 0.1 * S, top: fur, mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.15 : -0.3, thigh: !front });
    if (front) k.ell(hip, [0.06 * Math.sign(x) * S, -0.2 * S, -0.06], [0.04, 0.2 * S, 0.16 * S], fin, { mat: k.mats.shiny }); // Arm-Flosse
    legs.push(hip);
  }
  // Wellen-Schweif: wird nach hinten dicker und rollt sich zu einer Wasserwelle auf
  const segs = [{ len: 0.22 * S, d: 0.3 * S, color: fur }, { len: 0.22 * S, d: 0.26 * S, color: C.solid(c.body), bend: 0.2 }];
  for (let i = 0; i < (evo ? 4 : 3); i++) segs.push({ len: 0.2 * S, d: (0.3 - i * 0.04) * S, color: fin, mat: k.mats.glow, bend: 0.5, extra: (seg) => k.cone(seg, [0, 0.14 * S, -0.1 * S], 0.22 * S, 0.12 * S, fin, { rot: [-0.6, 0, 0], mat: k.mats.shiny }) });
  const t = k.tail(body, [0, 0.05, -0.6 * S], segs, { pitch: -0.05 }); // rollt sich nach oben zur Welle
  const tips = [t.metadata.tip];
  return { body, bodyY: by, head, neck, legs, tails: [t], ears, tips, gait: 'quad', height: evo ? 1.6 : 1.3 };
}

// Himmelsqualle: schwebende Glocke mit Rüschenrand, leuchtendem Kern, gefiederten Flügeln und langen Tentakeln
function buildJelly(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), light: hex(look.belly), dark: hex(look.dark), acc: hex(look.accent) };
  k.mats.body.alpha = 0.86;
  k.mats.body.emissiveColor = k.B.Color3.FromHexString(look.body).scale(0.3).add(k.B.Color3.White().scale(0.45));
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.8);
  const S = evo ? 1.2 : 0.9, by = 1.35 * S;
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0.12 * S, 0], [1.05 * S, 0.78 * S, 1.0 * S], C.vgrad(c.light, c.body, -0.5, 0.5), { seg: 20 });   // Glocke
  k.ell(body, [0, -0.12 * S, 0], [1.08 * S, 0.12 * S, 1.04 * S], C.solid(c.body));                                     // Unterseite
  k.ell(body, [0, 0.05 * S, 0], [0.45 * S, 0.38 * S, 0.45 * S], C.solid(c.acc), { mat: k.mats.glow });              // leuchtender Kern
  const n = evo ? 16 : 12;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; k.ell(body, [Math.cos(a) * 0.5 * S, -0.12 * S, Math.sin(a) * 0.48 * S], [0.18 * S, 0.1 * S, 0.12 * S], C.solid(c.light), { rot: [0, -a, 0] }); } // Rüschen
  const head = k.node(body, [0, 0.05 * S, 0.42 * S]);
  for (const s of [-1, 1]) k.eye(head, [0.16 * s * S, 0.04, 0.04], 0.13 * S, look.iris || '#6a8aff', s, { out: 0.3, tall: 1.1 });
  k.ell(head, [0, -0.12 * S, 0.06], [0.1 * S, 0.04, 0.04], C.solid(c.dark));
  // gefiederte Flügel (bewegen sich wie Arme im Schwebe-Gang)
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.48 * s * S, 0.2 * S, -0.05], [0, 0, 1.25 * s]);
    const elbow = k.node(sh, [0, -0.05, 0]);
    for (let f = 0; f < (evo ? 6 : 4); f++) {
      const a = -0.5 + f * 0.25;
      k.ell(elbow, [Math.sin(a) * 0.12 * S, -(0.32 + f * 0.04) * S, Math.cos(a) * -0.06], [0.1 * S, (0.6 - f * 0.05) * S, 0.03], C.vgrad(c.light, c.body), { rot: [0, 0, a * s], mat: k.mats.shiny });
    }
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  // Tentakel: lange Ketten, die träge nachschwingen
  const tails = [];
  const tn = evo ? 7 : 6; // nicht zu viele bewegliche Glieder (Zeichenaufrufe auf dem iPhone)
  for (let i = 0; i < tn; i++) {
    const yaw = (i / tn) * Math.PI * 2;
    const r0 = 0.32 * S;
    const segs = [];
    for (let j = 0; j < 4; j++) segs.push({ len: (evo ? 0.26 : 0.22) * S, d: (0.12 - j * 0.018) * S, color: C.solid(j % 2 ? c.light : c.body), bend: -0.08 });
    tails.push(k.tail(body, [Math.sin(yaw) * r0, -0.16 * S, Math.cos(yaw) * r0], segs, { yaw, pitch: -1.3 })); // nach unten hängend
  }
  const tips = [k.emitter(body, [0, 0.05 * S, 0])];
  return { body, bodyY: by, head, legs: [], arms, tails, ears: [], tips, gait: 'hover', height: evo ? 2.9 : 2.2 };
}

// Korallendrache: langer Schlangendrache mit Korallen-Geweih, Bartfäden, Flossenkamm und kurzen Beinen
function buildSerpent(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), coral: hex(look.accent), fin: hex(look.extra) };
  const S = evo ? 1.15 : 0.9, by = 0.62 * S;
  const scale = C.belly(c.body, c.belly, [0, -1, 0.2], 0.5);
  const finC = C.vgrad(mix(c.fin, hex('#ffffff'), 0.35), c.coral);
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, 0.05], [0.44 * S, 0.44 * S, 0.9 * S], scale, { seg: 16 });
  for (let i = 0; i < 4; i++) k.ell(body, [0, 0.24 * S, 0.3 * S - i * 0.16 * S], [0.03, (0.2 - Math.abs(i - 1.5) * 0.03) * S, 0.14 * S], finC, { mat: k.mats.shiny }); // Flossenkamm
  const neck = k.node(body, [0, 0.12 * S, 0.4 * S], [0.75, 0, 0]);
  k.ell(neck, [0, 0.22 * S, 0], [0.3 * S, 0.6 * S, 0.3 * S], scale);
  const head = k.node(neck, [0, 0.48 * S, 0.02], [-0.75, 0, 0]);
  k.ell(head, [0, 0, 0], [0.36 * S, 0.32 * S, 0.42 * S], scale, { seg: 16 });
  const snout = k.node(head, [0, -0.04 * S, 0.22 * S]);
  k.ell(snout, [0, 0, 0.08 * S], [0.26 * S, 0.18 * S, 0.34 * S], scale);
  k.ell(snout, [0, -0.06 * S, 0.1 * S], [0.22 * S, 0.05, 0.28 * S], C.solid(hex('#c43a4a')));
  for (const s of [-1, 1]) {
    k.eye(head, [0.12 * s * S, 0.08 * S, 0.12 * S], 0.09 * S, look.iris || '#2a9ad8', s, { tall: 0.85, out: 0.55 });
    const wh = k.node(snout, [0.1 * s * S, -0.02, 0.18 * S], [0.4, 0.5 * s, 0]); // lange Bartfäden
    k.cyl(wh, [0, 0, -0.25 * S], 0.5 * S, 0.012, 0.03, C.solid(c.fin), { rot: [Math.PI / 2, 0, 0] });
  }
  // Korallen-Geweih
  const ears = [];
  const branch = (parent, len, depth) => {
    k.cyl(parent, [0, len / 2, 0], len, 0.03 + depth * 0.01, 0.045 + depth * 0.012, C.vgrad(mix(c.coral, hex('#ffd0c8'), 0.4), c.coral));
    k.ell(parent, [0, len, 0], [0.06, 0.06, 0.06], C.solid(mix(c.coral, hex('#ffe0d8'), 0.5)));
    if (depth <= 0) return;
    for (const sd of [-1, 1]) { const b = k.node(parent, [0, len * (0.5 + 0.25 * (sd > 0)), 0], [0.25 * sd, 0, 0.55 * sd]); branch(b, len * 0.62, depth - 1); }
  };
  if (look.smoke) { // Rauchlindwurm (Welle 2): zurückgebogene Hörner, glühende Glutflecken, rauchige Flossen
    k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.9);
    for (const s of [-1, 1]) {
      const base = k.node(head, [0.12 * s * S, 0.14 * S, -0.1 * S], [-1.0, 0, -0.25 * s]);
      for (let i = 0; i < (evo ? 5 : 4); i++) k.ell(base, [0, (0.06 + i * 0.09) * S, -i * i * 0.012 * S], [(0.09 - i * 0.014) * S, 0.14 * S, (0.09 - i * 0.014) * S], C.solid(mix(c.dark, c.body, i / 6)), { seg: 10, rot: [-0.3 * i, 0, 0] });
      ears.push(base);
    }
    for (let i = 0; i < (evo ? 9 : 6); i++) k.ell(body, [(h1(i + 3) - 0.5) * 0.5 * S, (0.05 + h1(i) * 0.25) * S, (0.35 - i * 0.1) * S], [0.07 * S, 0.03, 0.12 * S], C.solid(c.coral), { mat: k.mats.glow, rot: [0, h1(i + 7) * 2, 0] });
  } else for (const s of [-1, 1]) { const base = k.node(head, [0.12 * s * S, 0.15 * S, -0.08 * S], [-0.5, 0, -0.5 * s]); branch(base, (evo ? 0.34 : 0.24) * S, evo ? 2 : 1); ears.push(base); }
  // Mähne aus Flossen am Hals
  for (let i = 0; i < (evo ? 6 : 4); i++) { const m = k.node(neck, [0, (0.05 + i * 0.1) * S, -0.12 * S], [-1.1, 0, 0]); k.ell(m, [0, 0.12 * S, 0], [0.04, 0.24 * S, 0.12 * S], finC, { mat: k.mats.shiny }); ears.push(m); }
  const legs = [];
  for (const [x, z, front] of [[-0.18, 0.28, true], [0.18, 0.28, true], [-0.2, -0.26, false], [0.2, -0.26, false]]) {
    legs.push(k.leg(body, [x * S, -0.16 * S, z * S], { upper: 0.22 * S, lower: 0.22 * S, w: 0.09 * S, top: scale, mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.15 : -0.3, claws: hex('#fff0e8') }));
  }
  // langer, gewellter Schlangenschweif mit Flossen
  const segs = [];
  const tn = evo ? 8 : 6;
  for (let i = 0; i < tn; i++) segs.push({ len: 0.26 * S, d: (0.4 - i * (0.3 / tn)) * S, color: scale, bend: 0.04, extra: i % 2 ? (seg) => k.ell(seg, [0, 0.14 * S, -0.12 * S], [0.03, 0.16 * S, 0.14 * S], finC, { mat: k.mats.shiny }) : null });
  segs[tn - 1].extra = (seg) => k.ell(seg, [0, 0.04, -0.3 * S], [0.04, 0.42 * S, 0.36 * S], finC, { mat: k.mats.shiny });
  const t = k.tail(body, [0, 0, -0.48 * S], segs, { pitch: 0.08 });
  return { body, bodyY: by, head, neck, legs, tails: [t], ears, tips: [], gait: 'quad', height: evo ? 2.0 : 1.55 };
}

// Ringermuffel: aufrechter Widder-Ringer mit dicker Wolle, großen gedrehten Hörnern, Bart, Hufen und bandagierten Fäusten
function buildRam(k, look, stage) {
  const evo = stage > 0;
  const c = { fur: hex(look.body), wool: hex(look.belly), dark: hex(look.dark), horn: hex(look.accent) };
  const S = evo ? 1 : 0.76;
  const bodyY = evo ? 1.35 : 0.98;
  const woolC = (p, n) => mix(c.wool, mix(c.wool, c.fur, 0.35), 0.5 + 0.5 * Math.sin(p[0] * 30 + p[1] * 22 + p[2] * 26));
  const furC = C.belly(c.fur, mix(c.fur, c.wool, 0.5), [0, 0, 1], 0.5);
  const body = k.node(k.root, [0, bodyY, 0]);
  k.ell(body, [0, 0.05 * S, 0], [1.05 * S, 1.0 * S, 0.8 * S], furC, { seg: 16 });
  for (let i = 0; i < 9; i++) { const a = h1(i + 3) * Math.PI * 2; k.ell(body, [Math.cos(a) * 0.32 * S, (0.2 + h1(i) * 0.35) * S, Math.sin(a) * 0.25 * S - 0.05], [0.4 * S, 0.34 * S, 0.36 * S], woolC); } // Wollkragen
  k.cyl(body, [0, -0.42 * S, 0], 0.22 * S, 0.86 * S, 0.8 * S, C.solid(look.extra ? hex(look.extra) : c.dark)); // Ringer-Gürtel
  const neck = k.node(body, [0, 0.55 * S, 0.12 * S]);
  const head = k.node(neck, [0, 0.12 * S, 0.06 * S]);
  k.ell(head, [0, 0, 0], [0.46 * S, 0.5 * S, 0.5 * S], furC, { seg: 16 });
  k.ell(head, [0, -0.1 * S, 0.22 * S], [0.3 * S, 0.26 * S, 0.3 * S], C.solid(mix(c.fur, c.wool, 0.4)));  // Schnauze
  k.ell(head, [0, -0.06 * S, 0.36 * S], [0.14 * S, 0.06 * S, 0.05 * S], C.solid(c.dark), { mat: k.mats.shiny });
  k.ell(head, [0, -0.32 * S, 0.14 * S], [0.22 * S, 0.3 * S, 0.18 * S], C.solid(c.wool));                 // Bart
  for (const s of [-1, 1]) k.eye(head, [0.14 * s * S, 0.08 * S, 0.2 * S], 0.09 * S, look.iris || '#8a5a2a', s, { lid: furC, tall: 0.8, out: 0.45 });
  // große gedrehte Hörner (Kette aus immer kleineren Kugeln auf einer Spirale)
  const ears = [];
  const hornC = (p, n) => mix(mix(c.horn, c.dark, 0.25), c.horn, 0.5 + 0.5 * Math.sin(p[1] * 40));
  for (const s of [-1, 1]) {
    const hb = k.node(head, [0.2 * s * S, 0.16 * S, -0.04 * S]);
    const turns = evo ? 1.25 : 0.95, n = evo ? 16 : 12;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = t * turns * Math.PI * 2, r = (0.26 - t * 0.12) * S;
      k.ell(hb, [s * (0.12 * S + Math.sin(a) * r * 0.35 + t * 0.12 * S), Math.cos(a) * r - r * 0.4, -Math.sin(a) * r], [(0.2 - t * 0.12) * S, (0.2 - t * 0.12) * S, (0.2 - t * 0.12) * S], hornC, { seg: 10 });
    }
    ears.push(hb);
    const ep = k.node(head, [0.26 * s * S, 0.0, -0.02], [0, 0, -1.3 * s]); // Schlappohr
    k.ell(ep, [0, 0.1 * S, 0], [0.1 * S, 0.22 * S, 0.06 * S], furC);
    ears.push(ep);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.55 * s * S, 0.3 * S, 0.02], [0, 0, 0.2 * s]);
    k.ell(sh, [0, 0, 0], [0.42 * S, 0.42 * S, 0.42 * S], woolC);
    k.cyl(sh, [0, -0.32 * S, 0], 0.55 * S, 0.24 * S, 0.2 * S, furC);
    const elbow = k.node(sh, [0, -0.6 * S, 0], [-0.25, 0, 0]);
    k.cyl(elbow, [0, -0.2 * S, 0], 0.42 * S, 0.2 * S, 0.24 * S, furC);
    k.cyl(elbow, [0, -0.36 * S, 0], 0.16 * S, 0.27 * S, 0.27 * S, C.solid(hex('#f4ead0')));        // Bandage
    k.ell(elbow, [0, -0.52 * S, 0.06 * S], [0.4 * S, 0.36 * S, 0.42 * S], C.solid(c.dark));         // Faust
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  const legs = [];
  for (const s of [-1, 1]) legs.push(k.leg(body, [0.28 * s * S, -0.45 * S, 0], { upper: 0.4 * S, lower: 0.42 * S, w: 0.19 * S, top: woolC, mid: c.fur, foot: hex('#2a2018'), front: s < 0, side: s, kneeRot: 0.05, paw: 0.08 * S, hoof: true }));
  const t = k.tail(body, [0, -0.3 * S, -0.38 * S], [{ len: 0.12, d: 0.2, color: woolC }], { pitch: 0.9 });
  return { body, bodyY, head, neck, legs, arms, tails: [t], ears, tips: [], gait: 'biped', height: evo ? 2.8 : 2.0 };
}


// ===================== Welle 2 (08.12.2026): eigene Formen nach den Konzeptbildern =====================
// Tidenkrake: runder Kopf-Mantel, große Augen, acht Arme mit hellen Saugnäpfen und Wasserwirbeln
function buildOctopus(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), light: hex(look.belly), dark: hex(look.dark), water: hex(look.accent), foam: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.6);
  const S = evo ? 1.15 : 0.9, by = 0.95 * S;
  const skin = (p, n) => mix(mix(c.body, c.dark, sstep(0.2, 0.6, -n[1])), c.light, sstep(0.86, 0.95, h1(Math.floor(p[0] * 11 + 11) * 17 + Math.floor(p[1] * 11 + 11) * 5 + Math.floor(p[2] * 11 + 11))) * 0.7);
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0.38 * S, -0.12 * S], [0.95 * S, 1.0 * S, 1.0 * S], skin, { seg: 20, rot: [-0.35, 0, 0] });        // Mantel
  k.ell(body, [0, 0, 0.08 * S], [0.82 * S, 0.62 * S, 0.74 * S], skin, { seg: 18 });                                      // Kopf
  if (evo) for (let i = 0; i < 6; i++) k.ell(body, [Math.sin(i) * 0.3 * S, (0.5 + (i % 3) * 0.15) * S, (-0.1 - (i % 2) * 0.2) * S], [0.18 * S, 0.06, 0.18 * S], C.solid(c.water), { mat: k.mats.glow, rot: [0.4, i, 0] }); // Wasserwirbel
  const head = k.node(body, [0, 0.02, 0.36 * S]);
  for (const s of [-1, 1]) k.eye(head, [0.2 * s * S, 0.08 * S, 0], 0.17 * S, look.iris || '#3ab0ff', s, { tall: 1.05, out: 0.45, lid: skin });
  k.ell(head, [0, -0.14 * S, 0.02], [0.18 * S, 0.06 * S, 0.06 * S], C.solid(c.dark));                                     // Mund
  const tails = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const yaw = (i / n) * Math.PI * 2 + 0.2;
    const segs = [];
    for (let j = 0; j < 5; j++) segs.push({ len: (evo ? 0.32 : 0.28) * S, d: (0.26 - j * 0.04) * S, flat: 1.2, tall: 0.8, color: (p, nn) => (nn[1] < -0.4 ? c.light : skin(p, nn)), bend: j < 2 ? 0.05 : 0.3,
      extra: j === 4 ? (seg) => k.ell(seg, [0, 0.03, -0.2 * S], [0.1 * S, 0.06, 0.18 * S], C.solid(c.water), { mat: k.mats.glow }) : null });
    tails.push(k.tail(body, [Math.sin(yaw) * 0.5 * S, -0.3 * S, Math.cos(yaw) * 0.46 * S], segs, { yaw, pitch: -0.25 })); // flach nach außen, Spitzen rollen sich ein
  }
  return { body, bodyY: by, head, legs: [], arms: [], tails, ears: [], tips: [k.emitter(body, [0, 0.5 * S, 0])], gait: 'hover', height: evo ? 2.4 : 1.9 };
}

// Kaktusklaue: grüne Stachel-Echse auf hohen Beinen, Stachelreihen, rote Blüte auf dem Kopf, eingerollter Stachelschwanz
function buildGecko(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), spike: hex(look.accent), flower: hex(look.extra) };
  const S = evo ? 1.15 : 0.9, by = 0.62 * S;
  const skin = (p, n) => mix(mix(c.body, c.dark, 0.35 * h1(Math.floor(p[0] * 13 + 13) * 7 + Math.floor(p[2] * 13 + 13) * 3)), c.belly, sstep(0.2, 0.8, -n[1]) * 0.85);
  const spike = C.vgrad(c.spike, mix(c.spike, c.dark, 0.3));
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, -0.02], [0.5 * S, 0.42 * S, 1.0 * S], skin, { seg: 18 });
  for (let i = 0; i < (evo ? 9 : 6); i++) for (const s of [-1, 0, 1]) if (s === 0 || i % 2) k.cone(body, [s * 0.16 * S, (0.2 - Math.abs(s) * 0.05) * S, (0.38 - i * 0.1) * S], 0.14 * S, 0.06 * S, spike, { rot: [-0.25, 0, s * 0.5], mat: k.mats.shiny });
  const neck = k.node(body, [0, 0.1 * S, 0.45 * S], [0.3, 0, 0]);
  k.ell(neck, [0, 0.08 * S, 0.04], [0.32 * S, 0.34 * S, 0.34 * S], skin);
  const head = k.node(neck, [0, 0.18 * S, 0.1 * S], [-0.3, 0, 0]);
  k.ell(head, [0, 0, 0.06 * S], [0.44 * S, 0.34 * S, 0.5 * S], skin, { seg: 16 });
  k.ell(head, [0, -0.08 * S, 0.24 * S], [0.34 * S, 0.12 * S, 0.24 * S], C.solid(c.belly));
  for (const s of [-1, 1]) k.eye(head, [0.15 * s * S, 0.08 * S, 0.16 * S], 0.11 * S, look.iris || '#ffcf3a', s, { tall: 0.95, out: 0.6, lid: skin });
  const ears = [];
  const fl = k.node(head, [0.06 * S, 0.16 * S, -0.06 * S], [0.2, 0, -0.3]);       // Blüte
  for (let i = 0; i < (evo ? 8 : 6); i++) { const a = (i / (evo ? 8 : 6)) * Math.PI * 2; k.ell(fl, [Math.cos(a) * 0.08 * S, 0.06 * S, Math.sin(a) * 0.08 * S], [0.12 * S, 0.04, 0.2 * S], C.vgrad(mix(c.flower, hex('#ffffff'), 0.35), c.flower), { rot: [0.5, -a + Math.PI / 2, 0] }); }
  k.ell(fl, [0, 0.08 * S, 0], [0.08 * S, 0.06 * S, 0.08 * S], C.solid(hex('#ffd23f')));
  ears.push(fl);
  const legs = [];
  for (const [x, z, front] of [[-0.22, 0.36, true], [0.22, 0.36, true], [-0.24, -0.34, false], [0.24, -0.34, false]]) {
    const hip = k.leg(body, [x * S, -0.12 * S, z * S], { upper: 0.24 * S, lower: 0.24 * S, w: 0.1 * S, top: skin, mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.2 : -0.35, thigh: !front, claws: c.spike });
    hip.rotation.z = -0.25 * Math.sign(x); hip.metadata.splay = -0.25 * Math.sign(x);
    legs.push(hip);
  }
  const segs = [];
  const tn = evo ? 6 : 5;
  for (let i = 0; i < tn; i++) segs.push({ len: 0.22 * S, d: (0.28 - i * 0.035) * S, color: skin, bend: 0.32, extra: (seg) => k.cone(seg, [0, 0.1 * S, -0.1 * S], 0.12 * S, 0.05 * S, spike, { rot: [-0.4, 0, 0], mat: k.mats.shiny }) });
  const t = k.tail(body, [0, 0.05, -0.5 * S], segs, { pitch: -0.3 }); // rollt sich nach oben
  return { body, bodyY: by, head, neck, legs, tails: [t], ears, tips: [], gait: 'quad', height: evo ? 1.7 : 1.35 };
}

// Wolkenbär / Gletscherbär: schwerer Bär auf vier Beinen. Wolke = Körper aus Wolkenballen; Eis = Kristallkamm auf dem Rücken
function buildBear(k, look, stage, kind) {
  const evo = stage > 0;
  const cloud = kind === 'cloud';
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), acc: hex(look.accent), extra: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(cloud ? 0.8 : 0.5);
  const S = evo ? 1.2 : 0.95, by = 0.72 * S;
  const fur = C.belly(c.body, c.belly, [0, 0.3, 0.9], 0.45);
  const puff = (p, n) => mix(c.extra, c.belly, sstep(-0.5, 0.7, n[1]));
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0.02, -0.04], [0.92 * S, 0.8 * S, 1.3 * S], fur, { seg: 18 });
  k.ell(body, [0, 0.14 * S, 0.36 * S], [0.86 * S, 0.78 * S, 0.7 * S], fur, { seg: 16 });                     // Schulterbuckel
  if (cloud) for (let i = 0; i < (evo ? 14 : 10); i++) { const a = h1(i + 21) * Math.PI * 2, y = h1(i + 4); k.ell(body, [Math.cos(a) * 0.38 * S, (0.12 + y * 0.32) * S, (0.5 - i * (1.0 / (evo ? 14 : 10))) * S], [(0.38 + h1(i) * 0.14) * S, (0.32 + h1(i + 9) * 0.1) * S, 0.36 * S], puff, { seg: 12 }); } // Wolkenballen
  else for (let i = 0; i < (evo ? 11 : 7); i++) k.crystal(body, [(h1(i + 2) - 0.5) * 0.55 * S, (0.36 + h1(i) * 0.12) * S, (0.42 - i * (1.0 / (evo ? 11 : 7))) * S], (0.13 + h1(i + 5) * 0.08) * S, C.vgrad(mix(c.acc, hex('#ffffff'), 0.4), c.acc), { scl: [0.7, 2.0, 0.8], rot: [-0.3, h1(i), (h1(i + 1) - 0.5) * 0.7] }); // Eiskristalle
  if (cloud && evo) for (let i = 0; i < 3; i++) k.box(body, [(i - 1) * 0.3 * S, 0.6 * S, (0.1 - i * 0.25) * S], 0.05 * S, 0.3 * S, 0.05 * S, C.solid(c.acc), { mat: k.mats.glow, rot: [0, 0, (i - 1) * 0.6] }); // Blitze in der Wolke
  const neck = k.node(body, [0, 0.12 * S, 0.66 * S], [0.1, 0, 0]);
  const head = k.node(neck, [0, 0.02, 0.14 * S], [-0.1, 0, 0]);
  k.ell(head, [0, 0, 0], [0.56 * S, 0.5 * S, 0.52 * S], fur, { seg: 16 });
  k.ell(head, [0, -0.08 * S, 0.24 * S], [0.3 * S, 0.24 * S, 0.3 * S], C.solid(cloud ? c.belly : mix(c.belly, c.dark, 0.1)));      // Schnauze
  k.ell(head, [0, -0.02 * S, 0.38 * S], [0.12 * S, 0.08 * S, 0.06 * S], C.solid(hex('#1a1a24')), { mat: k.mats.shiny });         // Nase
  k.ell(head, [0, -0.17 * S, 0.3 * S], [0.16 * S, 0.05 * S, 0.06 * S], C.solid(hex('#5a2030')));                                  // offenes Maul
  for (const s of [-1, 1]) k.eye(head, [0.15 * s * S, 0.08 * S, 0.2 * S], 0.08 * S, look.iris || '#3a6ad8', s, { tall: 0.9, out: 0.4, lid: fur });
  const ears = [];
  for (const s of [-1, 1]) { const ep = k.node(head, [0.2 * s * S, 0.22 * S, -0.04 * S]); k.ell(ep, [0, 0.04, 0], [0.14 * S, 0.13 * S, 0.07 * S], fur); ears.push(ep); }
  const legs = [];
  for (const [x, z, front] of [[-0.3, 0.42, true], [0.3, 0.42, true], [-0.32, -0.42, false], [0.32, -0.42, false]]) {
    legs.push(k.leg(body, [x * S, -0.32 * S, z * S], { upper: 0.24 * S, lower: 0.22 * S, w: 0.26 * S, top: cloud ? puff : fur, mid: c.body, foot: cloud ? c.extra : c.body, front, side: Math.sign(x), kneeRot: front ? 0.05 : -0.2, thigh: !front, claws: hex(cloud ? '#8a90b8' : '#3a4a5a') }));
  }
  const t = k.tail(body, [0, 0.12 * S, -0.68 * S], [{ len: 0.1, d: 0.2 * S, color: cloud ? puff : fur }], { pitch: 0.8 });
  return { body, bodyY: by, head, neck, legs, tails: [t], ears, tips: cloud ? [k.emitter(body, [0, 0.6 * S, 0])] : [], gait: 'quad', height: evo ? 2.3 : 1.8 };
}

// Obsidianbock: kräftiger Bock mit Mähne, großen Schneckenhörnern und (entwickelt) schwarzen Glassplittern auf dem Rücken
function buildGoat(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), mane: hex(look.belly), dark: hex(look.dark), horn: hex(look.accent), glass: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.glow || look.extra).scale(0.7);
  const S = evo ? 1.12 : 0.9, by = 0.95 * S;
  const fur = C.belly(c.body, mix(c.body, c.mane, 0.4), [0, -1, 0.2], 0.5);
  const maneC = (p, n) => mix(c.mane, mix(c.mane, c.body, 0.4), 0.5 + 0.5 * Math.sin(p[0] * 26 + p[1] * 30));
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, -0.04], [0.56 * S, 0.56 * S, 1.05 * S], fur, { seg: 18 });
  for (let i = 0; i < 6; i++) k.ell(body, [((i % 3) - 1) * 0.14 * S, (0.05 + (i > 2 ? 0.14 : 0)) * S, 0.38 * S], [0.32 * S, 0.34 * S, 0.3 * S], maneC);   // Mähne an der Brust
  if (evo) for (let i = 0; i < 6; i++) k.crystal(body, [(h1(i + 1) - 0.5) * 0.3 * S, 0.3 * S, (0.25 - i * 0.12) * S], 0.1 * S, C.vgrad(c.glass, c.dark), { scl: [0.5, 2.2, 0.7], rot: [-0.5, 0, (h1(i) - 0.5) * 0.8], mat: k.mats.glow }); // Glassplitter
  const neck = k.node(body, [0, 0.2 * S, 0.42 * S], [0.5, 0, 0]);
  k.ell(neck, [0, 0.18 * S, 0], [0.3 * S, 0.5 * S, 0.34 * S], fur);
  const head = k.node(neck, [0, 0.4 * S, 0.04], [-0.5, 0, 0]);
  k.ell(head, [0, 0, 0.04], [0.34 * S, 0.34 * S, 0.44 * S], fur, { seg: 16 });
  k.ell(head, [0, -0.08 * S, 0.24 * S], [0.22 * S, 0.2 * S, 0.24 * S], C.solid(mix(c.body, c.mane, 0.3)));
  k.ell(head, [0, -0.28 * S, 0.12 * S], [0.12 * S, 0.22 * S, 0.1 * S], C.solid(c.mane));                                 // Kinnbart
  for (const s of [-1, 1]) k.eye(head, [0.13 * s * S, 0.06 * S, 0.14 * S], 0.08 * S, look.iris || '#c8a8ff', s, { tall: 0.8, out: 0.6, lid: fur });
  const ears = [];
  const hornC = (p) => mix(mix(c.horn, c.dark, 0.3), mix(c.horn, c.mane, 0.25), 0.5 + 0.5 * Math.sin(p[1] * 42));
  for (const s of [-1, 1]) {
    const hb = k.node(head, [0.16 * s * S, 0.16 * S, -0.06 * S]);
    const turns = evo ? 1.2 : 0.9, n = evo ? 15 : 11;
    for (let i = 0; i < n; i++) {
      const tt = i / (n - 1), a = tt * turns * Math.PI * 2, r = (0.28 - tt * 0.13) * S;
      k.ell(hb, [s * (0.1 * S + Math.sin(a) * r * 0.3 + tt * 0.16 * S), Math.cos(a) * r - r * 0.4, -Math.sin(a) * r], [(0.17 - tt * 0.1) * S, (0.17 - tt * 0.1) * S, (0.17 - tt * 0.1) * S], hornC, { seg: 10 });
    }
    ears.push(hb);
    const ep = k.node(head, [0.2 * s * S, 0.04, -0.06], [0, 0, -1.2 * s]);
    k.ell(ep, [0, 0.08 * S, 0], [0.08 * S, 0.18 * S, 0.05 * S], fur);
    ears.push(ep);
  }
  const legs = [];
  const L = evo ? [0.36, 0.38] : [0.3, 0.32];
  for (const [x, z, front] of [[-0.17, 0.36, true], [0.17, 0.36, true], [-0.18, -0.36, false], [0.18, -0.36, false]]) {
    legs.push(k.leg(body, [x * S, -0.22 * S, z * S], { upper: L[0] * S, lower: L[1] * S, w: 0.1 * S, top: fur, mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.1 : -0.35, thigh: !front, paw: 0.02, hoof: true }));
  }
  const t = k.tail(body, [0, 0.14 * S, -0.5 * S], [{ len: 0.1, d: 0.14 * S, color: C.solid(c.mane) }], { pitch: 1.1 });
  return { body, bodyY: by, head, neck, legs, tails: [t], ears, tips: [], gait: 'quad', height: evo ? 2.3 : 1.8 };
}

// Grabglöckchen: schwebende Bronzeglocke mit leuchtenden Augen, Klöppel, Schleife und Geisterschweifen
function buildBell(k, look, stage) {
  const evo = stage > 0;
  const c = { bronze: hex(look.body), light: hex(look.belly), dark: hex(look.dark), ghost: hex(look.accent), ribbon: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.9);
  const S = evo ? 1.18 : 0.9, by = 1.4 * S;
  const metal = (p, n) => mix(mix(c.dark, c.bronze, sstep(-0.6, 0.3, n[1] * 0.4 + n[2] * 0.6)), c.light, sstep(0.75, 0.95, n[0] * 0.5 + n[1] * 0.6) * 0.8);
  const body = k.node(k.root, [0, by, 0]);
  k.cyl(body, [0, 0.0, 0], 0.7 * S, 0.5 * S, 0.9 * S, metal, { tess: 24, mat: k.mats.shiny });                          // Glockenmantel
  k.ell(body, [0, 0.36 * S, 0], [0.5 * S, 0.3 * S, 0.5 * S], metal, { seg: 18, mat: k.mats.shiny });                   // Haube
  k.torus(body, [0, -0.33 * S, 0], 0.92 * S, 0.08 * S, metal, { mat: k.mats.shiny });                                  // Rand
  for (let i = 0; i < (evo ? 3 : 2); i++) k.torus(body, [0, (0.02 + i * 0.12) * S, 0], (0.68 - i * 0.07) * S, 0.03 * S, C.solid(c.dark), { mat: k.mats.shiny }); // Zierringe
  k.torus(body, [0, 0.55 * S, 0], 0.16 * S, 0.05 * S, metal, { rot: [Math.PI / 2, 0, 0], mat: k.mats.shiny });            // Aufhängung
  const head = k.node(body, [0, 0.0, 0.36 * S]);
  for (const s of [-1, 1]) k.ell(head, [0.16 * s * S, 0.02, 0.06 * S], [0.16 * S, 0.12 * S, 0.06 * S], C.solid(c.ghost), { mat: k.mats.glow, rot: [0, 0.3 * s, -0.25 * s] }); // leuchtende Augen
  k.ell(body, [0, -0.4 * S, 0], [0.18 * S, 0.18 * S, 0.18 * S], C.solid(c.ghost), { mat: k.mats.glow });                // Klöppel
  // Schleife
  const ears = [];
  for (const s of [-1, 1]) { const rb = k.node(body, [0.1 * s * S, 0.58 * S, 0], [0, 0, -0.9 * s]); k.ell(rb, [0, 0.12 * S, 0], [0.12 * S, 0.24 * S, 0.06 * S], C.solid(c.ribbon)); ears.push(rb); }
  // Geisterschweife (leuchtend, hängen nach unten und wehen)
  const tails = [];
  const tn = evo ? 4 : 3;
  for (let i = 0; i < tn; i++) {
    const yaw = Math.PI + (i - (tn - 1) / 2) * 0.8;
    const segs = [];
    for (let j = 0; j < 4; j++) segs.push({ len: 0.24 * S, d: (0.2 - j * 0.04) * S, color: C.vgrad(mix(c.ghost, hex('#ffffff'), 0.4), c.ghost), mat: k.mats.glow, bend: 0.2 });
    tails.push(k.tail(body, [Math.sin(yaw) * 0.25 * S, -0.3 * S, Math.cos(yaw) * 0.25 * S], segs, { yaw, pitch: -0.9 }));
  }
  // kleine Geisterhände
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.5 * s * S, -0.05 * S, 0.05], [0, 0, 0.6 * s]);
    const elbow = k.node(sh, [0, -0.15 * S, 0]);
    k.ell(elbow, [0, -0.1 * S, 0], [0.12 * S, 0.24 * S, 0.1 * S], C.solid(c.ghost), { mat: k.mats.glow });
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  return { body, bodyY: by, head, legs: [], arms, tails, ears, tips: [k.emitter(body, [0, -0.4 * S, 0])], gait: 'hover', height: evo ? 2.6 : 2.1 };
}

// Blitzhörnchen: kleines gelbes Hörnchen mit großen Ohren und riesigem Blitzschweif mit dunklen Zacken
function buildSquirrel(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), bolt: hex(look.accent) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.85);
  const S = evo ? 1.15 : 0.9, by = 0.55 * S;
  const fur = C.belly(c.body, c.belly, [0, -0.5, 0.85], 0.5);
  const stripes = (p) => mix(c.body, c.dark, sstep(0.55, 0.7, Math.abs(Math.sin(p[2] * 14 + p[0] * 6))) * 0.8);
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, -0.02], [0.48 * S, 0.46 * S, 0.8 * S], fur, { seg: 18 });
  k.ell(body, [0, 0.06 * S, 0.26 * S], [0.44 * S, 0.46 * S, 0.42 * S], fur);
  const neck = k.node(body, [0, 0.2 * S, 0.34 * S], [0.25, 0, 0]);
  const head = k.node(neck, [0, 0.16 * S, 0.06 * S], [-0.25, 0, 0]);
  k.ell(head, [0, 0, 0], [0.5 * S, 0.44 * S, 0.46 * S], fur, { seg: 16 });
  k.ell(head, [0, -0.08 * S, 0.18 * S], [0.26 * S, 0.18 * S, 0.22 * S], C.solid(c.belly));
  k.ell(head, [0, -0.02 * S, 0.29 * S], [0.07 * S, 0.05 * S, 0.04 * S], C.solid(hex('#2a1a10')), { mat: k.mats.shiny });
  for (const s of [-1, 1]) k.eye(head, [0.14 * s * S, 0.06 * S, 0.16 * S], 0.12 * S, look.iris || '#3a7ad8', s, { tall: 1.1, out: 0.45 });
  const ears = [];
  for (const s of [-1, 1]) {
    const ep = k.node(head, [0.17 * s * S, 0.2 * S, -0.04 * S], [0, 0, -0.3 * s]);
    k.ell(ep, [0, 0.16 * S, 0], [0.16 * S, 0.36 * S, 0.06 * S], C.tip(c.body, c.dark, 1, 0.1, 0.45));
    k.box(ep, [0.02 * s, 0.38 * S, 0], 0.03 * S, 0.16 * S, 0.03 * S, C.solid(c.bolt), { mat: k.mats.glow, rot: [0, 0, 0.5 * s] }); // Blitz-Spitze
    ears.push(ep);
  }
  const legs = [];
  for (const [x, z, front] of [[-0.17, 0.26, true], [0.17, 0.26, true], [-0.19, -0.26, false], [0.19, -0.26, false]]) {
    legs.push(k.leg(body, [x * S, -0.18 * S, z * S], { upper: 0.17 * S, lower: 0.17 * S, w: 0.09 * S, top: fur, mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.2 : -0.45, thigh: !front }));
  }
  // riesiger Buschschweif, rollt sich über den Rücken
  const segs = [];
  const tn = evo ? 6 : 5;
  for (let i = 0; i < tn; i++) segs.push({ len: 0.26 * S, d: (0.36 + Math.sin(i / (tn - 1) * Math.PI) * 0.22) * S, color: stripes, bend: 0.38,
    extra: i % 2 ? (seg) => k.box(seg, [0, 0.12 * S, -0.12 * S], 0.06 * S, 0.3 * S, 0.06 * S, C.solid(c.bolt), { mat: k.mats.glow, rot: [0, 0, 0.6] }) : null });
  const t = k.tail(body, [0, 0.12 * S, -0.48 * S], segs, { pitch: -0.5 });
  return { body, bodyY: by, head, neck, legs, tails: [t], ears, tips: [t.metadata.tip], gait: 'quad', height: evo ? 1.7 : 1.35 };
}

// ===================== Welle 3 (09.12.2026): eigene Formen nach deinen Konzeptbildern =====================
// Vulkorn: schweres Lava-Nashorn mit Basaltpanzer, glühenden Rissen und flammendem Nasenhorn
function buildRhino(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), lava: hex(look.accent), hot: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.85);
  const S = evo ? 1.15 : 0.95, by = 0.7 * S;
  const crack = (p, n) => { const v = Math.abs(Math.sin(p[0] * 19 + p[2] * 7) * Math.sin(p[1] * 17 - p[2] * 11)); return mix(mix(c.body, c.dark, 0.25 + 0.3 * h1(Math.floor(p[0] * 9 + 9) * 7 + Math.floor(p[2] * 9 + 9))), c.lava, sstep(0.72, 0.9, v) * 0.9); };
  const skin = (p, n) => mix(crack(p, n), c.belly, sstep(0.3, 0.9, -n[1]) * 0.5);
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, -0.04], [0.95 * S, 0.82 * S, 1.35 * S], skin, { seg: 18 });
  k.ell(body, [0, 0.12 * S, 0.34 * S], [0.92 * S, 0.84 * S, 0.7 * S], skin, { seg: 16 });                        // Schulterbuckel
  for (let i = 0; i < (evo ? 7 : 5); i++) for (const s of [-1, 1]) k.ell(body, [s * 0.28 * S, (0.32 - Math.abs(i - 2) * 0.02) * S, (0.4 - i * 0.2) * S], [0.34 * S, 0.12 * S, 0.3 * S], crack, { rot: [-0.2, 0, s * 0.5] }); // Panzerplatten
  if (evo) for (let i = 0; i < 4; i++) k.cone(body, [0, 0.42 * S, (0.3 - i * 0.22) * S], 0.22 * S, 0.12 * S, C.vgrad(c.hot, c.lava), { mat: k.mats.glow, rot: [-0.3, 0, 0] }); // Glutkamm
  const neck = k.node(body, [0, 0.06 * S, 0.68 * S], [0.15, 0, 0]);
  const head = k.node(neck, [0, 0, 0.16 * S], [-0.15, 0, 0]);
  k.ell(head, [0, 0, 0.06 * S], [0.52 * S, 0.46 * S, 0.62 * S], skin, { seg: 16 });
  k.ell(head, [0, -0.08 * S, 0.34 * S], [0.36 * S, 0.3 * S, 0.3 * S], C.solid(mix(c.body, c.belly, 0.3)));       // Maul
  const horn = k.node(head, [0, 0.06 * S, 0.42 * S], [-0.55, 0, 0]);
  k.cone(horn, [0, 0.2 * S, 0], 0.48 * S * (evo ? 1.25 : 1), 0.26 * S, C.vgrad(c.hot, c.lava, -0.5, 0.2), { mat: k.mats.glow, tess: 10 }); // Flammenhorn
  k.cone(head, [0, 0.2 * S, 0.22 * S], 0.18 * S, 0.12 * S, C.solid(c.dark), { rot: [-0.4, 0, 0] });
  for (const s of [-1, 1]) k.eye(head, [0.2 * s * S, 0.08 * S, 0.24 * S], 0.07 * S, look.iris || '#ffb02a', s, { tall: 0.8, out: 0.7, lid: skin });
  const ears = [];
  for (const s of [-1, 1]) { const ep = k.node(head, [0.2 * s * S, 0.2 * S, -0.06 * S], [0, 0, -0.5 * s]); k.ell(ep, [0, 0.08 * S, 0], [0.1 * S, 0.18 * S, 0.06 * S], skin); ears.push(ep); }
  const legs = [];
  for (const [x, z, front] of [[-0.34, 0.44, true], [0.34, 0.44, true], [-0.36, -0.46, false], [0.36, -0.46, false]]) {
    legs.push(k.leg(body, [x * S, -0.3 * S, z * S], { upper: 0.26 * S, lower: 0.24 * S, w: 0.28 * S, top: skin, mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.05 : -0.2, thigh: !front, claws: c.lava }));
  }
  const t = k.tail(body, [0, 0.14 * S, -0.74 * S], [{ len: 0.14 * S, d: 0.16 * S, color: skin }, { len: 0.12 * S, d: 0.12 * S, color: C.solid(c.lava), mat: k.mats.glow }], { pitch: 0.7 });
  return { body, bodyY: by, head, neck, legs, tails: [t], ears, tips: [k.emitter(horn, [0, 0.45 * S, 0])], gait: 'quad', height: evo ? 2.2 : 1.8 };
}

// Tauchling: rundlicher Kampfpinguin, dunkelblauer Rücken, weißer Bauch, Kristallflossen, Federkrone, Luftblasen
function buildPenguin(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), ice: hex(look.accent), beak: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.55);
  const S = evo ? 1.12 : 0.92, by = 0.82 * S;
  const coat = C.belly(c.body, c.belly, [0, -0.15, 1], 0.42);
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, 0], [0.78 * S, 0.98 * S, 0.74 * S], coat, { seg: 20 });
  k.ell(body, [0, -0.3 * S, 0.06 * S], [0.72 * S, 0.5 * S, 0.66 * S], coat, { seg: 16 });                           // Bauch unten
  const neck = k.node(body, [0, 0.42 * S, 0.04 * S]);
  const head = k.node(neck, [0, 0.12 * S, 0.02 * S]);
  k.ell(head, [0, 0.04 * S, 0], [0.56 * S, 0.5 * S, 0.52 * S], C.belly(c.body, c.belly, [0, -0.6, 1], 0.3), { seg: 18 });
  k.ell(head, [0, -0.04 * S, 0.26 * S], [0.16 * S, 0.1 * S, 0.24 * S], C.vgrad(mix(c.beak, hex('#ffffff'), 0.3), c.beak), { mat: k.mats.shiny }); // Schnabel
  for (const s of [-1, 1]) k.eye(head, [0.13 * s * S, 0.1 * S, 0.2 * S], 0.1 * S, look.iris || '#3ab0ff', s, { tall: 0.9, out: 0.4, lid: C.solid(c.dark) });
  const ears = [];
  for (let i = 0; i < (evo ? 5 : 3); i++) { const cp = k.node(head, [(i - (evo ? 2 : 1)) * 0.07 * S, 0.28 * S, -0.04 * S], [-0.5, 0, (i - (evo ? 2 : 1)) * 0.3]); k.ell(cp, [0, 0.1 * S, 0], [0.07 * S, 0.24 * S, 0.05 * S], C.vgrad(c.ice, c.body), { mat: k.mats.glow }); ears.push(cp); }
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.38 * s * S, 0.16 * S, 0], [0, 0, 0.25 * s]);
    const elbow = k.node(sh, [0, -0.12 * S, 0]);
    k.ell(elbow, [0.04 * s * S, -0.18 * S, 0], [0.12 * S, 0.5 * S, 0.3 * S], C.vgrad(mix(c.ice, hex('#ffffff'), 0.4), c.ice), { mat: k.mats.glow }); // Kristallflosse
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  const legs = [];
  for (const s of [-1, 1]) legs.push(k.leg(body, [0.18 * s * S, -0.6 * S, 0.04 * S], { upper: 0.1 * S, lower: 0.1 * S, w: 0.12 * S, top: coat, mid: c.beak, foot: c.beak, front: s < 0, side: s, kneeRot: 0, paw: 0.1 * S }));
  const t = k.tail(body, [0, -0.5 * S, -0.34 * S], [{ len: 0.12 * S, d: 0.16 * S, color: C.solid(c.dark) }], { pitch: 1.2 });
  const bubble = k.emitter(head, [0.25 * S, 0.4 * S, 0]);
  for (let i = 0; i < 3; i++) k.ell(head, [(0.24 + i * 0.07) * S, (0.36 + i * 0.12) * S, -0.02], [(0.08 + i * 0.03) * S, (0.08 + i * 0.03) * S, (0.08 + i * 0.03) * S], C.solid(mix(c.ice, hex('#ffffff'), 0.5)), { mat: k.mats.glow }); // Luftblasen
  return { body, bodyY: by, head, neck, legs, arms, tails: [t], ears, tips: [bubble], gait: 'biped', height: evo ? 2.2 : 1.8 };
}

// Mooshase: grüner Hase aus Moos, riesige Farnblatt-Ohren, helle flauschige Brust, Spiralmuster
function buildHare(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), leaf: hex(look.accent), inner: hex(look.extra) };
  const S = evo ? 1.15 : 0.92, by = 0.55 * S;
  const moss = (p, n) => mix(mix(c.body, c.dark, 0.3 * h1(Math.floor(p[0] * 15 + 15) * 3 + Math.floor(p[1] * 15 + 15) * 7 + Math.floor(p[2] * 15 + 15))), c.leaf, sstep(0.82, 0.95, Math.abs(Math.sin(Math.hypot(p[0], p[1]) * 26))) * 0.6);
  const fur = (p, n) => mix(moss(p, n), c.belly, sstep(0.35, 0.75, n[2] * 0.8 - n[1] * 0.5));
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, -0.06], [0.5 * S, 0.48 * S, 0.78 * S], fur, { seg: 18 });
  k.ell(body, [0, 0.04 * S, 0.24 * S], [0.46 * S, 0.5 * S, 0.42 * S], fur);
  for (let i = 0; i < 4; i++) k.cone(body, [(i - 1.5) * 0.07 * S, -0.06 * S, 0.42 * S], 0.14 * S, 0.1 * S, C.solid(c.belly), { rot: [2.4, 0, (i - 1.5) * 0.25] }); // Brustflaum
  const neck = k.node(body, [0, 0.2 * S, 0.32 * S], [0.3, 0, 0]);
  const head = k.node(neck, [0, 0.16 * S, 0.06 * S], [-0.3, 0, 0]);
  k.ell(head, [0, 0, 0], [0.48 * S, 0.44 * S, 0.48 * S], fur, { seg: 16 });
  k.ell(head, [0, -0.08 * S, 0.2 * S], [0.24 * S, 0.18 * S, 0.2 * S], C.solid(c.belly));
  k.ell(head, [0, -0.02 * S, 0.3 * S], [0.06 * S, 0.045 * S, 0.04 * S], C.solid(hex('#e88a9a')), { mat: k.mats.shiny });
  for (const s of [-1, 1]) k.eye(head, [0.14 * s * S, 0.06 * S, 0.16 * S], 0.11 * S, look.iris || '#5aa83a', s, { tall: 1.1, out: 0.45 });
  const ears = [];
  const leafC = (p) => mix(mix(c.leaf, c.dark, 0.25), c.leaf, sstep(0.4, 0.9, Math.abs(Math.sin(p[1] * 40))) );
  for (const s of [-1, 1]) {
    const ep = k.node(head, [0.12 * s * S, 0.22 * S, -0.04 * S], [-0.25, 0, -0.25 * s]);
    const eh = (evo ? 0.8 : 0.62) * S;
    k.ell(ep, [0, eh / 2, 0], [0.2 * S, eh, 0.07 * S], leafC, { seg: 12 });
    k.ell(ep, [0, eh * 0.42, 0.03], [0.11 * S, eh * 0.7, 0.03 * S], C.solid(c.inner));
    for (let i = 0; i < 4; i++) for (const q of [-1, 1]) k.ell(ep, [q * 0.1 * S, eh * (0.3 + i * 0.16), 0], [0.12 * S, 0.06 * S, 0.03 * S], C.solid(c.leaf), { rot: [0, 0, q * 0.7] }); // Farnfiedern
    ears.push(ep);
  }
  const legs = [];
  for (const [x, z, front] of [[-0.15, 0.26, true], [0.15, 0.26, true], [-0.18, -0.3, false], [0.18, -0.3, false]]) {
    legs.push(k.leg(body, [x * S, -0.2 * S, z * S], { upper: (front ? 0.16 : 0.2) * S, lower: (front ? 0.16 : 0.22) * S, w: 0.09 * S, top: fur, mid: c.body, foot: c.belly, front, side: Math.sign(x), kneeRot: front ? 0.2 : -0.6, thigh: !front, paw: 0.08 }));
  }
  const t = k.tail(body, [0, 0.06 * S, -0.52 * S], [{ len: 0.08, d: 0.24 * S, color: C.solid(c.belly) }], { pitch: 0.9 });
  return { body, bodyY: by, head, neck, legs, tails: [t], ears, tips: [], gait: 'quad', height: evo ? 1.8 : 1.4 };
}

// Wirbelwicht: kleiner Windgeist mit Kristallkrönchen, wehenden Haarsträhnen und einem Wirbel statt Beinen
function buildWisp(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), light: hex(look.belly), dark: hex(look.dark), gold: hex(look.accent) };
  k.mats.body.alpha = 0.92;
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.glow || look.body).scale(0.7);
  const S = evo ? 1.15 : 0.88, by = 1.25 * S;
  const swirl = (p, n) => mix(c.body, c.light, 0.5 + 0.5 * Math.sin(Math.atan2(p[2], p[0]) * 3 + p[1] * 14));
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, 0], [0.48 * S, 0.5 * S, 0.42 * S], swirl, { seg: 16 });                                     // Oberkörper
  const neck = k.node(body, [0, 0.3 * S, 0.02]);
  const head = k.node(neck, [0, 0.2 * S, 0]);
  k.ell(head, [0, 0, 0], [0.5 * S, 0.48 * S, 0.46 * S], C.vgrad(c.light, mix(c.light, c.body, 0.3)), { seg: 18 });
  for (const s of [-1, 1]) k.eye(head, [0.12 * s * S, 0.0, 0.19 * S], 0.1 * S, look.iris || '#4a8aff', s, { tall: 1.15, out: 0.35 });
  k.ell(head, [0, -0.13 * S, 0.2 * S], [0.08 * S, 0.04 * S, 0.03 * S], C.solid(hex('#e07a8a')));
  // Krönchen
  k.torus(head, [0, 0.2 * S, 0], 0.36 * S, 0.035 * S, C.solid(c.gold), { mat: k.mats.shiny, rot: [0.25, 0, 0] });
  k.crystal(head, [0, 0.26 * S, 0.14 * S], 0.06 * S, C.solid(hex('#6ab8ff')), { scl: [0.8, 1.4, 0.6] });
  // wehende Haarsträhnen
  const ears = [];
  for (let i = 0; i < (evo ? 8 : 5); i++) {
    const a = (i / ((evo ? 8 : 5) - 1) - 0.5) * 2.4;
    const st = k.node(head, [Math.sin(a) * 0.2 * S, 0.14 * S, -0.12 * S], [-1.3, a * 0.5, 0]);
    k.ell(st, [0, 0.24 * S, 0], [0.12 * S, 0.55 * S, 0.06 * S], C.vgrad(c.light, c.body), { rot: [0, 0, Math.sin(i * 2) * 0.3] });
    ears.push(st);
  }
  // Arme
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.24 * s * S, 0.1 * S, 0.02], [0, 0, 0.9 * s]);
    k.ell(sh, [0, -0.13 * S, 0], [0.1 * S, 0.3 * S, 0.1 * S], swirl);
    const elbow = k.node(sh, [0, -0.26 * S, 0], [-0.5, 0, 0]);
    k.ell(elbow, [0, -0.1 * S, 0], [0.08 * S, 0.24 * S, 0.08 * S], C.solid(c.light));
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  // Wirbel-Unterleib: Kette aus kleiner werdenden Ringen
  const tails = [];
  const segs = [];
  for (let j = 0; j < (evo ? 6 : 5); j++) segs.push({ len: 0.2 * S, d: (0.42 - j * 0.07) * S, color: swirl, bend: 0.22, mat: j > 2 ? k.mats.glow : undefined });
  tails.push(k.tail(body, [0, -0.25 * S, 0], segs, { pitch: -1.35 }));
  return { body, bodyY: by, head, neck, legs: [], arms, tails, ears, tips: [tails[0].metadata.tip], gait: 'hover', height: evo ? 2.3 : 1.8 };
}

// Schieferkäfer: schwerer Käfer mit überlappenden Schieferplatten, sechs Krallenbeinen und glühenden Augen
function buildBeetle(k, look, stage) {
  const evo = stage > 0;
  const c = { slate: hex(look.body), under: hex(look.belly), dark: hex(look.dark), eye: hex(look.accent), light: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.9);
  const S = evo ? 1.15 : 0.92, by = 0.68 * S;
  const stone = (p, n) => mix(mix(c.dark, c.slate, 0.55 + 0.35 * h1(Math.floor(p[0] * 8 + 8) * 11 + Math.floor(p[1] * 8 + 8) * 5 + Math.floor(p[2] * 8 + 8))), c.light, sstep(0.6, 0.95, n[1] * 0.7 + n[2] * 0.4) * 0.5);
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, -0.02], [0.92 * S, 0.5 * S, 1.2 * S], C.solid(c.under), { seg: 16 });
  const np = evo ? 9 : 7;
  for (let i = 0; i < np; i++) { // Schieferplatten, überlappend wie Schindeln, nach hinten gerichtet
    const z = (0.42 - i * (1.0 / np)) * S;
    for (const s of [-1, 1]) k.box(body, [s * 0.22 * S, (0.26 + Math.sin(i / np * Math.PI) * 0.06) * S, z], 0.5 * S, 0.07 * S, 0.34 * S, stone, { rot: [-0.25, s * 0.15, s * 0.55] });
    if (i % 2 === 0) k.box(body, [0, (0.34 + Math.sin(i / np * Math.PI) * 0.06) * S, z - 0.06 * S], 0.34 * S, 0.07 * S, 0.3 * S, stone, { rot: [-0.3, 0, 0] });
  }
  if (evo) for (let i = 0; i < 5; i++) k.cone(body, [((i % 2) - 0.5) * 0.4 * S, 0.46 * S, (0.3 - i * 0.18) * S], 0.36 * S, 0.12 * S, stone, { rot: [-1.1, 0, ((i % 2) - 0.5) * 0.6] }); // Plattenstacheln
  const neck = k.node(body, [0, 0.0, 0.6 * S]);
  const head = k.node(neck, [0, 0.02, 0.1 * S]);
  k.ell(head, [0, 0, 0.04 * S], [0.5 * S, 0.34 * S, 0.36 * S], stone, { seg: 14 });
  for (const s of [-1, 1]) k.ell(head, [0.14 * s * S, 0.05 * S, 0.2 * S], [0.1 * S, 0.07 * S, 0.06 * S], C.solid(c.eye), { mat: k.mats.glow }); // glühende Augen
  for (const s of [-1, 1]) k.cone(head, [0.1 * s * S, -0.08 * S, 0.28 * S], 0.22 * S, 0.07 * S, C.solid(c.dark), { rot: [1.6, 0, s * 0.4], mat: k.mats.shiny }); // Mundzangen
  const ears = [];
  const legs = [];
  const spots = [[-0.4, 0.34, true], [0.4, 0.34, true], [-0.44, -0.3, false], [0.44, -0.3, false], [-0.44, 0.02, true], [0.44, 0.02, false]];
  for (const [x, z, front] of spots) {
    const hip = k.leg(body, [x * S, -0.1 * S, z * S], { upper: 0.3 * S, lower: 0.36 * S, w: 0.1 * S, top: stone, mid: c.slate, foot: c.dark, front, side: Math.sign(x), kneeRot: 0.55, claws: c.light });
    hip.rotation.z = -0.55 * Math.sign(x); hip.metadata.splay = -0.55 * Math.sign(x);
    legs.push(hip);
  }
  return { body, bodyY: by, head, neck, legs, tails: [], ears, tips: [], gait: 'quad', height: evo ? 1.7 : 1.3 };
}

// Schattenmaske: schlanker Schattenfuchs mit weißer Maske, violetten Rauchschweifen und leuchtenden Augen
function buildMaskFox(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), light: hex(look.belly), dark: hex(look.dark), glowC: hex(look.accent), mask: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.8);
  const S = evo ? 1.12 : 0.92, by = 0.62 * S;
  const fur = (p, n) => mix(c.dark, c.body, sstep(-0.4, 0.6, n[1] + 0.3 * Math.sin(p[2] * 20 + p[0] * 9)));
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, -0.02], [0.44 * S, 0.44 * S, 0.95 * S], fur, { seg: 18 });
  k.ell(body, [0, 0.03 * S, 0.3 * S], [0.46 * S, 0.48 * S, 0.46 * S], fur);
  for (let i = 0; i < 6; i++) k.cone(body, [(h1(i) - 0.5) * 0.3 * S, 0.2 * S, (0.35 - i * 0.14) * S], 0.3 * S, 0.12 * S, C.vgrad(c.glowC, c.body), { rot: [-1.0, 0, (h1(i + 3) - 0.5) * 0.8], mat: i % 2 ? k.mats.glow : undefined }); // Rauchzacken
  const neck = k.node(body, [0, 0.2 * S, 0.42 * S], [0.35, 0, 0]);
  k.ell(neck, [0, 0.08 * S, 0], [0.26 * S, 0.34 * S, 0.26 * S], fur);
  const head = k.node(neck, [0, 0.22 * S, 0.04 * S], [-0.35, 0, 0]);
  k.ell(head, [0, 0, 0], [0.42 * S, 0.38 * S, 0.44 * S], fur, { seg: 16 });
  const maskC = (p, n) => mix(c.mask, c.glowC, sstep(0.86, 0.96, Math.abs(Math.sin(p[0] * 14 + p[1] * 7))) * 0.7);
  k.ell(head, [0, 0.03 * S, 0.17 * S], [0.36 * S, 0.3 * S, 0.16 * S], maskC, { seg: 16, mat: k.mats.shiny });      // Maske (flacher Gesichtsschild)
  k.ell(head, [0, -0.07 * S, 0.27 * S], [0.14 * S, 0.11 * S, 0.18 * S], maskC, { mat: k.mats.shiny });             // Maskenschnauze
  for (const s of [-1, 1]) k.ell(head, [0.1 * s * S, 0.05 * S, 0.27 * S], [0.09 * S, 0.05 * S, 0.04 * S], C.solid(c.glowC), { mat: k.mats.glow, rot: [0, 0, -0.35 * s] }); // leuchtende Augenschlitze
  const ears = [];
  for (const s of [-1, 1]) { const ep = k.node(head, [0.13 * s * S, 0.18 * S, -0.04 * S], [-0.1, 0, -0.3 * s]); k.cone(ep, [0, 0.16 * S, 0], 0.34 * S, 0.2 * S, C.tip(c.body, c.glowC, 1, 0.1, 0.45), { scl: [1, 1, 0.45], tess: 10 }); ears.push(ep); }
  const legs = [];
  for (const [x, z, front] of [[-0.14, 0.32, true], [0.14, 0.32, true], [-0.15, -0.32, false], [0.15, -0.32, false]]) {
    legs.push(k.leg(body, [x * S, -0.16 * S, z * S], { upper: 0.24 * S, lower: 0.26 * S, w: 0.09 * S, top: fur, mid: c.body, foot: c.dark, front, side: Math.sign(x), kneeRot: front ? 0.15 : -0.3, thigh: !front, claws: c.glowC }));
  }
  const tails = [];
  for (let i = 0; i < (evo ? 3 : 2); i++) {
    const yaw = (i - ((evo ? 3 : 2) - 1) / 2) * 0.5;
    tails.push(k.tail(body, [0, 0.1 * S, -0.5 * S], [{ len: 0.24 * S, d: 0.2 * S, color: fur }, { len: 0.26 * S, d: 0.26 * S, color: C.solid(c.body) }, { len: 0.24 * S, d: 0.22 * S, color: C.vgrad(c.glowC, c.body), mat: k.mats.glow }, { len: 0.2 * S, d: 0.14 * S, color: C.solid(c.glowC), mat: k.mats.glow, bend: 0.3 }], { yaw, pitch: 0.4 + Math.abs(yaw) * 0.3 }));
  }
  return { body, bodyY: by, head, neck, legs, tails, ears, tips: tails.map((t) => t.metadata.tip), gait: 'quad', height: evo ? 1.8 : 1.45 };
}

// Akkuhamster: kugelrunder Hamster mit leuchtenden Batterie-Backen, Blitz auf dem Bauch und Stecker-Schwanz
function buildHamster(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), cheek: hex(look.accent), bolt: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.accent).scale(0.75);
  const S = evo ? 1.15 : 0.95, by = 0.62 * S;
  const fur = (p, n) => mix(mix(c.body, mix(c.body, c.dark, 0.25), sstep(0.6, 0.9, Math.abs(Math.sin(p[1] * 40 + p[0] * 13)))), c.belly, sstep(0.3, 0.7, n[2] * 0.9 - n[1] * 0.3));
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, 0], [0.92 * S, 0.88 * S, 0.9 * S], fur, { seg: 22 });
  k.box(body, [0, -0.02 * S, 0.44 * S], 0.08 * S, 0.24 * S, 0.04 * S, C.solid(c.bolt), { mat: k.mats.glow, rot: [0, 0, 0.45] });   // Blitz auf dem Bauch
  k.box(body, [0.04 * S, -0.14 * S, 0.43 * S], 0.06 * S, 0.16 * S, 0.04 * S, C.solid(c.bolt), { mat: k.mats.glow, rot: [0, 0, -0.45] });
  const neck = k.node(body, [0, 0.36 * S, 0.12 * S]);
  const head = k.node(neck, [0, 0.12 * S, 0.06 * S]);
  k.ell(head, [0, 0, 0], [0.62 * S, 0.52 * S, 0.54 * S], fur, { seg: 18 });
  for (const s of [-1, 1]) k.ell(head, [0.3 * s * S, -0.12 * S, 0.02 * S], [(evo ? 0.3 : 0.26) * S, 0.24 * S, 0.26 * S], (p, n) => mix(c.cheek, hex('#ffffff'), sstep(0.5, 0.95, n[1] * 0.6 + n[2] * 0.4) * 0.5), { mat: k.mats.glow }); // Batteriebacken
  k.ell(head, [0, -0.06 * S, 0.24 * S], [0.14 * S, 0.1 * S, 0.1 * S], C.solid(c.belly));
  k.ell(head, [0, -0.01 * S, 0.29 * S], [0.06 * S, 0.04 * S, 0.04 * S], C.solid(hex('#e88a9a')), { mat: k.mats.shiny });
  k.ell(head, [0, -0.13 * S, 0.27 * S], [0.12 * S, 0.06 * S, 0.04 * S], C.solid(hex('#5a2030')));                   // offenes Maul
  for (const s of [-1, 1]) k.eye(head, [0.13 * s * S, 0.08 * S, 0.2 * S], 0.09 * S, look.iris || '#3a2a10', s, { tall: 1.0, out: 0.4, lid: fur });
  const ears = [];
  for (const s of [-1, 1]) { const ep = k.node(head, [0.2 * s * S, 0.22 * S, -0.04 * S], [0, 0, -0.35 * s]); k.ell(ep, [0, 0.06 * S, 0], [0.18 * S, 0.18 * S, 0.06 * S], C.belly(c.body, hex('#e8a0a0'), [0, 0, 1], 0.4)); ears.push(ep); }
  if (evo) for (let i = 0; i < 4; i++) k.box(head, [(i - 1.5) * 0.1 * S, 0.3 * S, -0.06 * S], 0.04 * S, 0.18 * S, 0.04 * S, C.solid(c.bolt), { mat: k.mats.glow, rot: [0, 0, (i - 1.5) * 0.4] }); // Funkenschopf
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.36 * s * S, 0.06 * S, 0.3 * S], [0.4, 0, 0.3 * s]);
    const elbow = k.node(sh, [0, -0.1 * S, 0]);
    k.ell(elbow, [0, -0.08 * S, 0], [0.16 * S, 0.22 * S, 0.16 * S], fur);
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  const legs = [];
  for (const [x, z, front] of [[-0.26, 0.24, true], [0.26, 0.24, true], [-0.28, -0.2, false], [0.28, -0.2, false]]) {
    legs.push(k.leg(body, [x * S, -0.42 * S, z * S], { upper: 0.08 * S, lower: 0.08 * S, w: 0.13 * S, top: fur, mid: c.body, foot: hex('#f0b0a0'), front, side: Math.sign(x), kneeRot: 0, paw: 0.08 }));
  }
  // Stecker-Schwanz: Kabel als Kette, am Ende ein Stecker mit Kontakten
  const segs = [];
  for (let i = 0; i < 5; i++) segs.push({ len: 0.16 * S, d: 0.08 * S, color: C.solid(hex('#3a2a20')), bend: -0.3,
    extra: i === 4 ? (seg) => { k.box(seg, [0, 0, -0.2 * S], 0.18 * S, 0.14 * S, 0.22 * S, C.solid(hex('#4a3a30')), { mat: k.mats.shiny }); for (const s of [-1, 1]) k.box(seg, [0.04 * s * S, 0, -0.36 * S], 0.03 * S, 0.03 * S, 0.12 * S, C.solid(c.bolt), { mat: k.mats.glow }); } : null });
  const t = k.tail(body, [0, -0.1 * S, -0.44 * S], segs, { pitch: -0.4 });
  return { body, bodyY: by, head, neck, legs, arms, tails: [t], ears, tips: [t.metadata.tip], gait: 'quad', height: evo ? 2.0 : 1.6 };
}

// Stachelwyvern: Flugdrache mit roten Rückendornen, grüner Schuppenbrust, Hautflügeln und Stachelschwanz
function buildWyvern(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), spike: hex(look.accent), membrane: hex(look.extra) };
  const S = evo ? 1.12 : 0.9, by = 1.35;
  const scale = (p, n) => mix(mix(c.body, c.dark, 0.3 * h1(Math.floor(p[0] * 12 + 12) * 5 + Math.floor(p[2] * 12 + 12) * 3)), c.belly, sstep(0.2, 0.75, -n[1] * 0.8 + n[2] * 0.4));
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, 0], [0.62 * S, 0.62 * S, 1.05 * S], scale, { seg: 18 });
  for (let i = 0; i < (evo ? 8 : 6); i++) k.cone(body, [0, 0.3 * S, (0.36 - i * 0.12) * S], 0.24 * S, 0.1 * S, C.vgrad(c.spike, c.dark), { rot: [-0.5, 0, 0], mat: k.mats.shiny }); // Rückendornen
  const neck = k.node(body, [0, 0.16 * S, 0.42 * S], [0.6, 0, 0]);
  k.ell(neck, [0, 0.16 * S, 0], [0.24 * S, 0.44 * S, 0.26 * S], scale);
  const head = k.node(neck, [0, 0.36 * S, 0.02], [-0.6, 0, 0]);
  k.ell(head, [0, 0, 0.04 * S], [0.34 * S, 0.3 * S, 0.42 * S], scale, { seg: 16 });
  k.ell(head, [0, -0.06 * S, 0.24 * S], [0.24 * S, 0.14 * S, 0.28 * S], scale);
  k.ell(head, [0, -0.1 * S, 0.26 * S], [0.2 * S, 0.05 * S, 0.24 * S], C.solid(hex('#c43a4a')));
  for (const s of [-1, 1]) k.eye(head, [0.12 * s * S, 0.06 * S, 0.14 * S], 0.08 * S, look.iris || '#ffcf3a', s, { tall: 0.8, out: 0.6, lid: scale });
  const ears = [];
  for (let i = 0; i < (evo ? 7 : 5); i++) { const a = (i - ((evo ? 7 : 5) - 1) / 2) * 0.4; const cp = k.node(head, [Math.sin(a) * 0.12 * S, 0.14 * S, -0.1 * S], [-1.0, 0, -a]); k.cone(cp, [0, 0.14 * S, 0], 0.3 * S, 0.07 * S, C.vgrad(c.spike, c.dark), { mat: k.mats.shiny }); ears.push(cp); } // Dornenkrone
  const wings = [];
  const span = evo ? 0.8 : 0.6;
  for (const s of [-1, 1]) {
    const wp = k.node(body, [0.22 * s * S, 0.2 * S, 0.12 * S]);
    k.cyl(wp, [0.3 * s * span, 0, 0], 0.62 * span, 0.06 * S, 0.1 * S, C.solid(c.body), { rot: [0, 0, Math.PI / 2] });                 // Flügelknochen
    k.ell(wp, [0.32 * s * span, -0.02, -0.18 * S], [0.62 * span, 0.04, 0.44 * S], C.vgrad(mix(c.membrane, c.spike, 0.35), mix(c.body, c.spike, 0.5)));  // Flughaut innen
    const outer = k.node(wp, [0.6 * s * span, 0, 0]);
    k.cyl(outer, [0.28 * s * span, 0, 0], 0.56 * span, 0.04 * S, 0.06 * S, C.solid(c.body), { rot: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 3; i++) k.ell(outer, [(0.2 + i * 0.12) * s * span, -0.02, -(0.22 + i * 0.06) * S], [0.32 * span, 0.03, (0.5 - i * 0.08) * S], C.vgrad(mix(c.membrane, c.spike, 0.35), mix(c.body, c.spike, 0.6)), { rot: [0, s * (0.2 + i * 0.25), 0] });
    k.cone(outer, [0.58 * s * span, 0, 0], 0.16 * S, 0.06 * S, C.solid(c.spike), { rot: [0, 0, -s * Math.PI / 2], mat: k.mats.shiny });
    wp.metadata = { outer, side: s };
    wings.push(wp);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = k.node(body, [0.18 * s * S, -0.3 * S, -0.1 * S]);
    k.ell(hip, [0, -0.08, 0], [0.16 * S, 0.26 * S, 0.18 * S], scale);
    k.cyl(hip, [0, -0.26 * S, 0.04], 0.2 * S, 0.06 * S, 0.05 * S, C.solid(c.dark));
    for (const a of [-0.5, 0, 0.5]) k.cone(hip, [Math.sin(a) * 0.05, -0.36 * S, 0.08], 0.12, 0.04, C.solid(c.spike), { rot: [Math.PI / 2, a, 0], mat: k.mats.shiny });
    hip.metadata = { side: s };
    legs.push(hip);
  }
  const segs = [];
  for (let i = 0; i < (evo ? 6 : 5); i++) segs.push({ len: 0.22 * S, d: (0.24 - i * 0.035) * S, color: scale, bend: 0.12, extra: (seg) => k.cone(seg, [0, 0.08 * S, -0.08 * S], 0.12 * S, 0.05 * S, C.solid(c.spike), { rot: [-0.6, 0, 0], mat: k.mats.shiny }) });
  segs[segs.length - 1].extra = (seg) => { for (const s of [-1, 0, 1]) k.cone(seg, [s * 0.06 * S, 0, -0.24 * S], 0.22 * S, 0.08 * S, C.solid(c.spike), { rot: [-Math.PI / 2, 0, s * 0.5], mat: k.mats.shiny }); }; // Schwanzstachel
  const t = k.tail(body, [0, 0, -0.5 * S], segs, { pitch: 0.15 });
  return { body, bodyY: by, head, neck, legs, wings, tails: [t], ears, tips: [], gait: 'fly', height: evo ? 2.6 : 2.2 };
}

// Eisrobbe: graublaue Robbe mit hellem Bauch, Schnurrhaaren, Eiskristall-Flossen und Schneeflocke an der Schwanzflosse
function buildSeal(k, look, stage) {
  const evo = stage > 0;
  const c = { body: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), ice: hex(look.accent), frost: hex(look.extra) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(look.glow || look.accent).scale(0.6);
  const S = evo ? 1.15 : 0.95, by = 0.5 * S;
  const coat = (p, n) => mix(mix(c.body, c.dark, sstep(0.75, 0.95, h1(Math.floor(p[0] * 14 + 14) * 13 + Math.floor(p[2] * 14 + 14) * 7)) * 0.5), c.belly, sstep(0.1, 0.6, -n[1] * 0.8 + n[2] * 0.3));
  const body = k.node(k.root, [0, by, 0]);
  k.ell(body, [0, 0, 0], [0.7 * S, 0.62 * S, 1.2 * S], coat, { seg: 20 });
  k.ell(body, [0, 0.12 * S, 0.36 * S], [0.62 * S, 0.66 * S, 0.6 * S], coat, { seg: 16 });                       // Brust aufgerichtet
  const neck = k.node(body, [0, 0.36 * S, 0.5 * S], [0.4, 0, 0]);
  k.ell(neck, [0, 0.08 * S, 0], [0.42 * S, 0.4 * S, 0.4 * S], coat);
  const head = k.node(neck, [0, 0.24 * S, 0.08 * S], [-0.5, 0, 0]);
  k.ell(head, [0, 0, 0.02 * S], [0.48 * S, 0.44 * S, 0.5 * S], coat, { seg: 18 });
  k.ell(head, [0, -0.06 * S, 0.22 * S], [0.28 * S, 0.2 * S, 0.22 * S], C.solid(c.belly));                         // Schnauze
  k.ell(head, [0, 0.0, 0.32 * S], [0.08 * S, 0.06 * S, 0.05 * S], C.solid(hex('#1a1a24')), { mat: k.mats.shiny });
  k.ell(head, [0, -0.13 * S, 0.27 * S], [0.12 * S, 0.06 * S, 0.05 * S], C.solid(hex('#c05060')));
  for (const s of [-1, 1]) { k.eye(head, [0.14 * s * S, 0.08 * S, 0.18 * S], 0.11 * S, look.iris || '#1a2a4a', s, { tall: 1.05, out: 0.4 }); for (let i = 0; i < 3; i++) k.cyl(head, [0.18 * s * S, (-0.04 - i * 0.03) * S, 0.26 * S], 0.3 * S, 0.012, 0.012, C.solid(hex('#f4f8ff')), { rot: [0, 0, Math.PI / 2 + s * (0.1 - i * 0.12)] }); } // Schnurrhaare
  const ears = [];
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.3 * s * S, -0.2 * S, 0.4 * S], [0.5, 0, 0.55 * s]);
    const elbow = k.node(sh, [0, -0.06 * S, 0]);
    k.ell(elbow, [0, -0.12 * S, 0.04], [0.14 * S, 0.34 * S, 0.26 * S], C.vgrad(c.ice, mix(c.ice, hex('#ffffff'), 0.4)), { mat: k.mats.glow }); // Eisflosse
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  // Hinterleib mit Schwanzflosse aus Eis
  const segs = [{ len: 0.32 * S, d: 0.5 * S, color: coat }, { len: 0.3 * S, d: 0.34 * S, color: coat, bend: -0.15 },
    { len: 0.2 * S, d: 0.18 * S, color: coat, bend: -0.25, extra: (seg) => { for (const s of [-1, 1]) k.ell(seg, [s * 0.24 * S, 0.12 * S, -0.22 * S], [0.42 * S, 0.08 * S, 0.34 * S], C.vgrad(mix(c.ice, hex('#ffffff'), 0.5), c.ice), { mat: k.mats.glow, rot: [0.6, s * 0.4, s * 0.3] }); if (evo) k.crystal(seg, [0, 0.2 * S, -0.2 * S], 0.1 * S, C.solid(c.frost), { scl: [1, 1.6, 0.4] }); } }];
  const t = k.tail(body, [0, -0.06 * S, -0.7 * S], segs, { pitch: -0.15 });
  if (evo) for (let i = 0; i < 5; i++) k.crystal(body, [(h1(i) - 0.5) * 0.4 * S, 0.34 * S, (0.2 - i * 0.18) * S], 0.08 * S, C.solid(c.frost), { scl: [0.6, 2, 0.8], rot: [-0.4, 0, (h1(i + 2) - 0.5) * 0.6] }); // Eiszacken
  return { body, bodyY: by, head, neck, legs: [], arms, tails: [t], ears, tips: [t.metadata.tip], gait: 'slither', height: evo ? 1.8 : 1.4 };
}

// Stoßgürtler: aufrecht stehendes Gürteltier mit Bänderpanzer und großen Fäusten – ein Boxer
function buildArmadillo(k, look, stage) {
  const evo = stage > 0;
  const c = { shell: hex(look.body), belly: hex(look.belly), dark: hex(look.dark), band: hex(look.accent), light: hex(look.extra) };
  const S = evo ? 1 : 0.78, bodyY = evo ? 1.3 : 1.0;
  const bands = (p, n) => mix(mix(c.shell, c.band, sstep(0.75, 0.9, Math.abs(Math.sin(p[1] * 22)))), c.light, sstep(0.7, 0.95, n[1] * 0.6 + n[2] * 0.3) * 0.4);
  const scaleC = (p) => mix(c.shell, c.dark, sstep(0.8, 0.95, Math.abs(Math.sin(p[0] * 30) * Math.sin(p[1] * 30))));
  const body = k.node(k.root, [0, bodyY, 0]);
  k.ell(body, [0, 0, -0.08 * S], [1.0 * S, 1.1 * S, 0.9 * S], bands, { seg: 18 });                                  // Rückenpanzer
  k.ell(body, [0, -0.05 * S, 0.22 * S], [0.78 * S, 0.94 * S, 0.5 * S], C.vgrad(c.belly, mix(c.belly, c.dark, 0.2)), { seg: 16 }); // Bauch
  for (let i = 0; i < (evo ? 6 : 4); i++) k.torus(body, [0, (0.42 - i * 0.16) * S, -0.1 * S], (0.92 - Math.abs(i - 2) * 0.06) * S, 0.05 * S, C.solid(c.band), { rot: [0.1, 0, 0], scl: [1, 1, 0.9] }); // Panzerbänder
  const neck = k.node(body, [0, 0.56 * S, 0.12 * S]);
  const head = k.node(neck, [0, 0.12 * S, 0.04 * S]);
  k.ell(head, [0, 0, 0], [0.46 * S, 0.42 * S, 0.5 * S], scaleC, { seg: 14 });
  k.ell(head, [0, -0.06 * S, 0.26 * S], [0.22 * S, 0.18 * S, 0.3 * S], C.solid(mix(c.belly, c.shell, 0.3)));           // Schnauze
  k.ell(head, [0, -0.15 * S, 0.3 * S], [0.14 * S, 0.05 * S, 0.08 * S], C.solid(hex('#5a2030')));
  for (const s of [-1, 1]) k.eye(head, [0.13 * s * S, 0.06 * S, 0.18 * S], 0.08 * S, look.iris || '#6a3a10', s, { tall: 0.75, out: 0.5, lid: scaleC });
  const ears = [];
  for (const s of [-1, 1]) { const ep = k.node(head, [0.16 * s * S, 0.2 * S, -0.06 * S], [0, 0, -0.4 * s]); k.ell(ep, [0, 0.08 * S, 0], [0.1 * S, 0.18 * S, 0.06 * S], scaleC); ears.push(ep); }
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.56 * s * S, 0.28 * S, 0.1 * S], [0, 0, 0.2 * s]);
    k.ell(sh, [0, 0, 0], [0.36 * S, 0.34 * S, 0.34 * S], bands);
    k.cyl(sh, [0, -0.3 * S, 0], 0.5 * S, 0.22 * S, 0.2 * S, scaleC);
    const elbow = k.node(sh, [0, -0.56 * S, 0], [-0.3, 0, 0]);
    k.cyl(elbow, [0, -0.18 * S, 0], 0.38 * S, 0.2 * S, 0.22 * S, scaleC);
    k.ell(elbow, [0, -0.5 * S, 0.08 * S], [0.56 * S, 0.52 * S, 0.58 * S], C.belly(c.dark, c.shell, [0, 0.4, 0.9], 0.35), { mat: k.mats.shiny }); // Panzerfaust
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  const legs = [];
  for (const s of [-1, 1]) legs.push(k.leg(body, [0.3 * s * S, -0.5 * S, 0], { upper: 0.36 * S, lower: 0.36 * S, w: 0.2 * S, top: bands, mid: c.shell, foot: c.dark, front: s < 0, side: s, kneeRot: 0.05, paw: 0.1 * S, claws: c.light }));
  const t = k.tail(body, [0, -0.5 * S, -0.4 * S], [{ len: 0.2 * S, d: 0.2 * S, color: bands }, { len: 0.2 * S, d: 0.14 * S, color: bands, bend: 0.2 }], { pitch: -0.3 });
  return { body, bodyY, head, neck, legs, arms, tails: [t], ears, tips: [], gait: 'biped', height: evo ? 2.7 : 2.0, fighter: true };
}

const BUILDERS = {
  1: (k, l, s) => buildFox(k, l, s),
  94: (k, l, s) => (s > 0 ? buildFoxFighter(k, l) : buildFox(k, l, s)),
  12: buildCoral, 24: buildGolem, 31: buildBird, 42: buildPangolin, 51: buildGhost, 64: buildSnail, 71: buildDragon, 83: buildDeer,
  moth: buildMoth, heron: buildHeron, owl: buildOwl,
  boxer: (k, l, s) => buildStoneBiped(k, l, s, 'boxer'), knight: (k, l, s) => buildStoneBiped(k, l, s, 'knight'),
  newt: buildNewt, otter: buildOtter, jelly: buildJelly, serpent: buildSerpent, ram: buildRam,
  // Welle 2 (08.12.2026)
  firedeer: (k, l, s) => buildDeer(k, { ...l, flame: true }, s), octopus: buildOctopus, gecko: buildGecko,
  cloudbear: (k, l, s) => buildBear(k, l, s, 'cloud'), icebear: (k, l, s) => buildBear(k, l, s, 'ice'), goat: buildGoat, bell: buildBell, squirrel: buildSquirrel,
  smokewyrm: (k, l, s) => buildSerpent(k, { ...l, smoke: true }, s), crane: (k, l, s) => buildHeron(k, { ...l, crane: true }, s),
  // Welle 3 (09.12.2026)
  rhino: buildRhino, penguin: buildPenguin, hare: buildHare, wisp: buildWisp, beetle: buildBeetle, maskfox: buildMaskFox, hamster: buildHamster, wyvern: buildWyvern, seal: buildSeal, armadillo: buildArmadillo,
};

// ===================== Glatte Körper aus einem Stück (01.12.2026) =====================
// Wunsch des Nutzers: „Das soll wie eine Form aussehen und nicht wie zusammengebaut“.
// Vorab berechnet (Werkstatt model3d): alle Fell-/Haut-Teile einer Kreatur zu EINER Hülle verschmolzen, dazu pro Punkt,
// welchen Gelenken er folgt. Im Spiel hängt ein unsichtbares Skelett an den bisherigen Gelenken → die Hülle biegt sich mit.
// Augen, Nase, Krallen, Kristalle bleiben eigene Teile. Fehlt die Datei oder passt etwas nicht → alte Bauteile.
const SMOOTH = { on: true, idxP: null, data: new Map(), wait: new Map(), files: new Map() };
try { SMOOTH.on = localStorage.getItem('cl-bodies') !== 'parts'; } catch (e) { /* egal */ }
const SMOOTH_BASE = 'models/smooth/';
export const smoothBodiesOn = () => SMOOTH.on;
// 08.12. (Wunsch des Nutzers): Kreaturen als Bilder – genau wie auf den Konzeptbildern. 'sprite' (Standard), 'smooth' oder 'parts'
// 08.12. abends: 'mix' (Standard) = glatter 3D-Körper mit Skelett, bemalt mit deinem Konzeptbild
let FIG = 'mix';
try { const v = localStorage.getItem('cl-figures2'); if (['smooth', 'parts', 'sprite', 'mix'].includes(v)) FIG = v; } catch (e) { /* egal */ }
if (FIG === 'mix' || FIG === 'smooth') SMOOTH.on = true;
export const figureMode = () => FIG;
export function setFigureMode(v) {
  FIG = v; try { localStorage.setItem('cl-figures2', v); } catch (e) { /* egal */ }
  if (v !== 'sprite') setSmoothBodies(v === 'smooth' || v === 'mix');
}
export function setSmoothBodies(on) { SMOOTH.on = !!on; try { localStorage.setItem('cl-bodies', on ? 'smooth' : 'parts'); } catch (e) { /* egal */ } }
const smoothKey = (def, stage) => (def.wild ? `${def.key}_0` : `${def.id}_${stage}`); // wilde Monster: eigene Farben → eigene Hülle (z. B. wkroete_0)
function smoothIndex() {
  if (!SMOOTH.idxP) SMOOTH.idxP = fetch(SMOOTH_BASE + 'index.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return SMOOTH.idxP;
}
// Eine Datei je Form, oder mehrere Formen in einer Sammeldatei („datei.json#kennung“, für wilde Monster)
function smoothFile(ref) {
  const [file, part] = ref.split('#');
  if (!SMOOTH.files.has(file)) SMOOTH.files.set(file, fetch(SMOOTH_BASE + file).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  return SMOOTH.files.get(file).then((j) => (j && part ? (j.d && j.d[part] ? { d: j.d[part] } : null) : j));
}
// Lädt die Hülle im Hintergrund (Promise → Daten oder null)
const unitKey = (kind, team) => `u_${kind === 'super' ? 'melee' : kind}_${team}_0`;
// Einheiten (Minions, Türme …) vor dem Match laden – höchstens timeoutMs warten
export function preloadUnitBodies(timeoutMs = 4000) {
  if (!SMOOTH.on) return Promise.resolve();
  const keys = [];
  for (const kind of ['melee', 'ranged', 'tower', 'nexus', 'inhib']) for (const team of ['blue', 'red']) keys.push(unitKey(kind, team));
  return Promise.race([Promise.all(keys.map((k) => smoothRequestKey(k))), new Promise((res) => setTimeout(res, timeoutMs))]);
}
export function smoothRequest(def, stage) {
  if (!SMOOTH.on || !def) return Promise.resolve(null);
  return smoothRequestKey(smoothKey(def, stage));
}
function smoothRequestKey(key) {
  if (SMOOTH.data.has(key)) return Promise.resolve(SMOOTH.data.get(key));
  if (!SMOOTH.wait.has(key)) {
    SMOOTH.wait.set(key, smoothIndex()
      .then((ix) => (ix && ix[key] ? smoothFile(ix[key]) : null))
      .then((j) => { if (!j || typeof j.d !== 'string') return null; const bin = atob(j.d), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }) // Daten als Text verpackt (base64)
      .then((buf) => (buf ? parseSmooth(buf) : null))
      .catch((e) => { try { console.warn('Glatter Körper nicht geladen', key, e); } catch (e2) { /* egal */ } return null; })
      .then((d) => { SMOOTH.data.set(key, d); return d; }));
  }
  return SMOOTH.wait.get(key);
}
export function parseSmooth(buf) {
  const dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'CLB1') return null;
  const jl = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl)));
  const base = 8 + jl;
  const parts = meta.parts.map((p) => {
    const n = p.nv, q = new Uint16Array(buf, base + p.pos, n * 3), no = new Int8Array(buf, base + p.nor, n * 3);
    const co = new Uint8Array(buf, base + p.col, n * 3), bi = new Uint8Array(buf, base + p.bi, n * 4), bw = new Uint8Array(buf, base + p.bw, n * 4);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4), mi = new Float32Array(n * 4), mw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < 3; a++) { pos[i * 3 + a] = p.lo[a] + q[i * 3 + a] * p.sc[a]; col[i * 4 + a] = co[i * 3 + a] / 255; }
      const nx = no[i * 3] / 127, ny = no[i * 3 + 1] / 127, nz = no[i * 3 + 2] / 127, l = Math.hypot(nx, ny, nz) || 1;
      nor[i * 3] = nx / l; nor[i * 3 + 1] = ny / l; nor[i * 3 + 2] = nz / l; col[i * 4 + 3] = 1;
      for (let a = 0; a < 4; a++) { mi[i * 4 + a] = Math.max(0, bi[i * 4 + a] - 1); mw[i * 4 + a] = bw[i * 4 + a] / 255; } // Gelenk 0 = Wurzel (kein Knochen)
    }
    const ind = p.i32 ? new Uint32Array(buf.slice(base + p.ind, base + p.ind + p.nt * 12)) : new Uint16Array(buf.slice(base + p.ind, base + p.ind + p.nt * 6));
    return { mat: p.mat, pos, nor, col, mi, mw, ind };
  });
  return { nodes: meta.nodes, parts };
}
// Ersetzt die Fell-/Leucht-Teile durch die glatte Hülle mit Skelett. Gibt die neuen Objekte zurück.
function applySmooth(k, sm, scene, name, paint = null) {
  const B = k.B, nodes = k.nodeList;
  const skel = new B.Skeleton(name + 'sk', name + 'sk', scene);
  const bones = [null];
  for (let i = 1; i < nodes.length; i++) {
    const n = nodes[i], pi = nodes.indexOf(n.parent);
    const local = B.Matrix.Compose(n.scaling.clone(), B.Quaternion.RotationYawPitchRoll(n.rotation.y, n.rotation.x, n.rotation.z), n.position.clone());
    const bone = new B.Bone(name + 'b' + i, skel, pi > 0 ? bones[pi] : null, local);
    bone.linkTransformNode(n); // Knochen folgt dem Gelenk, das der Animator bewegt
    bones.push(bone);
  }
  const out = [], replace = new Set();
  for (const p of sm.parts) {
    let mat = p.mat === 'glow' ? k.mats.glow : k.mats.body;
    replace.add(mat);
    const m = new B.Mesh(name + 'smooth_' + p.mat, scene);
    const vd = new B.VertexData();
    vd.positions = p.pos.slice(); vd.normals = p.nor.slice(); vd.indices = p.ind.slice();
    if (paint && p.mat !== 'glow') { // Mischung: Konzeptbild von der Seite auf die Hülle legen (vorne/hinten = links/rechts im Bild)
      const [pw, ph, face, sx, sy, sheet] = paint;
      const P = p.pos, n = P.length / 3;
      let z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) { z0 = Math.min(z0, P[i * 3 + 2]); z1 = Math.max(z1, P[i * 3 + 2]); y0 = Math.min(y0, P[i * 3 + 1]); y1 = Math.max(y1, P[i * 3 + 1]); }
      const uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        let u = (P[i * 3 + 2] - z0) / Math.max(1e-4, z1 - z0); if (face < 0) u = 1 - u;
        const v = 1 - (P[i * 3 + 1] - y0) / Math.max(1e-4, y1 - y0);
        uv[i * 2] = (sx + u * pw) / SPRITE_SHEET.w; uv[i * 2 + 1] = 1 - (sy + v * ph) / SPRITE_SHEET.h;
      }
      vd.uvs = uv;
      const key = 'mixTex' + sheet;
      const cache = (scene._clMixTex ||= {});
      if (!cache[key]) cache[key] = new B.Texture(`img/sprites/farbe-${sheet}.webp`, scene, false, true, B.Texture.TRILINEAR_SAMPLINGMODE);
      mat = k.mats.body.clone(name + 'mixMat');
      mat.diffuseTexture = cache[key];
      const lift = k.look.mixLift ?? 0.08; // dunkle Konzeptbilder (Welle 3) etwas aufhellen
      mat.emissiveColor = new B.Color3(lift, lift, lift);
      mat.metadata = { vcol: true, mix: true };
      k.mats.mix = mat;
    } else vd.colors = p.col.slice();
    vd.matricesIndices = p.mi.slice(); vd.matricesWeights = p.mw.slice();
    vd.applyToMesh(m, true);
    m.skeleton = skel; m.numBoneInfluencers = 4;
    m.parent = k.root; m.material = mat; m.isPickable = false;
    out.push(m);
  }
  if (k.look.twoSided) for (const m of out) m.material.backFaceCulling = false; // Welle 3: Hülle beidseitig zeichnen (sonst teils schwarz)
  // alte Bauteile mit diesen Materialien entfernen
  for (let i = k.meshes.length - 1; i >= 0; i--) if (replace.has(k.meshes[i].material)) { k.meshes[i].dispose(); k.meshes.splice(i, 1); }
  return { meshes: out, skel };
}

export function buildBody(scene, def, stage, name) {
  const look = def.look;
  const k = kit(scene, name, look, stage);
  const build = BUILDERS[def.bodyId ?? def.id] || ((kk, l, s) => buildFox(kk, l, s));
  const parts = build(k, look, stage);
  let sm = null;
  const data = SMOOTH.on ? SMOOTH.data.get(smoothKey(def, stage)) : null;
  if (data && data.nodes === k.nodeList.length) {
    const paint = FIG === 'mix' && !def.wild ? SPRITE_META[`${def.id}_${stage}`] || null : null;
    try { sm = applySmooth(k, data, scene, name, paint); } catch (e) { try { console.warn('Glatter Körper fehlgeschlagen', e); } catch (e2) { /* egal */ } sm = null; }
  }
  k.finalize();
  if (sm) k.meshes.push(...sm.meshes);
  const mats = k.mats.mix ? (() => { const { mix, ...rest } = k.mats; return { ...rest, skin0: k.mats.body, body: mix }; })() : k.mats; // Aufleuchten bei Treffern auf dem bemalten Körper
  return { root: k.root, meshes: k.meshes, mats, eyes: k.eyesList, nodes: k.nodeList, smooth: !!sm, skeleton: sm?.skel || null, ...parts, arms: parts.arms || [], wings: parts.wings || [] };
}

// ===================== Lane-Einheiten: Minions, Türme, Nexus =====================
const TEAM = {
  blue: { main: '#4f8dff', dark: '#24438f', light: '#bcd6ff', glow: '#5fb0ff' },
  red: { main: '#ff5a4a', dark: '#8f2a24', light: '#ffc6bc', glow: '#ff6a4a' },
};

// Nahkampf-Minion „Wächterling“: kleiner Ritter mit Helm und Schild
function buildMelee(k, team) {
  const T = TEAM[team], c = { main: hex(T.main), dark: hex(T.dark), light: hex(T.light), skin: hex('#e8d2b4'), steel: hex('#c8ccd8') };
  const body = k.node(k.root, [0, 0.62, 0]);
  k.ell(body, [0, 0, 0], [0.5, 0.52, 0.42], C.vgrad(c.main, c.dark), { seg: 12 });
  k.ell(body, [0, 0.02, 0.15], [0.36, 0.34, 0.16], C.solid(c.steel), { mat: k.mats.shiny });
  const head = k.node(body, [0, 0.36, 0.02]);
  k.ell(head, [0, 0, 0], [0.4, 0.38, 0.38], C.belly(c.steel, c.dark, [0, -1, 0], 0.5), { seg: 12, mat: k.mats.shiny });
  k.box(head, [0, -0.02, 0.17], 0.26, 0.06, 0.04, C.solid(hex('#1a1420')));
  for (const s of [-1, 1]) k.ell(head, [0.07 * s, -0.02, 0.19], [0.05, 0.035, 0.02], C.solid(c.light), { mat: k.mats.glow });
  k.cone(head, [0, 0.24, -0.04], 0.24, 0.12, C.solid(c.main), { rot: [-0.4, 0, 0] });
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.27 * s, 0.08, 0], [0, 0, 0.2 * s]);
    k.ell(sh, [0, -0.08, 0], [0.14, 0.24, 0.14], C.solid(c.dark));
    const elbow = k.node(sh, [0, -0.18, 0], [-0.4, 0, 0]);
    if (s > 0) { k.cyl(elbow, [0, -0.05, 0.22], 0.5, 0.05, 0.08, C.solid(c.steel), { rot: [Math.PI / 2, 0, 0], mat: k.mats.shiny }); k.box(elbow, [0, -0.05, 0.02], 0.2, 0.05, 0.06, C.solid(hex('#b08a3a'))); }
    else k.cyl(elbow, [-0.04, -0.06, 0.08], 0.05, 0.36, 0.36, C.vgrad(c.light, c.main), { rot: [Math.PI / 2, 0, 0.2], tess: 14, mat: k.mats.shiny }); // Schild bleibt kantig (wird nicht mit dem Körper verschmolzen)
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  const legs = [];
  for (const s of [-1, 1]) legs.push(k.leg(body, [0.12 * s, -0.24, 0], { upper: 0.17, lower: 0.16, w: 0.08, top: C.solid(c.dark), mid: c.dark, foot: hex('#3a3040'), front: s < 0, side: s, kneeRot: 0.1 }));
  return { body, bodyY: 0.62, head, legs, arms, tails: [], ears: [], tips: [], gait: 'biped', height: 1.25 };
}

// Fernkampf-Minion „Funkling“: schwebendes Wesen mit Kapuze und Leuchtkugel
function buildRanged(k, team) {
  const T = TEAM[team], c = { main: hex(T.main), dark: hex(T.dark), light: hex(T.light) };
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(T.glow).scale(0.9);
  const body = k.node(k.root, [0, 0.75, 0]);
  k.ell(body, [0, -0.08, 0], [0.42, 0.62, 0.42], C.vgrad(c.main, c.dark), { seg: 12 });
  k.cone(body, [0, -0.42, 0], 0.32, 0.46, C.solid(c.dark), { rot: [Math.PI, 0, 0] });
  const head = k.node(body, [0, 0.26, 0.02]);
  k.ell(head, [0, 0.02, -0.02], [0.4, 0.4, 0.42], C.solid(c.dark), { seg: 12 });
  k.cone(head, [0, 0.24, -0.08], 0.3, 0.2, C.solid(c.dark), { rot: [-0.6, 0, 0] });
  k.ell(head, [0, -0.02, 0.1], [0.28, 0.26, 0.2], C.solid(hex('#120c1c')));
  for (const s of [-1, 1]) k.ell(head, [0.06 * s, 0.0, 0.2], [0.06, 0.07, 0.03], C.solid(c.light), { mat: k.mats.glow });
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = k.node(body, [0.2 * s, 0.05, 0.05], [0, 0, 0.5 * s]);
    k.ell(sh, [0, -0.1, 0], [0.12, 0.26, 0.12], C.solid(c.main));
    const elbow = k.node(sh, [0, -0.22, 0], [-0.8, 0, 0]);
    if (s > 0) { k.cyl(elbow, [0, -0.05, 0.1], 0.7, 0.03, 0.04, C.solid(hex('#6a4a2a')), { rot: [Math.PI / 2.4, 0, 0] }); k.ell(elbow, [0, 0.06, 0.42], [0.14, 0.14, 0.14], C.solid(c.light), { mat: k.mats.glow }); }
    sh.metadata = { elbow, side: s, rest: 0 };
    arms.push(sh);
  }
  const tips = [k.emitter(body, [0.25, 0.2, 0.4])];
  return { body, bodyY: 0.75, head, legs: [], arms, tails: [], ears: [], tips, gait: 'hover', height: 1.4 };
}

// Turm: Steinsockel, Schaft mit Bändern, Plattform mit Spitzen, schwebender Teamkristall
function buildTower(k, team) {
  const T = TEAM[team], stone = hex('#a39c8c'), stoneD = hex('#5e5a54'), moss = hex('#5e8a3c');
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(T.glow).scale(0.95);
  const stoneC = (p, n) => mix(mix(stoneD, stone, sstep(-0.5, 0.4, p[1])), moss, sstep(0.6, 0.9, n[1]) * 0.6);
  const body = k.node(k.root, [0, 0, 0]);
  k.cyl(body, [0, 0.4, 0], 0.8, 2.4, 2.8, stoneC, { tess: 8 });
  k.cyl(body, [0, 2.1, 0], 2.6, 1.3, 1.75, stoneC, { tess: 8 });
  for (const y of [1.2, 2.4, 3.3]) k.torus(body, [0, y, 0], 1.6 - y * 0.08, 0.16, C.solid(hex('#8a8476')), { tess: 8 });
  k.cyl(body, [0, 3.55, 0], 0.4, 2.1, 1.5, stoneC, { tess: 8 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; k.cone(body, [Math.cos(a) * 0.9, 4.05, Math.sin(a) * 0.9], 0.7, 0.32, C.vgrad(hex(T.light), hex(T.dark)), { tess: 6 }); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.box(body, [Math.cos(a) * 1.15, 0.85, Math.sin(a) * 1.15], 0.5, 0.18, 0.12, C.solid(hex(T.main)), { rot: [0, -a, 0] }); }
  const head = k.node(body, [0, 4.6, 0]); // schwebender Kristall
  k.crystal(head, [0, 0, 0], 0.42, C.vgrad(hex('#ffffff'), hex(T.main)), { scl: [0.8, 1.8, 0.8], mat: k.mats.glow });
  k.torus(head, [0, 0, 0], 1.1, 0.06, C.solid(hex(T.light)), { mat: k.mats.glow, rot: [Math.PI / 2.4, 0, 0] });
  return { body, bodyY: 0, head, legs: [], tails: [], ears: [], tips: [k.emitter(head, [0, 0, 0])], gait: 'static', height: 5.4, crystal: head };
}

// Nexus: große Plattform, drei Säulen und ein riesiger Kristall
function buildNexus(k, team) {
  const T = TEAM[team], stone = hex('#b0a998'), stoneD = hex('#5e5a54');
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(T.glow).scale(1.0);
  const stoneC = (p) => mix(stoneD, stone, sstep(-0.5, 0.4, p[1]));
  const body = k.node(k.root, [0, 0, 0]);
  k.cyl(body, [0, 0.3, 0], 0.6, 4.0, 4.6, stoneC, { tess: 10 });
  k.cyl(body, [0, 0.75, 0], 0.3, 3.0, 3.4, stoneC, { tess: 10 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    k.cyl(body, [Math.cos(a) * 1.75, 1.6, Math.sin(a) * 1.75], 2.2, 0.38, 0.5, stoneC, { tess: 8 });
    k.crystal(body, [Math.cos(a) * 1.75, 2.95, Math.sin(a) * 1.75], 0.24, C.vgrad(hex('#ffffff'), hex(T.main)), { scl: [0.7, 1.6, 0.7], mat: k.mats.glow });
  }
  const head = k.node(body, [0, 2.6, 0]);
  k.crystal(head, [0, 0, 0], 0.9, C.vgrad(hex('#ffffff'), hex(T.main)), { scl: [0.85, 1.9, 0.85], mat: k.mats.glow });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; k.crystal(head, [Math.cos(a) * 0.65, -0.8, Math.sin(a) * 0.65], 0.35, C.vgrad(hex(T.light), hex(T.main)), { scl: [0.6, 1.5, 0.6], rot: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], mat: k.mats.glow }); }
  k.torus(head, [0, 0.2, 0], 2.6, 0.08, C.solid(hex(T.light)), { mat: k.mats.glow, rot: [Math.PI / 2.2, 0, 0] });
  return { body, bodyY: 0, head, legs: [], tails: [], ears: [], tips: [k.emitter(head, [0, 0, 0])], gait: 'static', height: 4.6, crystal: head };
}

// Inhibitor (23.11.): sechseckiger Sockel mit Runenring, darüber ein schwebender, sich drehender Kristall
function buildInhib(k, team) {
  const T = TEAM[team], stone = hex('#a8a090'), stoneD = hex('#55514c');
  k.mats.glow.emissiveColor = k.B.Color3.FromHexString(T.glow).scale(0.95);
  const stoneC = (p) => mix(stoneD, stone, sstep(-0.4, 0.5, p[1]));
  const body = k.node(k.root, [0, 0, 0]);
  k.cyl(body, [0, 0.25, 0], 0.5, 2.5, 2.9, stoneC, { tess: 6 });
  k.cyl(body, [0, 0.62, 0], 0.25, 2.0, 2.3, stoneC, { tess: 6 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.box(body, [Math.cos(a) * 1.05, 0.78, Math.sin(a) * 1.05], 0.42, 0.08, 0.14, C.solid(hex(T.main)), { rot: [0, -a, 0], mat: k.mats.glow }); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; k.cyl(body, [Math.cos(a) * 1.15, 1.25, Math.sin(a) * 1.15], 1.1, 0.16, 0.24, stoneC, { tess: 6 }); }
  const head = k.node(body, [0, 2.2, 0]);
  k.crystal(head, [0, 0, 0], 0.55, C.vgrad(hex('#ffffff'), hex(T.main)), { scl: [1, 1.25, 1], mat: k.mats.glow });
  k.torus(head, [0, 0, 0], 1.5, 0.07, C.solid(hex(T.light)), { mat: k.mats.glow, rot: [Math.PI / 2, 0, 0] });
  k.torus(head, [0, 0, 0], 1.2, 0.05, C.solid(hex(T.light)), { mat: k.mats.glow, rot: [Math.PI / 3, 0.6, 0] });
  return { body, bodyY: 0, head, legs: [], tails: [], ears: [], tips: [k.emitter(head, [0, 0, 0])], gait: 'static', height: 3.2, crystal: head };
}

const UNIT_BUILDERS = { melee: buildMelee, ranged: buildRanged, tower: buildTower, nexus: buildNexus, inhib: buildInhib, super: buildMelee };
export function buildUnitBody(scene, kind, team, name) {
  const look = { rim: '#fff2dc', accent: TEAM[team].main, glow: TEAM[team].glow };
  const k = kit(scene, name, look, 0);
  const parts = UNIT_BUILDERS[kind](k, team);
  // 08.12.2026: glatte Formen aus einem Stück auch für Minions, Türme, Inhibitoren und Nexus (Leuchtkristalle bleiben kantig)
  let sm = null;
  const data = SMOOTH.on ? SMOOTH.data.get(unitKey(kind, team)) : null;
  if (data && data.nodes === k.nodeList.length) {
    try { sm = applySmooth(k, data, scene, name); } catch (e) { try { console.warn('Glatte Einheit fehlgeschlagen', e); } catch (e2) { /* egal */ } sm = null; }
  }
  k.finalize();
  if (sm) k.meshes.push(...sm.meshes);
  // 09.12.: Bei Türmen, Inhibitoren und Nexus sind Teile der glatten Oberseite nach innen gedreht → sie wurden weggelassen
  // und man sah schwarz-weiße Streifen (Nutzer bestätigt am iPhone). Beidseitig zeichnen und beleuchten behebt das.
  if (sm && (kind === 'tower' || kind === 'inhib' || kind === 'nexus')) for (const m of sm.meshes) if (m.material && m.material !== k.mats.glow) { m.material.backFaceCulling = false; m.material.twoSidedLighting = true; }
  return { root: k.root, meshes: k.meshes, mats: k.mats, eyes: k.eyesList, nodes: k.nodeList, smooth: !!sm, skeleton: sm?.skel || null, ...parts, arms: parts.arms || [], wings: parts.wings || [] };
}
