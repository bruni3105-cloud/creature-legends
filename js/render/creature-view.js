// Darstellung einer Kreatur. Solange kein echtes Modell vorhanden ist, wird ein PLATZHALTER-Fuchs
// aus einfachen 3D-Formen gebaut. Sobald in den Daten „model“ gesetzt ist, wird das GLB-Modell geladen.
import { ProceduralAnimator, GlbAnimator } from './animator.js';
import { buildBody, smoothRequest, smoothBodiesOn, figureMode } from './bodies.js';
import { SPRITE_META, SPRITE_SHEET } from '../data/sprites.js';
import { ELEMENTS } from '../data/elements.js';
import { ensureGltfLoader } from '../core/babylon-loader.js';

const BJ = () => window.BABYLON;

export class CreatureView {
  constructor(scene, ctx, entity) {
    this.scene = scene;
    this.ctx = ctx;           // { shadowGen, effects, glow }
    this.e = entity;
    this.root = new (BJ().TransformNode)('creature' + entity.id, scene);
    this.stage = -1;
    this.flashT = 0;
    this.yaw = Math.PI / 2 - entity.facing;
    this.flames = [];
    this.burnFx = null;
    this.shield = null;
    this.isPlaceholder = !entity.def.model;
    this.emitter = new (BJ().Mesh)('emitter' + entity.id, scene); // unsichtbarer Punkt für Partikel am Körper
    this.emitter.parent = this.root;
    this.emitter.position.y = entity.def.look.plan === 'bird' ? 1.3 : entity.def.look.plan === 'golem' ? 1.2 : 0.55;
    // Kontaktschatten und Laufstaub
    const plan = entity.def.look.plan;
    this.blob = ctx.effects.blob?.(this.root, plan === 'golem' ? 0.95 : 0.75) || null;
    // Team-Ring am Boden: du = grün-gelb, blaues Team = blau, rotes Team = rot (sieht man auch im Getümmel)
    if (entity.team === 'blue' || entity.team === 'red' || /^t\d/.test(entity.team)) { // Battle Royale: alle anderen Teams rot
      try {
        const B = BJ();
        const key = ctx.isMe?.(entity.id) ? 'me' : entity.team === 'blue' ? 'blue' : 'red';
        ctx._ringMats = ctx._ringMats || {};
        let mat = ctx._ringMats[key];
        if (!mat) {
          mat = new B.StandardMaterial('teamRing_' + key, scene);
          mat.emissiveColor = key === 'me' ? new B.Color3(0.55, 1, 0.35) : key === 'blue' ? new B.Color3(0.25, 0.6, 1) : new B.Color3(1, 0.25, 0.25);
          mat.diffuseColor = new B.Color3(0, 0, 0); mat.specularColor = new B.Color3(0, 0, 0);
          mat.disableLighting = true; mat.alpha = 0.8;
          mat.metadata = { noGlow: true };
          ctx._ringMats[key] = mat;
        }
        const r = plan === 'golem' ? 0.95 : 0.75;
        this.ring = B.MeshBuilder.CreateTorus('ring' + entity.id, { diameter: r * 2, thickness: 0.07, tessellation: 32 }, scene);
        this.ring.material = mat;
        this.ring.parent = this.root;
        this.ring.position.y = 0.06;
        this.ring.scaling.y = 0.3;
        this.ring.isPickable = false;
      } catch (err) { this.ring = null; }
    }
    if (ctx.effects.dust && plan !== 'bird' && plan !== 'ghost') {
      this.feet = new (BJ().Mesh)('feet' + entity.id, scene);
      this.feet.parent = this.root;
      this.feet.position.y = 0.12;
      this.dust = ctx.effects.dust(this.feet);
    }
    this.build(entity.stage);
  }

