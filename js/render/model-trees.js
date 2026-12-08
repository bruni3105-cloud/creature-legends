// Baum-Modelle für alle Karten (08.12.2026, Wunsch des Nutzers: „die Bäume sehen aus wie Kegel aufm Boden“ →
// zuerst Dschungeltempel, dann „Bäume und Wege und alles auf allen Karten“).
// Vorab gebaut (Werkstatt trees/): Stamm mit Wurzeln und Ästen + Krone aus EINEM Stück. Sätze je Gegend:
//   forest (Laubbäume + Tannen mit Stamm), jungle (Dschungel-Bäume + Palmen), extra (verschneite Tannen, verkohlt mit Glut, Akazie/dürr).
// Im Spiel: je Variante ein Modell, per „Thin Instances“ an alle Baum-Plätze gestellt (spart Speicher und Zeichenaufrufe).
// Welche Variante wo steht, hängt nur von der Position ab.

const SET_URL = (k) => `models/trees/${k}.json`;
const data = {}, loading = {};
const THEME_KIND = { temple: 'temple', volcano: 'volcano', desert: 'desert', fjord: 'fjord', archipel: 'archipel' };
const BIO_KIND = { forest: 'forest', temple: 'temple', desert: 'desert', fjord: 'fjord', volcano: 'volcano', swamp: 'swamp', crystal: 'forest', cliffs: 'forest', factory: 'forest', harbor: 'forest', archipel: 'archipel' };
// Variantenlisten: wall = Bäume der Dschungel-Wände (spielrelevant, etwas kleiner), forest = Wald drumherum
const LISTS = {
  forest: { wall: ['leafA', 'leafB', 'pineA', 'leafA', 'pineB', 'leafB'], forest: ['pineA', 'pineB', 'leafA', 'pineA', 'leafB', 'pineB', 'leafC', 'leafA'] },
  archipel: { wall: ['pineA', 'pineB', 'leafB', 'pineB'], forest: ['pineA', 'pineB', 'pineB', 'pineA', 'leafB'] },
  temple: { wall: ['wallA', 'wallB', 'wallC', 'wallA', 'wallB', 'palmB'], forest: ['bigA', 'bigB', 'bigA', 'wallA', 'wallB', 'palmA', 'bigB', 'wallC'] },
  fjord: { wall: ['snowA', 'snowB', 'snowA', 'snowBare'], forest: ['snowA', 'snowB', 'snowB', 'snowA', 'snowBare'] },
  volcano: { wall: ['charA', 'charB', 'charB'], forest: ['charB', 'charA', 'charB', 'charB'] },
  desert: { wall: ['acacia', 'dryBare'], forest: ['acacia', 'dryBare', 'acacia'] },
  swamp: { wall: ['wallC', 'dryBare', 'wallB'], forest: ['wallB', 'dryBare', 'wallC', 'bigB'] },
};
const SET_OF = {};
for (const [set, names] of Object.entries({ forest: ['leafA', 'leafB', 'leafC', 'pineA', 'pineB'], jungle: ['wallA', 'wallB', 'wallC', 'bigA', 'bigB', 'palmA', 'palmB'], extra: ['snowA', 'snowB', 'snowBare', 'charA', 'charB', 'acacia', 'dryBare'] })) for (const n of names) SET_OF[n] = set; // extra = Schnee + Asche + Dürr (eine Datei)

// Welche Gegend (kind) gilt auf dieser Karte bzw. an dieser Stelle der Insel?
export const treeKind = (map, biome) => (biome ? BIO_KIND[biome] || 'forest' : THEME_KIND[map?.theme] || 'forest');
export function treeSetsFor(map) {
  const kinds = map?.theme === 'island' ? Object.values(BIO_KIND) : [treeKind(map)];
  const sets = new Set();
  for (const k of kinds) for (const n of [...LISTS[k].wall, ...LISTS[k].forest]) sets.add(SET_OF[n]);
  return [...sets];
}
function loadSet(k) {
  if (data[k]) return Promise.resolve(data[k]);
  if (!loading[k]) {
    loading[k] = fetch(SET_URL(k)).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.trees) data[k] = j; return data[k] || null; })
      .catch((e) => { console.warn('Baum-Modelle nicht geladen:', k, e.message); loading[k] = null; return null; });
  }
  return loading[k];
}
// vor dem Kartenbau aufrufen (höchstens timeoutMs warten, sonst alte Bäume)
export function preloadTrees(map, timeoutMs = 5000) {
  const sets = treeSetsFor(map);
  return Promise.race([Promise.all(sets.map(loadSet)), new Promise((res) => setTimeout(res, timeoutMs))]);
}
export const treesReady = (map) => treeSetsFor(map).every((k) => data[k]);
const model = (name) => data[SET_OF[name]]?.trees?.[name];

