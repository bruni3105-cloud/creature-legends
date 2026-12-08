// Animationen. Zwei Varianten mit derselben Bedienung:
// 1) ProceduralAnimator – bewegt die Teile der PLATZHALTER-Figur per Rechnung.
//    Beine mit Knien (Trab: diagonale Beinpaare, Knie beugen sich beim Anheben), Schweife als Kette,
//    die nachschwingt, Blinzeln, Neigen in Kurven, Ausholen vor dem Angriff.
// 2) GlbAnimator – spielt die Animationen eines echten 3D-Modells (GLB) ab.
// Feste Animationsnamen: idle, run, attack, cast, hit, death, evolve (+ block, dash, stun als Zustände).

export const ANIMS = ['idle', 'run', 'attack', 'cast', 'hit', 'death', 'evolve'];

const ACTION_TIME = { attack: 0.42, cast: 0.55, hit: 0.28, evolve: 1.3, dash: 0.24 };
const ease = (x) => x * x * (3 - 2 * x);

export class ProceduralAnimator {
  constructor(parts) {
    this.p = parts;
    this.t = Math.random() * 10;
    this.phase = 0;
    this.action = null; this.actionT = 0;
    this.dead = false; this.deadT = 0;
    this.flags = { block: false, stun: false, turn: 0 };
    this.moveAmt = 0;
    this.lean = 0;
    this.blinkT = 2 + Math.random() * 3;
    this.lookT = 0; this.lookYaw = 0; this.lookTarget = 0;
    this.attackSide = 1;
  }

  play(name) {
    if (name === 'death') { this.dead = true; this.deadT = 0; return; }
    if (name === 'idle' && this.dead) { this.dead = false; this.reset(); return; }
    if (this.dead) return;
    if (ACTION_TIME[name]) { this.action = name; this.actionT = 0; if (name === 'attack') this.attackSide = -this.attackSide; }
  }

  set(flag, on) { this.flags[flag] = on; }

  reset() {
    const { root, body } = this.p;
    root.rotation.z = 0; root.position.y = 0;
    body.rotation.set(0, 0, 0);
    body.scaling.set(1, 1, 1);
  }