  build(stageIdx) {
    this.disposeModel();
    this.stage = stageIdx;
    const def = this.e.def;
    if (def.model) { this.loadGlb(def.model, stageIdx); return; }
    if (figureMode() === 'sprite' && !def.wild && SPRITE_META[`${def.id}_${stageIdx}`]) { this.buildSprite(stageIdx); this.applyCopyLook(); return; }
    const fox = buildBody(this.scene, def, stageIdx, def.key + this.e.id + '_' + stageIdx);
    // Glatter Körper noch nicht geladen → erst Bauteile zeigen, nach dem Laden tauschen; nächste Stufe schon vorladen
    if (!fox.smooth && smoothBodiesOn()) smoothRequest(def, stageIdx).then((d) => { if (d && this.model === fox && this.stage === stageIdx) this.build(stageIdx); });
    if (smoothBodiesOn() && !def.wild && def.stages?.[stageIdx + 1]) smoothRequest(def, stageIdx + 1);
    if (this.e.variant) applyVariant(fox.meshes, this.e.variant); // Farbvariante aus dem Kristall-Shop
    fox.root.parent = this.root;
    this.model = fox;
    this.height = fox.height;
    this.animator = new ProceduralAnimator(fox);
    const sc = def.stages[stageIdx].scale;
    this.root.scaling.setAll(sc);
    const sg = this.ctx.shadowGen;
    for (const m of fox.meshes) { if (sg) sg.addShadowCaster(m, false); m.receiveShadows = false; }
    // Dauer-Effekte je nach Kreatur: Flammen, Nebel, Funken, Eiskristalle
    const fx = this.ctx.effects;
    const cols = ELEMENTS[def.element].fx;
    const evo = stageIdx > 0;
    for (const tip of fox.tips || []) {
      if (def.look.flames) this.flames.push(fx.stream(tip, { rate: evo ? 45 : 22, capacity: 50, minSize: 0.1, maxSize: evo ? 0.32 : 0.22, rise: 2 }));
      else if (def.look.plan === 'ghost') this.flames.push(fx.stream(tip, { colors: cols, rate: evo ? 40 : 25, capacity: 50, radius: 0.25, minSize: 0.25, maxSize: 0.55, minLife: 0.4, maxLife: 0.9, rise: -0.3, power: 0.1 }));
      else if (def.look.plan === 'snail') this.flames.push(fx.stream(tip, { colors: cols, rate: evo ? 30 : 12, capacity: 30, radius: 0.05, minSize: 0.06, maxSize: 0.16, minLife: 0.1, maxLife: 0.25, rise: 0, power: 1 }));
      else if (evo) this.flames.push(fx.stream(tip, { colors: cols, rate: 10, capacity: 20, radius: 0.08, minSize: 0.08, maxSize: 0.18, minLife: 0.3, maxLife: 0.6, rise: 0.5, power: 0.2 }));
    }
    this.applyCopyLook();
  }

  // Welle 3: Eisdouble (durchscheinend eisblau) und Schattenabbild (dunkel-violett, halb durchsichtig)
  applyCopyLook() {
    const look = this.e.copyLook;
    if (!look) return;
    const B = BJ();
    const tint = look === 'ice' ? new B.Color3(0.55, 0.85, 1) : new B.Color3(0.35, 0.15, 0.55);
    for (const m of this.root.getChildMeshes()) {
      if (!m.material || m.material.metadata?.copyTint) continue;
      const mat = m.material.clone((m.material.name || 'm') + '_copy');
      mat.metadata = { ...(m.material.metadata || {}), copyTint: true, noGlow: true };
      mat.alpha = look === 'ice' ? 0.72 : 0.55;
      if (mat.emissiveColor) mat.emissiveColor = tint.scale(look === 'ice' ? 0.55 : 0.4);
      if (mat.diffuseColor) mat.diffuseColor = mat.diffuseColor.multiply(tint);
      m.material = mat;
    }
  }

