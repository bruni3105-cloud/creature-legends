// Partikel und Lichteffekte: Feuer, Treffer, Druckwellen, Schild, Level-Aufstieg, Entwicklung.
import { ELEMENTS } from '../data/elements.js';
import { createElementFx, STYLE } from './element-fx.js';

const BJ = () => window.BABYLON;
const c3 = (hex) => BJ().Color3.FromHexString(hex);
const c4 = (hex, a = 1) => { const c = c3(hex); return new (BJ().Color4)(c.r, c.g, c.b, a); };

export function createEffects(scene) {
  const B = BJ();
  // Weiche runde Partikel-Textur (wird einmal erzeugt)
  // Kleine Bilder werden auf eine eigene Leinwand gemalt. Liefert das Gerät keine Leinwand mehr
  // (iPhone bei Speichermangel), wird ohne Bild weitergemacht statt abzustürzen.
  const smallTex = (name, paint) => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    if (g) paint(g);
    const t = new B.DynamicTexture(name, c, scene, false);
    t._ok = !!g;
    t.hasAlpha = true;
    t.dispose = () => {}; // gemeinsames Bild: darf nicht mit einem einzelnen Partikelsystem verschwinden
    try { t.update(); } catch (e) { /* egal */ }
    return t;
  };
  const paintParticle = (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.clearRect(0, 0, 64, 64); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  };
  let tex = smallTex('ptex', paintParticle);

  const fx = { scene, tex, particleScale: 1, temp: [], systems: [] };

  // Wiederverwendbare Materialien
  const glowMat = (name, hex, alpha = 1) => {
    const m = new B.StandardMaterial(name, scene);
    m.emissiveColor = c3(hex);
    m.diffuseColor = B.Color3.Black();
    m.specularColor = B.Color3.Black();
    m.disableLighting = true;
    m.alpha = alpha;
    m.backFaceCulling = false;
    return m;
  };
  fx.glowMat = glowMat;

  // ---------- Element-Look (Flamme, Tropfen, Blatt, Wind, Stein, Nebel, Blitz, Funkeln, Schnee, Stoß) ----------
  const elfx = createElementFx(B, scene);
  fx.elfx = elfx;
  const EL_BY_COLS = new Map(Object.entries(ELEMENTS).map(([k, v]) => [v.fx, k]));
  const elOf = (opts) => opts.element !== undefined ? opts.element : EL_BY_COLS.get(opts.colors);
  // Partikelsystem auf das Element umstellen; stream = Dauerquelle (Schweif), sonst Ausbruch
  function styleFor(ps, opts, stream) {
    const el = elOf(opts);
    const st = el && STYLE[el];
    const t = st && elfx.particle(el);
    if (!t) return;
    ps.particleTexture = t;
    if (st.blend === 'std') ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
    if (st.spin) { ps.minAngularSpeed = -st.spin; ps.maxAngularSpeed = st.spin; ps.minInitialRotation = 0; ps.maxInitialRotation = Math.PI * 2; }
    ps.minSize *= st.size; ps.maxSize *= st.size;
    if (st.life) { ps.minLifeTime *= st.life; ps.maxLifeTime *= st.life; }
    if (stream) ps.gravity.y = st.rise(opts.rise ?? 1.6);
    else if (opts.gravity === undefined && st.gravity !== undefined) ps.gravity.y = st.gravity;
  }

  // Dauerhafte Partikelquelle (z. B. Feuerschweif, Fackel)
  fx.stream = (emitter, opts = {}) => {
    const cols = opts.colors || ELEMENTS.F.fx;
    const ps = new B.ParticleSystem('stream', Math.round((opts.capacity || 80) * Math.max(0.4, fx.particleScale)), scene);
    ps.particleTexture = tex;
    ps.emitter = emitter;
    ps.createSphereEmitter(opts.radius ?? 0.08, 0.6);
    ps.color1 = c4(cols[2], 1);
    ps.color2 = c4(cols[1], 1);
    ps.colorDead = c4(cols[0], 0);
    ps.minSize = opts.minSize ?? 0.12; ps.maxSize = opts.maxSize ?? 0.3;
    ps.minLifeTime = opts.minLife ?? 0.18; ps.maxLifeTime = opts.maxLife ?? 0.4;
    ps.emitRate = (opts.rate ?? 60) * fx.particleScale;
    ps.minEmitPower = opts.power ?? 0.2; ps.maxEmitPower = (opts.power ?? 0.2) * 2;
    ps.gravity = new B.Vector3(0, opts.rise ?? 1.6, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    styleFor(ps, opts, true);
    ps.updateSpeed = 0.016;
    ps.start();
    return ps;
  };

  // Staub, der beim Laufen von den Füßen aufwirbelt (normale statt leuchtende Mischung)
  fx.dust = (emitter) => {
    const ps = new B.ParticleSystem('dust', 40, scene);
    ps.particleTexture = tex;
    ps.emitter = emitter;
    ps.createSphereEmitter(0.25, 0.4);
    ps.color1 = new B.Color4(0.78, 0.68, 0.52, 0.42);
    ps.color2 = new B.Color4(0.66, 0.6, 0.48, 0.32);
    ps.colorDead = new B.Color4(0.6, 0.55, 0.45, 0);
    ps.minSize = 0.18; ps.maxSize = 0.42;
    ps.minLifeTime = 0.35; ps.maxLifeTime = 0.75;
    ps.minEmitPower = 0.2; ps.maxEmitPower = 0.5;
    ps.gravity = new B.Vector3(0, 0.35, 0);
    ps.addSizeGradient(0, 0.5); ps.addSizeGradient(1, 1.4);
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD;
    ps.emitRate = 0;
    ps.updateSpeed = 0.016;
    ps.start();
    return ps;
  };

  // Weicher Kontaktschatten unter jeder Figur (damit sie auf dem Boden „stehen“)
  const paintBlob = (bc) => {
    const bg = bc.createRadialGradient(32, 32, 0, 32, 32, 32);
    bg.addColorStop(0, 'rgba(0,0,0,0.62)'); bg.addColorStop(0.5, 'rgba(0,0,0,0.38)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
    bc.clearRect(0, 0, 64, 64); bc.fillStyle = bg; bc.fillRect(0, 0, 64, 64);
  };
  let blobTex = smallTex('blobTex', paintBlob);
  const blobMat = new B.StandardMaterial('blobMat', scene);
  blobMat.diffuseColor = B.Color3.Black();
  blobMat.specularColor = B.Color3.Black();
  blobMat.disableLighting = true;
  blobMat.opacityTexture = blobTex;
  if (!blobTex._ok) blobMat.alpha = 0; // ohne Bild lieber gar kein Schatten als ein schwarzes Viereck
  // Nach einem Grafik-Neustart des Geräts die kleinen Effekt-Bilder neu anlegen
  fx.repaint = () => {
    elfx.reset();
    tex = smallTex('ptex', paintParticle); fx.tex = tex;
    blobTex = smallTex('blobTex', paintBlob); blobMat.opacityTexture = blobTex; blobMat.alpha = blobTex._ok ? 1 : 0;
  };
  blobMat.zOffset = -1;
  fx.blob = (parent, radius) => {
    const m = B.MeshBuilder.CreateGround('blob', { width: radius * 2, height: radius * 2 }, scene);
    m.parent = parent;
    m.position.y = 0.035;
    m.material = blobMat;
    m.isPickable = false;
    return m;
  };

  // Einmaliger Partikel-Ausbruch
  const PHONE = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  fx.burst = (pos, opts = {}) => {
    // Obergrenze: im großen Getümmel nicht unendlich viele Partikel-Systeme gleichzeitig (iPhone-Grafikspeicher)
    if (scene.particleSystems.length > (PHONE ? 45 : 110) * Math.max(0.5, fx.particleScale)) return;
    const cols = opts.colors || ELEMENTS.F.fx;
    const n = Math.max(4, Math.round((opts.count || 24) * fx.particleScale));
    const ps = new B.ParticleSystem('burst', n, scene);
    ps.particleTexture = tex;
    ps.emitter = pos.clone ? pos.clone() : new B.Vector3(pos.x, pos.y, pos.z);
    ps.createSphereEmitter(opts.radius ?? 0.2, 1);
    ps.color1 = c4(cols[2], 1);
    ps.color2 = c4(cols[1], 1);
    ps.colorDead = c4(cols[0], 0);
    ps.minSize = opts.minSize ?? 0.12; ps.maxSize = opts.maxSize ?? 0.35;
    ps.minLifeTime = opts.minLife ?? 0.25; ps.maxLifeTime = opts.maxLife ?? 0.6;
    ps.minEmitPower = opts.power ?? 2; ps.maxEmitPower = (opts.power ?? 2) * 2;
    ps.gravity = new B.Vector3(0, opts.gravity ?? -2, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    styleFor(ps, opts, false);
    ps.manualEmitCount = n;
    ps.updateSpeed = 0.016;
    ps.start();
    // Achtung: dispose(false), sonst würde die gemeinsame Textur mit gelöscht
    fx.systems.push({ ps, left: (opts.maxLife ?? 0.6) + 0.4 });
  };

  // Partikelquelle ausklingen lassen und danach entfernen
  fx.retire = (ps, after = 0.6) => {
    if (!ps) return;
    ps.stop();
    // Vom Körper lösen: Wird der Körper gelöscht, würde er sonst das Partikelsystem (samt gemeinsamem Bild) mitlöschen
    try { if (ps.emitter && ps.emitter.getAbsolutePosition) ps.emitter = ps.emitter.getAbsolutePosition().clone(); } catch (e) { /* egal */ }
    fx.systems.push({ ps, left: after });
  };

  // Ring, der sich ausbreitet (Druckwelle, Level-Aufstieg)
  fx.ring = (x, z, opts = {}) => {
    const m = B.MeshBuilder.CreateTorus('ring', { diameter: 2, thickness: opts.thickness ?? 0.12, tessellation: 48 }, scene);
    m.position.set(x, opts.y ?? 0.08, z);
    m.isPickable = false;
    m.material = glowMat('ringMat', opts.color || '#ffaa33', 0.9);
    fx.temp.push({ mesh: m, t: 0, dur: opts.dur ?? 0.45, from: opts.from ?? 0.3, to: opts.to ?? 3, rise: opts.rise ?? 0 });
  };

  // Lichtsäule bei der Entwicklung
  fx.beam = (x, z, hex) => {
    const m = B.MeshBuilder.CreateCylinder('beam', { height: 10, diameterTop: 2.8, diameterBottom: 1.6, tessellation: 24, cap: B.Mesh.NO_CAP }, scene);
    m.position.set(x, 5, z);
    m.isPickable = false;
    m.material = glowMat('beamMat', hex || '#ffd27a', 0.55);
    fx.temp.push({ mesh: m, t: 0, dur: 1.6, beam: true });
  };

  // Bodenmarkierung (Brandspur, Vorwarnung)
  fx.decal = (x, z, r, hex, alpha = 0.45, el = null) => {
    const m = B.MeshBuilder.CreateDisc('decal', { radius: r, tessellation: 40 }, scene);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, 0.04, z);
    m.isPickable = false;
    m.material = glowMat('decalMat', hex, alpha);
    const t = el && elfx.decal(el); // Element-Muster (Flammenkranz, Wellen, Blätter, Wirbel …)
    if (t) { m.material.opacityTexture = t; m.material.alpha = Math.min(1, alpha * 1.8); m.rotation.y = Math.random() * Math.PI * 2; }
    return m;
  };

  // Kurz aufblitzende Form, die ausblendet (z. B. Kegel, Welle, Stachel, Blitz)
  fx.flash = (mesh, opts = {}) => {
    mesh.isPickable = false;
    fx.temp.push({ mesh, t: 0, dur: opts.dur ?? 0.35, alpha: mesh.material.alpha, flash: true, grow: opts.grow, move: opts.move, rise: opts.rise || 0, sink: opts.sink, hold: opts.hold || 0 });
  };

  // Kegel-Fläche (z. B. Atem, Windbogen)
  fx.cone = (x, z, dir, len, half, hex, alpha = 0.45) => {
    const arc = Math.min(1, (2 * half) / (Math.PI * 2));
    const m = B.MeshBuilder.CreateDisc('cone', { radius: len, tessellation: 40, arc }, scene);
    m.rotation.x = Math.PI / 2;
    m.bakeCurrentTransformIntoVertices();
    // Scheibe beginnt bei Winkel 0 (+x) und läuft gegen den Uhrzeigersinn → mittig auf die Blickrichtung drehen
    m.rotation.y = half - dir;
    m.position.set(x, 0.12, z);
    m.material = glowMat('coneMat', hex, alpha);
    fx.flash(m, { dur: 0.35 });
  };

  // Stachel, der aus dem Boden schießt (Koralle, Eis, Wurzel, Fels)
  fx.spike = (x, z, r, hex, opts = {}) => {
    const h = opts.height ?? 1.4;
    const m = B.MeshBuilder.CreateCylinder('spike', { height: h, diameterTop: 0, diameterBottom: r * 1.6, tessellation: 6 }, scene);
    m.position.set(x, -h / 2, z);
    m.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * 3, (Math.random() - 0.5) * 0.4);
    m.material = glowMat('spikeMat', hex, 0.95);
    m.material.disableLighting = false;
    m.material.diffuseColor = c3(hex);
    m.material.emissiveColor = c3(hex).scale(0.35);
    fx.flash(m, { dur: opts.dur ?? 0.7, rise: h, hold: opts.hold ?? 0.35, sink: true });
    return m;
  };

  // ---------- 09.12.: Effekte nach Art der Attacke, im Look des Elements (Wunsch des Nutzers, Vorbild LoL) ----------
  // Fläche: Element-Partikel steigen am Rand des Kreises auf (Flammenkranz, Wasserspritzer, Blätter, Eissplitter, Funken …)
  fx.blastEdge = (x, z, r, opts = {}) => {
    if (scene.particleSystems.length > (PHONE ? 45 : 110) * Math.max(0.5, fx.particleScale)) return;
    const cols = opts.colors || ELEMENTS.F.fx;
    const n = Math.max(10, Math.round(Math.min(140, 26 * r) * fx.particleScale));
    const ps = new B.ParticleSystem('edge', n, scene);
    ps.particleTexture = tex;
    ps.emitter = new B.Vector3(x, 0.15, z);
    const box = ps.createPointEmitter(new B.Vector3(-0.3, 1, -0.3), new B.Vector3(0.3, 1.6, 0.3));
    ps.startPositionFunction = (wm, pos) => { const a = Math.random() * Math.PI * 2, rr = r * (0.88 + Math.random() * 0.16); pos.set(x + Math.cos(a) * rr, 0.15, z + Math.sin(a) * rr); };
    ps.color1 = c4(cols[2], 1); ps.color2 = c4(cols[1], 1); ps.colorDead = c4(cols[0], 0);
    ps.minSize = 0.3; ps.maxSize = 0.65; ps.minLifeTime = 0.45; ps.maxLifeTime = 0.85;
    ps.minEmitPower = 1.6; ps.maxEmitPower = 3.2;
    ps.gravity = new B.Vector3(0, 1.5, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_ADD;
    styleFor(ps, { ...opts, gravity: opts.gravity }, false);
    ps.manualEmitCount = Math.round(n * 0.45); ps.emitRate = n * 0.55 / 0.4; ps.targetStopDuration = 0.4; ps.disposeOnStop = false;
    ps.updateSpeed = 0.016; ps.start();
    fx.systems.push({ ps, left: 1.5 });
    void box;
  };
  // Fläche: heller Lichtblitz in der Mitte (kurze, breite Säule)
  fx.pillar = (x, z, r, hex) => {
    const m = B.MeshBuilder.CreateCylinder('pillar', { height: 3.2, diameterTop: r * 0.9, diameterBottom: r * 1.3, tessellation: 20, cap: B.Mesh.NO_CAP }, scene);
    m.position.set(x, 1.6, z); m.material = glowMat('pillarMat', hex, 0.3); m.material.backFaceCulling = false;
    for (const l of scene.effectLayers || []) l.addExcludedMesh?.(m); // nicht überstrahlen
    fx.flash(m, { dur: 0.25, grow: 0.25 });
  };
  // Nahkampf: sichelförmiger Hieb in der Elementfarbe
  fx.slash = (x, z, dir, hex, opts = {}) => {
    const R = opts.r ?? 1.1, span = opts.span ?? 1.9, y = opts.y ?? 0.8, n = 14;
    const path = [];
    for (let i = 0; i <= n; i++) { const a = dir - span / 2 + (span * i) / n; path.push(new B.Vector3(x + Math.cos(a) * R, y + (i / n - 0.5) * (opts.tilt ?? 0.5), z + Math.sin(a) * R)); }
    const m = B.MeshBuilder.CreateTube('slash', { path, radiusFunction: (i) => 0.02 + Math.sin((i / n) * Math.PI) * (opts.thick ?? 0.13), tessellation: 6, updatable: false }, scene);
    m.material = glowMat('slashMat', hex, 0.95);
    fx.flash(m, { dur: opts.dur ?? 0.2, grow: 0.15 });
  };
  // Bewegung / Geschoss: leuchtende Spur hinter einem Körper
  fx.trail = (node, hex, opts = {}) => {
    try {
      node.computeWorldMatrix?.(true); // Lage aktuell, sonst beginnt die Spur am alten Ort
      const t = new B.TrailMesh('trail', node, scene, opts.width ?? 0.5, opts.length ?? 18, true);
      const m = glowMat('trailMat', hex, opts.alpha ?? 0.55); m.backFaceCulling = false;
      t.material = m; t.isPickable = false;
      if (opts.noGlow) for (const l of scene.effectLayers || []) l.addExcludedMesh?.(t);
      return t;
    } catch (e) { return null; }
  };
  fx.dropTrail = (t, after = 0.3) => { // Spur bleibt kurz stehen und blendet aus
    if (!t) return;
    try { t.stop(); } catch (e) { /* ältere Version */ }
    fx.temp.push({ mesh: t, t: 0, dur: after, flash: true, alpha: t.material.alpha });
  };
  // Schutz: Blase mit hellem Rand und durchsichtiger Mitte (man sieht die Kreatur darin)
  fx.bubbleMat = (hex) => {
    // Babylon-Fresnel: „left“ = Mitte (Blick frontal), „right“ = Rand; die Deckkraft wird zu alpha addiert
    const m = new B.StandardMaterial('bubbleMat', scene);
    const c = c3(hex);
    m.diffuseColor = B.Color3.Black(); m.specularColor = B.Color3.Black(); m.disableLighting = true;
    m.emissiveColor = B.Color3.White(); // wird mit den Fresnel-Farben multipliziert
    m.emissiveFresnelParameters = new B.FresnelParameters({ leftColor: c.scale(0.7), rightColor: B.Color3.Lerp(c, B.Color3.White(), 0.6), bias: 0, power: 2 });
    m.opacityFresnelParameters = new B.FresnelParameters({ leftColor: new B.Color3(0.05, 0.05, 0.05), rightColor: B.Color3.White(), bias: 0, power: 2.4 });
    m.alpha = 0.001;
    return m;
  };

  // Glutkrater-Lavaregen: glühender Brocken fällt schräg vom Himmel auf (x, z)
  let rockMat = null;
  fx.meteor = (x, z, dur) => {
    if (!rockMat) { rockMat = glowMat('meteorMat', '#ff7a1a', 1); rockMat.dispose = () => {}; } // gemeinsam, wird nie gelöscht
    const m = B.MeshBuilder.CreateIcoSphere('meteor', { radius: 0.55, subdivisions: 1 }, scene);
    m.material = rockMat; m.isPickable = false;
    const sx = x - 6, sz = z + 4, sy = 18;
    m.position.set(sx, sy, sz);
    const trail = fx.stream(m, { colors: ['#3a0a04', '#ff5a0a', '#ffc04a'], rate: 50, radius: 0.3, rise: 0.4, minSize: 0.25, maxSize: 0.55, maxLife: 0.45, element: 'F' });
    fx.temp.push({ mesh: m, t: 0, dur, fall: { sx, sy, sz, x, z }, trail });
  };

  fx.update = (dt) => {
    fx.systems = fx.systems.filter((o) => {
      o.left -= dt;
      if (o.left <= 0) { o.ps.dispose(false); return false; }
      return true;
    });
    fx.temp = fx.temp.filter((o) => {
      o.t += dt;
      const p = Math.min(1, o.t / o.dur);
      if (o.fall) { // Lavabrocken: beschleunigt fallen, am Boden verschwinden (Einschlag zeigt das Ereignis)
        const f = o.fall, q = p * p;
        o.mesh.position.set(f.sx + (f.x - f.sx) * q, f.sy * (1 - q) + 0.4 * q, f.sz + (f.z - f.sz) * q);
        o.mesh.rotation.x += dt * 4; o.mesh.rotation.z += dt * 3;
        if (p >= 1) { fx.retire(o.trail, 0.5); o.mesh.dispose(); return false; }
        return true;
      }
      if (o.flash) {
        if (o.rise) { // Stachel: schnell hoch, kurz halten, wieder versinken
          const up = Math.min(1, o.t / 0.12);
          const down = o.sink && o.t > o.dur - 0.25 ? (o.t - (o.dur - 0.25)) / 0.25 : 0;
          o.mesh.position.y = -o.rise / 2 + o.rise * 0.92 * (up - down);
        } else {
          o.mesh.material.alpha = o.alpha * (1 - p);
          if (o.grow) o.mesh.scaling.setAll(1 + o.grow * p);
          if (o.move) { o.mesh.position.x += o.move.x * dt; o.mesh.position.z += o.move.z * dt; }
        }
        if (p >= 1) { o.mesh.material.dispose(); o.mesh.dispose(); return false; }
        return true;
      }
      if (o.beam) {
        o.mesh.scaling.x = o.mesh.scaling.z = 1 - p * 0.7;
        o.mesh.material.alpha = 0.55 * (1 - p);
      } else {
        const s = o.from + (o.to - o.from) * (1 - Math.pow(1 - p, 3));
        o.mesh.scaling.set(s, 1, s);
        o.mesh.position.y += o.rise * dt;
        o.mesh.material.alpha = 0.9 * (1 - p);
      }
      if (p >= 1) { o.mesh.material.dispose(); o.mesh.dispose(); return false; }
      return true;
    });
  };

  return fx;
}