  update(dt, moving, speedFactor = 1) {
    const p = this.p;
    this.t += dt;
    this.moveAmt += ((moving ? 1 : 0) - this.moveAmt) * Math.min(1, dt * 8);
    const m = this.moveAmt;
    const t = this.t;

    if (this.dead) {
      this.deadT += dt;
      const k = Math.min(1, this.deadT / 0.5);
      const bounce = k < 1 ? ease(k) : 1 + Math.sin(Math.min(1, (this.deadT - 0.5) / 0.3) * Math.PI) * 0.05;
      p.root.rotation.z = bounce * 1.45;
      const floatDrop = p.gait === 'fly' || p.gait === 'hover' ? -Math.min(1, this.deadT / 0.45) * (p.bodyY - 0.45) : 0;
      p.body.position.y = p.bodyY + floatDrop;
      p.legs.forEach((l, i) => { l.rotation.x = Math.sin(i * 2) * 0.3 * k; if (l.metadata?.knee) l.metadata.knee.rotation.x = l.metadata.kneeRest + 0.5 * k; });
      p.root.position.y = this.deadT > 1.2 ? -(this.deadT - 1.2) * 0.6 : 0;
      return;
    }

    const gaitSpeed = p.gait === 'biped' ? 7 : p.gait === 'quad' ? 9.5 : 8;
    this.phase += dt * (1.5 + gaitSpeed * m) * speedFactor;
    const ph = this.phase;
    const sw = Math.sin(ph);
    const breathe = Math.sin(t * 2.2) * 0.025 * (1 - m);

    // Grundstellung
    p.body.position.z = 0;
    p.body.rotation.set(0, 0, 0);
    p.body.scaling.set(1 + breathe * 0.5, 1 + breathe, 1);

    // In Kurven nach innen neigen
    const turnTarget = Math.max(-0.28, Math.min(0.28, (this.flags.turn || 0) * 0.05)) * m;
    this.lean += (turnTarget - this.lean) * Math.min(1, dt * 6);

    // Kopf: im Stand umschauen, beim Laufen nach vorne
    this.lookT -= dt;
    if (this.lookT <= 0) { this.lookTarget = (Math.random() - 0.5) * 0.9; this.lookT = 1.5 + Math.random() * 2.5; }
    this.lookYaw += ((1 - m) * this.lookTarget - this.lookYaw) * Math.min(1, dt * 3);
    const bob = Math.abs(Math.cos(ph));
    p.head.rotation.set(-0.06 * m + Math.sin(t * 1.3) * 0.04 * (1 - m) - (bob - 0.5) * 0.12 * m, this.lookYaw - this.lean * 0.8, this.lean * 0.5);

    // Blinzeln
    this.blinkT -= dt;
    const blink = this.blinkT < 0 ? Math.max(0.08, Math.abs(this.blinkT + 0.07) / 0.07) : 1;
    if (this.blinkT < -0.14) this.blinkT = 2.5 + Math.random() * 3.5;
    (p.eyes || []).forEach((e) => { e.scaling.y = blink; });

    switch (p.gait) {
      case 'quad': {
        const amp = 0.62 * m;
        p.legs.forEach((leg, i) => {
          const md = leg.metadata || {};
          const lph = ph + (i === 0 || i === 3 ? 0 : Math.PI);
          leg.rotation.x = Math.sin(lph) * amp;
          if (md.splay !== undefined) leg.rotation.z = md.splay;
          if (md.knee) {
            const lift = Math.max(0, -Math.cos(lph)) * m;
            md.knee.rotation.x = md.kneeRest + (md.front ? 1 : -1) * lift * 0.95;
          }
        });
        p.body.position.y = p.bodyY + bob * 0.06 * m + breathe;
        p.body.rotation.x = 0.04 * m + Math.sin(ph * 2) * 0.035 * m;
        p.body.rotation.z = -this.lean;
        if (p.neck) p.neck.rotation.y = -this.lean * 0.6;
        break;
      }
      case 'biped': {
        const amp = 0.6 * m;
        p.legs.forEach((leg, i) => {
          const md = leg.metadata || {};
          const lph = ph + (i ? Math.PI : 0);
          leg.rotation.x = -Math.sin(lph) * amp;
          if (md.knee) md.knee.rotation.x = md.kneeRest + Math.max(0, Math.cos(lph)) * 1.1 * m;
        });
        const guard = p.fighter ? 1 - m * 0.6 : 0;
        p.arms.forEach((a, i) => {
          const md = a.metadata || {};
          a.rotation.x = (i ? -sw : sw) * 0.55 * m - guard * 0.9 + Math.sin(t * 1.5 + i) * 0.04;
          if (md.elbow) md.elbow.rotation.x = -0.35 - guard * 1.1 - m * 0.3;
        });
        const hop = p.fighter ? Math.abs(Math.sin(t * 5.5)) * 0.04 * (1 - m) : 0;
        p.body.position.y = p.bodyY + bob * 0.08 * m + breathe + hop;
        p.body.rotation.y = sw * 0.12 * m;
        p.body.rotation.z = sw * 0.04 * m - this.lean;
        p.body.rotation.x = 0.06 * m;
        break;
      }
      case 'fly': {
        const rate = moving ? 11 : 6.5;
        const flap = Math.sin(t * rate);
        const lag = Math.sin(t * rate - 0.9);
        p.wings.forEach((w) => {
          const s = w.metadata?.side ?? 1;
          w.rotation.z = s * (flap * 0.6 - 0.05);
          if (w.metadata?.outer) w.metadata.outer.rotation.z = s * lag * 0.45;
        });
        p.body.position.y = p.bodyY + Math.sin(t * 3) * 0.1 - flap * 0.05;
        p.body.rotation.x = 0.25 * m;
        p.body.rotation.z = -this.lean * 1.5;
        p.legs.forEach((l) => { l.rotation.x = 0.4 + 0.5 * m; });
        break;
      }
      case 'hover': {
        p.body.position.y = p.bodyY + Math.sin(t * 2.2) * 0.14;
        p.body.rotation.x = 0.22 * m + Math.sin(t * 1.7) * 0.05;
        p.body.rotation.z = -this.lean + Math.sin(t * 1.3) * 0.05;
        p.arms.forEach((a, i) => {
          a.rotation.x = Math.sin(t * 2.6 + i * 2) * 0.35 + 0.4 * m;
          if (a.metadata?.elbow) a.metadata.elbow.rotation.x = -0.6 + Math.sin(t * 2.6 + i * 2 - 0.8) * 0.3;
        });
        break;
      }
      case 'slither': {
        const wave = Math.sin(ph * 1.4);
        p.body.position.y = p.bodyY;
        p.body.scaling.set(1 - wave * 0.05 * m, 1 + breathe, 1 + wave * 0.12 * m);
        p.body.rotation.z = -this.lean;
        if (p.neck) p.neck.rotation.z = Math.sin(t * 1.6) * 0.08 + this.lean * 0.5;
        if (p.shell) p.shell.rotation.x = Math.sin(t * 1.4) * 0.04 + wave * 0.05 * m;
        break;
      }
    }

    // Schweife: Kette schwingt mit Verzögerung nach
    p.tails.forEach((tl, i) => {
      const md = tl.metadata || {};
      const hover = p.gait === 'hover';
      const f = 1.8 + m * 3.5;
      tl.rotation.y = (md.baseYaw || 0) + Math.sin(t * f + i * 1.3) * (hover ? 0.3 : 0.18) + this.lean * 1.2;
      tl.rotation.x = (md.basePitch || 0) - (p.gait === 'quad' ? m * 0.3 : 0) + Math.sin(t * 2.4 + i) * (hover ? 0.2 : 0.06);
      (md.chain || []).forEach((seg, j) => {
        const amp = (hover ? 0.3 : 0.16 + m * 0.1) * (0.6 + j * 0.25);
        seg.rotation.y = Math.sin(t * f - (j + 1) * 0.75 + i) * amp;
        seg.rotation.x = (seg.metadata?.rx || 0) + Math.sin(t * f * 0.7 - (j + 1) * 0.6 + i) * amp * 0.4;
      });
    });
    // Ohren, Hörner, Federn: zucken und federn beim Laufen nach
    p.ears.forEach((e, i) => {
      if (!e.metadata || e.metadata.rx === undefined) e.metadata = { ...(e.metadata || {}), rx: e.rotation.x };
      const twitch = Math.max(0, Math.sin(t * 0.9 + i * 2) - 0.92) * 4 * -0.4;
      e.rotation.x = e.metadata.rx + twitch + (bob - 0.5) * 0.12 * m + (p.gait === 'slither' ? Math.sin(t * 3 + i) * 0.15 : 0);
    });

    // Zustände
    if (this.flags.block) { p.body.position.y -= 0.12; p.body.rotation.x += 0.15; p.head.rotation.x += 0.25; }
    if (this.flags.stun) { p.head.rotation.z = Math.sin(t * 14) * 0.3; p.head.rotation.y += Math.cos(t * 9) * 0.25; }

    // Einmalige Bewegungen: erst ausholen, dann zuschlagen, dann zurück
    if (this.action) {
      this.actionT += dt;
      const k = Math.min(1, this.actionT / ACTION_TIME[this.action]);
      const s = Math.sin(k * Math.PI);
      switch (this.action) {
        case 'attack': {
          const wind = k < 0.35 ? ease(k / 0.35) : 1 - ease(Math.min(1, (k - 0.35) / 0.2));
          const hit = k < 0.35 ? 0 : k < 0.6 ? ease((k - 0.35) / 0.25) : 1 - ease((k - 0.6) / 0.4);
          if (p.fighter) { // Tritt
            const leg = p.legs[this.attackSide > 0 ? 1 : 0];
            leg.rotation.x = -1.7 * hit + 0.4 * wind;
            if (leg.metadata?.knee) leg.metadata.knee.rotation.x = 1.4 * wind * (1 - hit) + 0.05;
            p.body.rotation.x -= 0.35 * hit;
            p.body.rotation.y += 0.5 * hit * this.attackSide;
          } else if (p.gait === 'biped' && p.arms.length) { // Faustschlag
            // 08.12. (Nutzer: Angriff sieht man nicht richtig): weiter ausholen, mit dem ganzen Körper nach vorn werfen
            const arm = p.arms[this.attackSide > 0 ? 1 : 0], other = p.arms[this.attackSide > 0 ? 0 : 1];
            arm.rotation.x = 1.1 * wind - 2.1 * hit;
            if (arm.metadata?.elbow) arm.metadata.elbow.rotation.x = -1.6 * wind * (1 - hit) - 0.1;
            if (other && other !== arm) other.rotation.x += 0.6 * hit - 0.3 * wind;
            p.body.rotation.y += -0.55 * wind * this.attackSide + 0.7 * hit * this.attackSide;
            p.body.rotation.x += -0.12 * wind + 0.28 * hit;
            p.body.position.z = -0.12 * wind + 0.34 * hit;
            p.body.position.y -= 0.06 * hit;
            p.head.rotation.x += 0.15 * hit;
          } else {
            p.body.position.z = -0.16 * wind + 0.36 * hit;
            p.head.rotation.x += 0.4 * wind - 0.6 * hit;
            p.body.rotation.x += -0.16 * wind + 0.2 * hit;
            p.arms.forEach((a) => { a.rotation.x += -1.4 * hit; });
            p.wings.forEach((w) => { const sd = w.metadata?.side ?? 1; w.rotation.z = sd * (0.8 * wind - 0.6 * hit); });
          }
          break;
        }
        case 'cast':
          if (p.gait === 'quad') {
            p.body.rotation.x -= s * 0.5; p.body.position.y += s * 0.18;
            p.legs.forEach((l, i) => { if (i < 2) { l.rotation.x = -s * 0.8; if (l.metadata?.knee) l.metadata.knee.rotation.x = l.metadata.kneeRest + s * 1.0; } });
          } else {
            p.body.rotation.x -= s * 0.3; p.body.position.y += s * 0.12;
          }
          p.tails.forEach((tl) => { tl.rotation.x += s * 0.5; });
          p.arms.forEach((a) => { a.rotation.x = -s * 2.4; if (a.metadata?.elbow) a.metadata.elbow.rotation.x = -0.2; });
          p.wings.forEach((w) => { const sd = w.metadata?.side ?? 1; w.rotation.z = sd * s * 1.0; });
          p.body.scaling.y *= 1 + s * 0.06;
          break;
        case 'hit':
          p.body.rotation.x += -s * 0.22; p.body.position.z = -s * 0.1;
          p.body.rotation.z += Math.sin(k * Math.PI * 3) * 0.14 * (1 - k);
          p.body.scaling.set(1 + s * 0.08, 1 - s * 0.1, 1 + s * 0.04);
          p.head.rotation.x += -s * 0.3;
          break;
        case 'dash':
          p.body.scaling.set(1 - s * 0.12, 1 - s * 0.18, 1 + s * 0.35);
          if (p.gait === 'quad') p.legs.forEach((l, i) => { l.rotation.x = (i < 2 ? -1 : 1) * s * 0.9; });
          break;
        case 'evolve': p.body.position.y += s * 0.6; p.body.rotation.y = ease(k) * Math.PI * 4; break;
      }
      if (k >= 1) this.action = null;
    }
  }
}