  // ---------- Bild-Figur (08.12.): das Konzeptbild als aufrechte Karte, die immer zur Kamera schaut ----------
  buildSprite(stageIdx) {
    const B = BJ();
    const def = this.e.def;
    const [pw, ph, face, sx, sy, sheet] = SPRITE_META[`${def.id}_${stageIdx}`];
    const aspect = pw / ph;
    const size = (def.look.plan === 'golem' ? 2.5 : 2.3) * (def.look.spriteSize || 1);
    const h = size / Math.sqrt(aspect), w = h * aspect;
    const flyer = def.look.plan === 'bird' || def.look.plan === 'ghost' || def.movement === 'fly' || def.movement === 'hover';
    const root = new B.TransformNode('spr' + this.e.id, this.scene);
    root.parent = this.root;
    const holder = new B.TransformNode('sprH' + this.e.id, this.scene); // wackelt, hüpft, staucht
    holder.parent = root;
    holder.billboardMode = 7; // schaut immer zur Kamera
    // Bildkarte als feines Gitter (7 × 9 Punkte): so kann sich das Bild weich biegen (Beine, Atmen, Flügel) statt nur zu rutschen
    const NX = 7, NY = 9, pos = [], uvs = [], ind = [], base = [];
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const u = i / (NX - 1), v = j / (NY - 1);
      pos.push((u - 0.5) * w, v * h, 0); base.push(u, v); uvs.push(u, v);
    }
    for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i, b = a + NX; ind.push(a, a + 1, b, a + 1, b + 1, b); }
    const plane = new B.Mesh('sprite' + this.e.id, this.scene);
    const vd = new B.VertexData();
    vd.positions = pos; vd.indices = ind; vd.uvs = uvs; vd.normals = [];
    B.VertexData.ComputeNormals(pos, ind, vd.normals);
    vd.applyToMesh(plane, true);
    plane.parent = holder;
    plane.isPickable = false;
    const key = 'sprMat' + def.id + '_' + stageIdx;
    const cache = (this.ctx._sprMats ||= {});
    let mat = cache[key];
    if (!mat || mat._disposed) {
      const tex = new B.Texture(`img/sprites/bilder-${sheet}.webp`, this.scene, false, true, B.Texture.TRILINEAR_SAMPLINGMODE); // Sammelbild (10 Kreaturen × 4 Stufen)
      tex.hasAlpha = true;
      tex.wrapU = tex.wrapV = 0; // CLAMP
      tex.uScale = pw / SPRITE_SHEET.w; tex.uOffset = sx / SPRITE_SHEET.w;
      tex.vScale = ph / SPRITE_SHEET.h; tex.vOffset = 1 - (sy + ph) / SPRITE_SHEET.h;
      mat = new B.StandardMaterial(key, this.scene);
      mat.diffuseTexture = tex; mat.emissiveTexture = tex;
      mat.useAlphaFromDiffuseTexture = true;
      mat.disableLighting = true;
      mat.backFaceCulling = false;
      mat.emissiveColor = new B.Color3(1, 1, 1);
      mat.metadata = { noGlow: true, sprite: true };
      cache[key] = mat;
    }
    // je Figur eine eigene Kopie, damit Aufleuchten bei Treffern nur diese betrifft
    const own = mat.clone(key + '_' + this.e.id);
    own.metadata = { noGlow: true, sprite: true };
    plane.material = own;
    const tint = { schatten: [0.55, 0.45, 0.8], gold: [1.15, 1.0, 0.55], kristall: [0.75, 1.0, 1.2], meister: [0.95, 0.72, 1.25] }[this.e.variant]; // Farbvariante aus dem Kristall-Shop
    if (tint) own.emissiveColor = new B.Color3(...tint);
    this.model = { root, meshes: [plane], mats: { body: own }, sprite: { holder, plane, face: face || 1, flip: 1, flyer, h, w, base, pos: new Float32Array(pos), quad: !flyer && def.look.plan !== 'golem' && def.movement !== 'slither' } };
    this.height = h;
    this.animator = new SpriteAnimator(this.model.sprite, flyer);
    this.root.scaling.setAll(def.stages[stageIdx].scale);
    if (this.emitter) this.emitter.position.y = h * 0.45;
  }

  async loadGlb(url, stageIdx) {
    // Echte Modelle: GLB-Datei mit Animationen (idle, run, attack, cast, hit, death, evolve)
    const B = BJ();
    await ensureGltfLoader();
    const res = await B.SceneLoader.ImportMeshAsync('', '', url, this.scene);
    const top = res.meshes[0];
    top.parent = this.root;
    this.model = { meshes: res.meshes, root: top };
    if (this.e.variant) applyVariant(res.meshes, this.e.variant);
    this.animator = new GlbAnimator(res.animationGroups);
    this.root.scaling.setAll(this.e.def.stages[stageIdx].scale);
    for (const m of res.meshes) this.ctx.shadowGen?.addShadowCaster(m, false);
  }

  disposeModel() {
    for (const f of this.flames) this.ctx.effects.retire(f, 0.5);
    this.flames = [];
    if (!this.model) return;
    const sg = this.ctx.shadowGen;
    for (const m of this.model.meshes) { sg?.removeShadowCaster(m, false); }
    if (this.model.mats) Object.values(this.model.mats).forEach((m) => m.dispose(false, !this.model.sprite && !m.metadata?.mix)); // Bild-Figur: Bild bleibt im Speicher (geteilt)
    if (this.model.sprite) for (const m of this.model.meshes) m.dispose();
    this.model.root.dispose(false, false);
    if (this.model.skeleton) this.model.skeleton.dispose();
    this.model = null;
  }

  flash() { this.flashT = 0.16; this.punchT = 0.14; } // 08.12.: dazu kurzes „Zusammenzucken“ (Treffer-Gefühl)

  setBurning(on) {
    if (on && !this.burnFx) {
      this.burnFx = this.ctx.effects.stream(this.emitter, { rate: 40, capacity: 60, radius: 0.35, minSize: 0.15, maxSize: 0.35, rise: 2.5 });
    } else if (!on && this.burnFx) {
      this.ctx.effects.retire(this.burnFx, 0.6);
      this.burnFx = null;
    }
  }

  setShield(on, parry) {
    const B = BJ();
    if (on && !this.shield) {
      this.shield = B.MeshBuilder.CreateSphere('shield', { diameter: 1.9, segments: 16 }, this.scene);
      this.shield.parent = this.root;
      const hgt = this.height || 1.5;
      this.shield.position.y = hgt * 0.38;
      this.shield.scaling.setAll(Math.max(1, hgt / 1.6));
      this.shield.isPickable = false;
      const m = this.ctx.effects.glowMat('shieldMat', '#9fd8ff', 0.28);
      m.emissiveFresnelParameters = new B.FresnelParameters({ leftColor: B.Color3.White(), rightColor: new B.Color3(0.2, 0.5, 0.9), bias: 0.2, power: 2 });
      this.shield.material = m;
    } else if (!on && this.shield) {
      this.shield.material.dispose();
      this.shield.dispose();
      this.shield = null;
    }
    if (this.shield) this.shield.material.alpha = parry ? 0.5 : 0.25;
  }

  update(dt, alpha) {
    const e = this.e;
    const x = e.px + (e.x - e.px) * alpha;
    const z = e.pz + (e.z - e.pz) * alpha;
    this.root.position.x = x;
    this.root.position.z = z;
    this.root.position.y = e.jumpH || 0; // Sprungplattform: Flugbogen
    // Drehung weich angleichen
    const want = Math.PI / 2 - e.facing;
    let d = want - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 14);
    const spr = this.model?.sprite;
    if (spr) { // Bild-Figur: nicht drehen, sondern je nach Blickrichtung spiegeln (rechts/links auf dem Bildschirm)
      this.root.rotation.y = 0;
      const cam = this.scene.activeCamera;
      const r = cam ? cam.getDirection(BJ().Vector3.Right()) : { x: 1, z: 0 };
      const dot = Math.cos(e.facing) * r.x + Math.sin(e.facing) * r.z;
      if (Math.abs(dot) > 0.25) spr.flip = (dot > 0 ? 1 : -1) * spr.face;
      spr.plane.scaling.x += (spr.flip - spr.plane.scaling.x) * Math.min(1, dt * 18);
    } else this.root.rotation.y = this.yaw;

    if (this.animator) {
      this.animator.set('turn', dt > 0 ? (d * Math.min(1, dt * 14)) / dt : 0); // Drehgeschwindigkeit → Neigen in Kurven
      this.animator.set('block', e.blockT > 0);
      this.animator.set('stun', e.status.stun > 0);
      this.animator.update(dt, e.moving, e.stats.speed / 5);
    }

    // kurzes Aufleuchten bei Treffern
    if (this.model && this.model.mats) {
      this.flashT = Math.max(0, this.flashT - dt);
      const f = this.flashT / 0.16;
      const bm = this.model.mats.body;
      if (bm.metadata?.vcol) {
        // Farben liegen auf der Form → ganze Figur kurz aufhellen
        const v = 1 + f * 1.6;
        bm.diffuseColor.set(v, v, v);
      } else {
        if (!bm._baseEm) bm._baseEm = bm.emissiveColor.clone();
        bm.emissiveColor.copyFrom(bm._baseEm).addInPlace(new (BJ().Color3)(f * 0.9, f * 0.9, f * 0.9));
      }
    }

    // Treffer: Figur wird kurz gestaucht und federt zurück
    if (this.model?.root) {
      if (this._pm !== this.model) { this._pm = this.model; this._rb = this.model.root.scaling.clone(); }
      const p = this.punchT > 0 ? Math.sin((1 - this.punchT / 0.14) * Math.PI) : 0;
      this.punchT = Math.max(0, (this.punchT || 0) - dt);
      this.model.root.scaling.set(this._rb.x * (1 + 0.1 * p), this._rb.y * (1 - 0.09 * p), this._rb.z * (1 + 0.1 * p));
    }

    // Unverwundbar (Ausweichen/Wiederbelebung): leicht durchsichtig blinken
    const ghost = e.invulT > 0 && !e.dead;
    let vis = ghost ? 0.55 + Math.sin(performance.now() / 50) * 0.2 : 1;
    if (e.brush >= 0 && !e.dead) vis = Math.min(vis, 0.55); // steht im Gebüsch
    if (spr) vis *= this.animator?.fade ?? 1; // Bild-Figur verblasst beim Besiegtwerden
    if (this.model && this._vis !== vis) {
      this._vis = vis;
      for (const m of this.model.meshes) m.visibility = vis;
    }
    this.setBurning(e.status.burn > 0 && !e.dead);
    this.setShield(e.blockT > 0 && !e.dead, e.parryT > 0);
    if (this.dust) this.dust.emitRate = e.moving && !e.dead && !this._hidden ? 16 * (this.ctx.effects.particleScale || 1) : 0;
    if (this.blob) this.blob.setEnabled(!e.dead);
    if (this.ring) this.ring.setEnabled(!e.dead);
  }

  dispose() {
    this.disposeModel();
    this.setBurning(false);
    this.setShield(false);
    if (this.dust) { this.ctx.effects.retire(this.dust, 0.8); this.dust = null; }
    this.root.dispose();
  }
}

