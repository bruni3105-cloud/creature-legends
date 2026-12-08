// Darstellung von Lane-Einheiten: Minions (laufen, greifen an), Türme und Nexus (Kristall schwebt,
// zerbricht beim Zerstören). Gleiche Bedienung wie CreatureView, damit world-view beide gleich behandelt.
import { ProceduralAnimator } from './animator.js';
import { buildUnitBody } from './bodies.js';

const BJ = () => window.BABYLON;

export class UnitView {
  constructor(scene, ctx, e) {
    this.scene = scene;
    this.ctx = ctx;
    this.e = e;
    this.root = new (BJ().TransformNode)('unit' + e.id, scene);
    this.model = buildUnitBody(scene, e.kind, e.team, e.kind + e.id);
    this.model.root.parent = this.root;
    this.height = this.model.height;
    if (e.kind === 'super') { this.model.root.scaling.setAll(1.55); this.height *= 1.55; } // Super-Minion: groß
    this.static = this.model.gait === 'static';
    this.animator = this.static ? null : new ProceduralAnimator(this.model);
    this.yaw = Math.PI / 2 - e.facing;
    this.t = Math.random() * 6;
    this.flashT = 0;
    this.deadT = -1;
    this.root.position.set(e.x, 0, e.z);
    for (const m of this.model.meshes) {
      m.receiveShadows = this.static;
      if (this.static && ctx.shadowGen) ctx.shadowGen.addShadowCaster(m, false);
    }
    if (!this.static) this.blob = ctx.effects.blob?.(this.root, e.kind === 'super' ? 0.7 : 0.45) || null;
    this.glow0 = this.model.mats.glow?.emissiveColor?.clone?.() || null;
    // Leuchten am Kristall von Turm und Nexus
    if (this.static && this.model.tips[0]) {
      const cols = e.team === 'blue' ? ['#2a5ad8', '#7fb8ff', '#e8f4ff'] : ['#d83a2a', '#ff8a7a', '#fff0e8'];
      this.spark = ctx.effects.stream(this.model.tips[0], { colors: cols, rate: e.kind === 'nexus' ? 16 : 8, capacity: 30, radius: e.kind === 'nexus' ? 0.9 : 0.4, minSize: 0.08, maxSize: 0.2, minLife: 0.8, maxLife: 1.6, rise: 0.6, power: 0.1 });
    }
  }

  flash() { this.flashT = 0.12; }

  // Turm feuert: Kristall leuchtet kurz auf
  pulse() { this.pulseT = 0.25; }

  update(dt, alpha) {
    const e = this.e, m = this.model;
    this.t += dt;
    const x = e.px + (e.x - e.px) * alpha, z = e.pz + (e.z - e.pz) * alpha;
    this.root.position.x = x; this.root.position.z = z;
    if (!this.static) {
      const target = Math.PI / 2 - e.facing;
      let d = target - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 10);
      this.root.rotation.y = this.yaw;
      this.animator.update(dt, e.moving, 1);
    } else if (m.crystal) {
      // schwebender, drehender Kristall
      const p = this.pulseT > 0 ? (this.pulseT -= dt, 1 + this.pulseT * 2) : 1;
      if (this.deadT < 0) {
        m.crystal.position.y = (e.kind === 'nexus' ? 2.6 : e.kind === 'inhib' ? 2.2 : 4.6) + Math.sin(this.t * 1.6) * 0.12;
        m.crystal.rotation.y += dt * (e.kind === 'inhib' ? 1.6 : 0.8);
        m.crystal.scaling.setAll(p);
      }
    }
    // Treffer-Aufblitzen
    if (this.flashT > 0) this.flashT -= dt;
    const bm = m.mats.body, f = Math.max(0, this.flashT / 0.12);
    const v = 1 + f * 1.4;
    bm.diffuseColor.set(v, v, v);

    // Inhibitor baut sich wieder auf
    if (!e.dead && this.deadT >= 0 && this.static) {
      this.deadT = -1;
      m.body.position.y = 0; m.body.rotation.z = 0;
      if (m.crystal) m.crystal.rotation.x = 0;
      if (this.glow0) m.mats.glow.emissiveColor.copyFrom(this.glow0);
      if (m.tips[0]) this.spark = this.ctx.effects.stream(m.tips[0], { colors: e.team === 'blue' ? ['#2a5ad8', '#7fb8ff', '#e8f4ff'] : ['#d83a2a', '#ff8a7a', '#fff0e8'], rate: 8, capacity: 30, radius: 0.4, minSize: 0.08, maxSize: 0.2, minLife: 0.8, maxLife: 1.6, rise: 0.6, power: 0.1 });
    }
    // Tod: Minions fallen um und versinken, Türme brechen zusammen
    if (e.dead) {
      if (this.deadT < 0) {
        this.deadT = 0;
        this.animator?.play('death');
        this.blob?.setEnabled(false);
        if (this.spark) { this.ctx.effects.retire(this.spark, 0.5); this.spark = null; }
      }
      this.deadT += dt;
      if (this.static) {
        const k = Math.min(1, this.deadT / 1.2);
        m.body.position.y = -k * (e.kind === 'nexus' ? 1.6 : e.kind === 'inhib' ? 0.5 : 3.2);
        m.body.rotation.z = k * 0.12;
        if (m.crystal) { m.crystal.position.y = Math.max(0.3, m.crystal.position.y - dt * 6); m.crystal.rotation.x = k * 1.2; }
        m.mats.glow.emissiveColor.scaleInPlace(Math.max(0.9, 1 - dt * 2));
      } else if (this.deadT > 0.7) {
        this.root.position.y = -(this.deadT - 0.7) * 0.8;
      }
    }
  }

  dispose() {
    if (this.spark) this.ctx.effects.retire(this.spark, 0.2);
    for (const mat of Object.values(this.model.mats)) mat.dispose();
    try { this.model.skeleton?.dispose(); } catch (e) { /* egal */ }
    this.root.dispose();
  }
}