// Für echte Modelle: erwartet AnimationGroups mit den festen Namen.
// Fehlt eine Animation, wird eine Ersatzbewegung genommen (z. B. „cast“ → „attack“ → „idle“).
const FALLBACK = { run: ['walk', 'idle'], attack: ['cast', 'idle'], cast: ['attack', 'idle'], hit: ['idle'], death: ['idle'], evolve: ['cast', 'idle'], dash: ['run'] };

export class GlbAnimator {
  constructor(groups) {
    this.g = {};
    for (const ag of groups) this.g[ag.name.toLowerCase()] = ag;
    this.loop = null;
    this.dead = false;
    this.flags = {};
    this.setLoop('idle');
  }

  find(name) {
    if (this.g[name]) return this.g[name];
    for (const alt of FALLBACK[name] || []) if (this.g[alt]) return this.g[alt];
    return Object.values(this.g)[0] || null;
  }

  setLoop(name) {
    if (this.loopName === name) return;
    this.loop?.stop();
    this.loop = this.find(name);
    this.loopName = name;
    this.loop?.start(true);
  }

  play(name) {
    if (name === 'idle' && this.dead) { this.dead = false; this.loopName = null; this.setLoop('idle'); return; }
    if (name === 'death') { this.dead = true; this.loop?.stop(); this.find('death')?.start(false); return; }
    const ag = this.find(name);
    if (ag && ag !== this.loop) ag.start(false);
  }

  set(flag, on) { this.flags[flag] = on; }

  update(dt, moving) {
    if (this.dead) return;
    this.setLoop(moving ? 'run' : 'idle');
  }
}
