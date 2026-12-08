// Element-Look der Effekte (19.11.2026, Wunsch des Nutzers: „man sieht nicht, welches Element es ist“).
// Jedes Element bekommt eigene Partikel-Formen (Flamme, Tropfen, Blatt, Windbogen, Steinsplitter, Nebel,
// Blitz, Edelstein-Funkeln, Schneeflocke, Stoßstern) und ein eigenes Bodenmuster für Flächen-Attacken.
// Alles wird per Code gemalt (weiß/grau) und im Spiel mit den Elementfarben eingefärbt.

const TAU = Math.PI * 2;
import { crumb } from '../core/trail.js';

const mkCanvas = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };

// ---------- Partikel-Formen (64 × 64) ----------
const PARTICLE = {
  F(g) { // Flammenzunge
    const grd = g.createRadialGradient(32, 42, 2, 32, 38, 26);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.75)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(32, 4);
    g.bezierCurveTo(44, 22, 54, 34, 50, 46); g.bezierCurveTo(46, 58, 18, 58, 14, 46); g.bezierCurveTo(10, 34, 22, 22, 32, 4);
    g.fill();
  },
  W(g) { // Wassertropfen mit Glanzpunkt
    const grd = g.createRadialGradient(28, 38, 2, 32, 40, 20);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(0.7, 'rgba(255,255,255,0.7)'); grd.addColorStop(1, 'rgba(255,255,255,0.15)');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(32, 6); g.bezierCurveTo(40, 22, 50, 30, 50, 40); g.arc(32, 40, 18, 0, Math.PI); g.bezierCurveTo(14, 30, 24, 22, 32, 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,1)'; g.beginPath(); g.ellipse(26, 38, 3, 6, -0.4, 0, TAU); g.fill();
  },
  P(g) { // Blatt mit Mittelrippe
    g.translate(32, 32); g.rotate(-0.7);
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath(); g.moveTo(0, -26); g.quadraticCurveTo(18, -6, 0, 26); g.quadraticCurveTo(-18, -6, 0, -26); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -22); g.lineTo(0, 24); g.stroke();
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(0, i * 8); g.lineTo(i % 2 ? 9 : -9, i * 8 - 6); g.stroke(); }
  },
  L(g) { // Windbogen (Sichel)
    g.lineCap = 'round';
    for (const [r, w, a] of [[22, 6, 0.95], [14, 4, 0.6]]) {
      g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w;
      g.beginPath(); g.arc(32, 32, r, -2.6, 0.3); g.stroke();
    }
  },
  G(g) { // Steinsplitter
    g.fillStyle = 'rgba(205,205,205,1)';
    g.beginPath(); [[10, 30], [22, 10], [44, 8], [56, 26], [50, 50], [26, 56], [8, 44]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,1)';
    g.beginPath(); g.moveTo(22, 10); g.lineTo(44, 8); g.lineTo(36, 26); g.lineTo(14, 28); g.closePath(); g.fill();
    g.fillStyle = 'rgba(120,120,120,1)';
    g.beginPath(); g.moveTo(36, 26); g.lineTo(56, 26); g.lineTo(50, 50); g.lineTo(30, 44); g.closePath(); g.fill();
  },
  S(g) { // Nebel-Schleier mit Seelenlicht
    for (let i = 0; i < 3; i++) {
      const grd = g.createRadialGradient(22 + i * 10, 34 - i * 4, 1, 22 + i * 10, 34 - i * 4, 18);
      grd.addColorStop(0, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    }
    const c = g.createRadialGradient(32, 30, 0, 32, 30, 7);
    c.addColorStop(0, 'rgba(255,255,255,1)'); c.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = c; g.fillRect(0, 0, 64, 64);
  },
  E(g) { // Blitz-Zacke
    g.lineJoin = 'miter'; g.lineCap = 'round';
    const pts = [[30, 2], [22, 26], [36, 28], [24, 62]];
    for (const [w, a] of [[9, 0.35], [4, 1]]) {
      g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w;
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    }
  },
  D(g) { // Edelstein-Funkeln (4 Zacken)
    g.fillStyle = 'rgba(255,255,255,1)';
    g.beginPath(); g.moveTo(32, 2); g.lineTo(37, 27); g.lineTo(62, 32); g.lineTo(37, 37); g.lineTo(32, 62); g.lineTo(27, 37); g.lineTo(2, 32); g.lineTo(27, 27); g.closePath(); g.fill();
    const c = g.createRadialGradient(32, 32, 0, 32, 32, 14);
    c.addColorStop(0, 'rgba(255,255,255,0.9)'); c.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = c; g.fillRect(0, 0, 64, 64);
  },
  I(g) { // Schneeflocke
    g.translate(32, 32); g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.rotate(TAU / 6);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26); g.stroke();
      g.beginPath(); g.moveTo(0, -15); g.lineTo(7, -21); g.moveTo(0, -15); g.lineTo(-7, -21); g.stroke();
    }
  },
  K(g) { // Stoßstern
    g.translate(32, 32); g.strokeStyle = 'rgba(255,255,255,1)'; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) { g.rotate(TAU / 8); g.lineWidth = i % 2 ? 3 : 5; g.beginPath(); g.moveTo(0, -8); g.lineTo(0, i % 2 ? -20 : -29); g.stroke(); }
    const c = g.createRadialGradient(0, 0, 0, 0, 0, 10);
    c.addColorStop(0, 'rgba(255,255,255,1)'); c.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = c; g.fillRect(-32, -32, 64, 64);
  },
};