// Farbvarianten: die Vertex-Farben der Figur umfärben (Helligkeit bleibt, Farbton ändert sich)
const VARIANT_FN = {
  schatten: (r, g, b, l) => [l * 0.42 + 0.1, l * 0.3 + 0.05, l * 0.55 + 0.14],
  gold: (r, g, b, l) => [Math.min(1, l * 1.25 + 0.08), Math.min(1, l * 0.98 + 0.04), l * 0.42],
  kristall: (r, g, b, l) => [l * 0.62 + 0.12, Math.min(1, l * 0.9 + 0.12), Math.min(1, l * 1.1 + 0.18)],
  meister: (r, g, b) => [b * 0.9 + 0.05, r * 0.85 + 0.08, g * 0.95 + 0.1], // Farben vertauscht + Leuchten
};
export function applyVariant(meshes, variant) {
  const fn = VARIANT_FN[variant];
  if (!fn) return;
  for (const m of meshes) {
    const col = m.getVerticesData && m.getVerticesData('color');
    if (col) {
      for (let i = 0; i < col.length; i += 4) {
        const r = col[i], g = col[i + 1], b = col[i + 2], l = 0.3 * r + 0.59 * g + 0.11 * b;
        const [nr, ng, nb] = fn(r, g, b, l);
        col[i] = nr; col[i + 1] = ng; col[i + 2] = nb;
      }
      m.setVerticesData('color', col);
    } else if (m.material && 'albedoColor' in m.material) {
      // echtes GLB-Modell: Grundfarbe des Materials tönen
      const c = m.material.albedoColor, l = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
      const [nr, ng, nb] = fn(c.r, c.g, c.b, l);
      m.material = m.material.clone(m.material.name + '_' + variant);
      m.material.albedoColor.set(nr, ng, nb);
    }
  }
}