// fester Zufall aus der Position (wie jh() in trees/place.py)
export function jh(x, z, k) {
  let h = Math.imul(Math.floor(x * 100 + 0.5), 73856093) ^ Math.imul(Math.floor(z * 100 + 0.5), 19349663) ^ Math.imul(k, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// t = { x, z, s, far, wall, kind } → Variante, Drehung, Größe, Detailstufe
export function pickTree(t) {
  const L2 = LISTS[t.kind] || LISTS.forest, list = t.wall ? L2.wall : L2.forest;
  const name = list[Math.floor(jh(t.x, t.z, 1) * list.length)];
  const rot = jh(t.x, t.z, 2) * Math.PI * 2;
  const sc = (t.wall ? 1.0 + jh(t.x, t.z, 3) * 0.2 : t.s * (0.82 + jh(t.x, t.z, 3) * 0.25));
  return { name, rot, sc, lod: t.far ? 1 : 0 };
}

const dec = (b64, Type) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Type(u.buffer); };

// Baut alle Bäume. mats = { bark, leaf }. Gibt { meshes: { key: mesh }, shadow: [Formen für eingebrannte Schatten] } zurück.
export function buildModelTrees(scene, list, mats) {
  const B = window.BABYLON;
  if (!list.length) return { meshes: {}, shadow: [] };
  const groups = new Map(); // "name|lod" → [Matrix]
  for (const t of list) {
    const p = pickTree(t), key = p.name + '|' + p.lod;
    if (!model(p.name)) continue;
    const m = B.Matrix.Compose(new B.Vector3(p.sc, p.sc, p.sc), B.Quaternion.RotationYawPitchRoll(p.rot, 0, 0), new B.Vector3(t.x, t.y || 0, t.z));
    (groups.get(key) || groups.set(key, []).get(key)).push(m);
  }
  const out = {}, shadow = [];
  for (const [key, mats4] of groups) {
    const [name, lodS] = key.split('|');
    const tr = model(name), lod = tr.lods[Math.min(+lodS, tr.lods.length - 1)];
    for (const part of ['bark', 'leaf']) {
      const e = lod[part];
      if (!e) continue; // kahle Bäume haben keine Krone
      const mkey = `tree_${name}_${lodS}_${part}`;
      const mesh = new B.Mesh(mkey, scene);
      const vd = new B.VertexData();
      vd.positions = dec(e.pos, Float32Array);
      const n8 = dec(e.nor, Int8Array), nor = new Float32Array(n8.length);
      for (let i = 0; i < n8.length; i++) nor[i] = n8[i] / 127;
      vd.normals = nor;
      const c8 = dec(e.col, Uint8Array), col = new Float32Array(e.n * 4);
      for (let i = 0; i < e.n; i++) { col[i * 4] = c8[i * 3] / 255; col[i * 4 + 1] = c8[i * 3 + 1] / 255; col[i * 4 + 2] = c8[i * 3 + 2] / 255; col[i * 4 + 3] = 1; }
      vd.colors = col;
      if (e.uv) vd.uvs = dec(e.uv, Float32Array);
      else { const uv = new Float32Array(e.n * 2); vd.uvs = uv; }
      vd.indices = dec(e.ind, Uint16Array);
      vd.applyToMesh(mesh);
      mesh.material = part === 'bark' ? mats.bark : mats.leaf;
      const buf = new Float32Array(mats4.length * 16);
      mats4.forEach((m, i) => m.copyToArray(buf, i * 16));
      const se = tr.shadow?.[part] || tr.lods[Math.min(1, tr.lods.length - 1)][part]; // Schatten: grobe Schattenform (oder einfache Detailstufe)
      if (se) shadow.push({ pos: dec(se.pos, Float32Array), ind: dec(se.ind, Uint16Array), mats: buf, leaf: part === 'leaf' });
      mesh.thinInstanceSetBuffer('matrix', buf, 16, true);
      mesh.thinInstanceRefreshBoundingInfo(false);
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      out[mkey] = mesh;
    }
  }
  return { meshes: out, shadow };
}