// ---------- Bodenmuster für Flächen (256 × 256, Kreis) ----------
const R = 128;
function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const DECAL = {
  F(g, r) { // Glutring mit Flammenzungen nach außen und Glutpunkten
    ring(g, 112, 10, 0.9);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + r() * 0.2, l = 18 + r() * 14;
      g.save(); g.translate(R + Math.cos(a) * 96, R + Math.sin(a) * 96); g.rotate(a + Math.PI / 2);
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.moveTo(0, -l); g.quadraticCurveTo(8, -4, 0, 6); g.quadraticCurveTo(-8, -4, 0, -l); g.fill(); g.restore();
    }
    for (let i = 0; i < 40; i++) { const a = r() * TAU, d = r() * 85; dot(g, R + Math.cos(a) * d, R + Math.sin(a) * d, 2 + r() * 4, 0.4 + r() * 0.5); }
    soft(g, 90, 0.25);
  },
  W(g) { // Wellenringe
    for (const [rr, w, a] of [[112, 6, 0.9], [88, 4, 0.7], [64, 4, 0.55], [40, 3, 0.45], [18, 3, 0.35]]) ring(g, rr, w, a);
    soft(g, 110, 0.18);
  },
  P(g, r) { // Blätterkranz mit Ranken
    ring(g, 100, 4, 0.5);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      g.save(); g.translate(R + Math.cos(a) * 104, R + Math.sin(a) * 104); g.rotate(a + 0.6);
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.moveTo(0, -16); g.quadraticCurveTo(10, 0, 0, 16); g.quadraticCurveTo(-10, 0, 0, -16); g.fill(); g.restore();
    }
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 4; g.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const a0 = (k / 5) * TAU + r(); g.beginPath();
      for (let t = 0; t <= 1; t += 0.05) { const a = a0 + t * 2.2, d = 96 - t * 70; const x = R + Math.cos(a) * d, y = R + Math.sin(a) * d; if (t) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    soft(g, 90, 0.15);
  },
  L(g) { // Wirbel (Spiralarme)
    g.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const a0 = (k / 4) * TAU;
      for (const [w, al] of [[10, 0.25], [4, 0.85]]) {
        g.strokeStyle = `rgba(255,255,255,${al})`; g.lineWidth = w; g.beginPath();
        for (let t = 0; t <= 1; t += 0.02) { const a = a0 + t * 3.4, d = 12 + t * 104; const x = R + Math.cos(a) * d, y = R + Math.sin(a) * d; if (t) g.lineTo(x, y); else g.moveTo(x, y); }
        g.stroke();
      }
    }
    soft(g, 60, 0.15);
  },
  G(g, r) { // gerissener Boden
    ring(g, 110, 8, 0.65);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      let a = (i / 9) * TAU + r() * 0.3, d = 6, x = R, y = R; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y);
      while (d < 115) { d += 14 + r() * 10; a += (r() - 0.5) * 0.6; x = R + Math.cos(a) * d; y = R + Math.sin(a) * d; g.lineTo(x, y); g.lineWidth = Math.max(1.5, 5 - d / 30); }
      g.stroke();
    }
    for (let i = 0; i < 18; i++) { const a = r() * TAU, d = 30 + r() * 80; dot(g, R + Math.cos(a) * d, R + Math.sin(a) * d, 3 + r() * 5, 0.6); }
  },
  S(g, r) { // Nebelkreis mit Runen
    soft(g, 118, 0.45);
    ring(g, 104, 3, 0.7); ring(g, 92, 2, 0.5);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU; g.save(); g.translate(R + Math.cos(a) * 98, R + Math.sin(a) * 98); g.rotate(a);
      g.beginPath(); g.moveTo(-5, -6); g.lineTo(0, 6); g.lineTo(5, -6); if (i % 2) { g.moveTo(-5, 0); g.lineTo(5, 0); } g.stroke(); g.restore();
    }
  },
  E(g, r) { // Blitzbögen quer durch die Fläche
    ring(g, 110, 4, 0.7);
    g.lineCap = 'round'; g.lineJoin = 'miter';
    for (let k = 0; k < 6; k++) {
      const a0 = r() * TAU, a1 = a0 + 1.6 + r() * 1.4;
      const pts = []; for (let t = 0; t <= 1; t += 0.12) { const a = a0 + (a1 - a0) * t, d = 105 - Math.sin(t * Math.PI) * (40 + r() * 40); pts.push([R + Math.cos(a) * d + (r() - 0.5) * 12, R + Math.sin(a) * d + (r() - 0.5) * 12]); }
      for (const [w, al] of [[9, 0.3], [3, 1]]) { g.strokeStyle = `rgba(255,255,255,${al})`; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
    }
  },
  D(g) { // Kristall-Facetten (Sechsecke)
    const hex = (cx, cy, s, a) => { g.globalAlpha = a; g.beginPath(); for (let i = 0; i < 6; i++) { const t = (i / 6) * TAU + Math.PI / 6; const x = cx + Math.cos(t) * s, y = cy + Math.sin(t) * s; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); g.stroke(); };
    g.strokeStyle = 'rgb(255,255,255)'; g.lineWidth = 3;
    hex(R, R, 112, 0.9); hex(R, R, 80, 0.6); hex(R, R, 46, 0.5);
    for (let i = 0; i < 6; i++) { const t = (i / 6) * TAU + Math.PI / 6; hex(R + Math.cos(t) * 80, R + Math.sin(t) * 80, 22, 0.55); }
    g.globalAlpha = 1; soft(g, 70, 0.2);
  },
  I(g) { // Frostring mit Eiszacken und großer Schneeflocke
    ring(g, 108, 6, 0.8);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; g.save(); g.translate(R + Math.cos(a) * 108, R + Math.sin(a) * 108); g.rotate(a + Math.PI / 2); g.beginPath(); g.moveTo(-5, 0); g.lineTo(0, i % 2 ? 14 : 24); g.lineTo(5, 0); g.fill(); g.restore(); }
    g.save(); g.translate(R, R); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -78); g.moveTo(0, -46); g.lineTo(16, -62); g.moveTo(0, -46); g.lineTo(-16, -62); g.stroke(); }
    g.restore(); soft(g, 100, 0.15);
  },
  K(g) { // Einschlag: Doppelring und Stoßlinien
    ring(g, 112, 8, 0.85); ring(g, 84, 4, 0.55);
    g.save(); g.translate(R, R); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); g.lineWidth = i % 2 ? 4 : 7; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, i % 2 ? -60 : -76); g.stroke(); }
    g.restore();
  },
};
function ring(g, r, w, a) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w; g.beginPath(); g.arc(R, R, r, 0, TAU); g.stroke(); }
function dot(g, x, y, r, a) { g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function soft(g, r, a) { const c = g.createRadialGradient(R, R, 0, R, R, r); c.addColorStop(0, `rgba(255,255,255,${a})`); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.fillRect(0, 0, 256, 256); }

// Bewegung der Partikel je Element (wird auf Ausbrüche und Schweife angewendet)
// blend: 'add' leuchtend, 'std' deckend (Steine, Blätter, Tropfen) · gravity: Fallen (−) / Steigen (+) · spin: Drehung
export const STYLE = {
  F: { blend: 'add', rise: (r) => Math.max(r, 1.8), spin: 0.6, size: 1.15 },
  W: { blend: 'std', rise: (r) => Math.min(r, -3), spin: 0, size: 0.8, gravity: -9 },
  P: { blend: 'std', rise: (r) => Math.min(r, -0.4), spin: 4, size: 1.05, gravity: -2.5 },
  L: { blend: 'add', rise: () => 0.2, spin: 7, size: 1.3, gravity: 0.3 },
  G: { blend: 'std', rise: (r) => Math.min(r, -2.5), spin: 5, size: 0.75, gravity: -12 },
  S: { blend: 'add', rise: (r) => Math.max(r, 0.6), spin: 0.8, size: 1.4, life: 1.4 },
  E: { blend: 'add', rise: () => 0, spin: 10, size: 1.1, life: 0.6 },
  D: { blend: 'add', rise: (r) => Math.max(r, 0.4), spin: 3, size: 1 },
  I: { blend: 'add', rise: (r) => Math.min(r, -0.8), spin: 2, size: 0.95, gravity: -1.6, life: 1.3 },
  K: { blend: 'add', rise: () => 0, spin: 0, size: 1.2, life: 0.7 },
};

export function createElementFx(B, scene) {
  const pTex = {}, dTex = {};
  const make = (name, n, paint, seed) => {
    const c = mkCanvas(n); const g = c.getContext('2d');
    if (!g) return null; // kein Leinwand-Speicher mehr → ohne Element-Bild weiter
    paint(g, rnd(seed));
    const t = new B.DynamicTexture(name, c, scene, true);
    t.hasAlpha = true; t.update();
    t.dispose = () => {}; // gemeinsames Bild für alle Partikel dieses Elements
    crumb(`Effekt-Bild ${name}`);
    return t;
  };
  return {
    // Partikel-Bild eines Elements (wird beim ersten Gebrauch gemalt)
    particle(el) {
      if (!PARTICLE[el]) return null;
      if (pTex[el] === undefined) pTex[el] = make('elP' + el, 64, PARTICLE[el], 7);
      return pTex[el];
    },
    decal(el) {
      if (!DECAL[el]) return null;
      if (dTex[el] === undefined) dTex[el] = make('elD' + el, 256, DECAL[el], 11 + el.charCodeAt(0));
      return dTex[el];
    },
    // nach einem Grafik-Neustart des Geräts neu malen
    reset() { for (const k in pTex) delete pTex[k]; for (const k in dTex) delete dTex[k]; },
  };
}

// Für die Vorschau im Browser (ohne 3D): alle Formen auf eine Leinwand malen
export function paintPreview(c) {
  const g = c.getContext('2d');
  const els = Object.keys(PARTICLE);
  els.forEach((el, i) => {
    const p = mkCanvas(64); PARTICLE[el](p.getContext('2d'), rnd(7));
    const d = mkCanvas(256); DECAL[el](d.getContext('2d'), rnd(11 + el.charCodeAt(0)));
    g.drawImage(d, i * 130, 0, 128, 128);
    g.drawImage(p, i * 130 + 32, 140, 64, 64);
  });
}