// Bewegung der Bild-Figuren: Atmen, Hüpfen beim Laufen, Ausholen beim Angriff, Wackeln bei Treffern, Verblassen beim Tod
class SpriteAnimator {
  constructor(s, flyer) { this.s = s; this.flyer = flyer; this.t = Math.random() * 10; this.ph = Math.random() * 6; this.action = null; this.actionT = 0; this.dead = false; this.deadT = 0; this.fade = 1; this.flags = {}; this.moveAmt = 0; this.y = 0; }
  play(name) {
    if (name === 'death') { this.dead = true; this.deadT = 0; return; }
    if (name === 'idle') { this.dead = false; this.fade = 1; this.action = null; return; }
    if (this.dead) return;
    if (name === 'attack' || name === 'cast' || name === 'hit' || name === 'evolve') { this.action = name; this.actionT = 0; }
  }
  set(flag, v) { this.flags[flag] = v; }
  // 08.12. (Nutzer: „bewegen sich nicht mehr flüssig“): weiche Wellen statt harter Hüpfer, das Bild selbst biegt sich
  update(dt, moving, speed = 1) {
    const s = this.s, H = s.holder;
    dt = Math.min(dt, 0.05);
    this.t += dt;
    this.moveAmt += ((moving ? 1 : 0) - this.moveAmt) * Math.min(1, dt * 6); // sanft anlaufen und abbremsen
    const m = this.moveAmt;
    this.ph += dt * (5.5 + 2.5 * speed) * (0.35 + 0.65 * m);                  // Schrittfolge läuft weich weiter
    if (this.dead) {
      this.deadT += dt;
      const k = Math.min(1, this.deadT / 0.7), e = k * k * (3 - 2 * k);
      this.fade = 1 - e; H.position.y = -0.25 * e; H.scaling.set(1 + 0.12 * e, 1 - 0.3 * e, 1);
      this.bend(0, 0, 0, 0);
      return;
    }
    this.fade = 1;
    const ph = this.ph, sn = Math.sin(ph), c2 = (1 - Math.cos(ph * 2)) / 2; // c2: weicher Doppel-Schritt (0…1)
    let y = this.flyer ? 0.35 + Math.sin(this.t * 2.1) * 0.1 : c2 * 0.07 * m;
    let sx = 1, sy = 1 + Math.sin(this.t * 2.4) * 0.018 * (1 - m) - c2 * 0.03 * m; // Atmen bzw. leichtes Federn
    let lean = 0, shift = 0, legs = sn * 0.13 * m, flap = this.flyer ? Math.sin(this.t * (moving ? 9 : 5)) : 0;
    if (this.action) {
      this.actionT += dt;
      const T = this.action === 'hit' ? 0.28 : this.action === 'evolve' ? 0.8 : 0.36;
      const k = Math.min(1, this.actionT / T);
      if (k >= 1) this.action = null;
      else if (this.action === 'hit') { const p = Math.sin(k * Math.PI); shift = -p * 0.1; lean -= p * 0.06; sx *= 1 + 0.05 * p; sy *= 1 - 0.05 * p; }
      else if (this.action === 'evolve') { const p = Math.sin(k * Math.PI); sy *= 1 + 0.2 * p; sx *= 1 - 0.08 * p; y += 0.3 * p; }
      else { // Angriff/Zauber: weich ausholen, dann nach vorn schnellen und zurückfedern
        const p = k < 0.3 ? -Math.sin((k / 0.3) * Math.PI / 2) * 0.5 : Math.sin(((k - 0.3) / 0.7) * Math.PI);
        shift = p * 0.22; lean += p * 0.1; sx *= 1 + 0.06 * Math.max(0, p); sy *= 1 - 0.04 * Math.max(0, p);
      }
    }
    if (this.flags.stun) lean += Math.sin(this.t * 14) * 0.04;
    lean += m * 0.035 + Math.sin(this.t * 1.3) * 0.012; // beim Laufen leicht nach vorn geneigt, im Stand sanftes Wiegen
    // weich angleichen, damit nichts springt
    const a = Math.min(1, dt * 14);
    this.y += (y - this.y) * a;
    H.position.y = this.y;
    H.position.x += (shift * Math.sign(s.plane.scaling.x || 1) - H.position.x) * Math.min(1, dt * 20);
    H.scaling.set(sx, sy, 1);
    this.bend(lean * Math.sign(s.plane.scaling.x || 1), legs, flap, m);
  }
  // Gitter biegen: oben neigen, unten Beine abwechselnd vor/zurück, Flügelschlag, Atmen in der Mitte
  bend(lean, legs, flap, m) {
    const s = this.s, P = s.pos, B = s.base, w = s.w, h = s.h;
    if (!P) return;
    const dir = Math.sign(s.plane.scaling.x || 1);
    for (let k = 0, n = B.length / 2; k < n; k++) {
      const u = B[k * 2], v = B[k * 2 + 1];
      let x = (u - 0.5) * w, y = v * h;
      x += lean * h * v * v;                                                   // Neigung (oben mehr)
      if (s.quad) { const low = Math.max(0, 1 - v / 0.38); x += legs * w * 0.25 * low * low * (u < 0.5 ? 1 : -1) * dir; y -= Math.abs(legs) * h * 0.04 * low * m; } // Beine: vorne/hinten gegengleich
      else if (!s.flyer) x += legs * w * 0.12 * Math.max(0, 1 - v / 0.3) * (u < 0.5 ? 1 : -1);
      if (s.flyer) { const side = (u - 0.5) * 2; x *= 1 + flap * 0.05 * Math.abs(side); y += flap * h * 0.03 * Math.abs(side) * v; } // Flügel/Arme schwingen
      P[k * 3] = x; P[k * 3 + 1] = y;
    }
    s.plane.updateVerticesData('position', P, false, false);
  }
}
