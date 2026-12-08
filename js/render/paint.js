// Handgemalte Texturen im Wild-Rift-Stil – komplett per Code gemalt (keine Bilddateien nötig).
// Alles hier ist reines Zeichnen auf Leinwänden (Canvas). Babylon.js wird hier NICHT gebraucht.

// ---------- Werkzeuge ----------
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const smooth = (t) => t * t * (3 - 2 * t);

// Wiederholbares Rauschen (nahtlos über „period“ Zellen)
export function pnoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = smooth(x - xi), fy = smooth(y - yi);
  const m = (v) => ((v % period) + period) % period;
  const a = hash2(m(xi), m(yi), seed), b = hash2(m(xi + 1), m(yi), seed);
  const c = hash2(m(xi), m(yi + 1), seed), d = hash2(m(xi + 1), m(yi + 1), seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function pfbm(u, v, base, oct, seed) { // u,v in 0..1 → nahtlos
  let sum = 0, amp = 1, norm = 0, p = base;
  for (let o = 0; o < oct; o++) { sum += pnoise(u * p, v * p, p, seed + o * 17) * amp; norm += amp; amp *= 0.5; p *= 2; }
  return sum / norm;
}
// Rauschen ohne Wiederholung (für die große Arena-Karte)
export function noise2(x, y, seed = 1) { return pnoise(x, y, 1e6, seed); }
export function fbm2(x, y, oct = 4, seed = 1) {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let o = 0; o < oct; o++) { sum += noise2(x * f, y * f, seed + o * 31) * amp; norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}

// Alle Leinwände merken: Beim Kartenwechsel geben wir ihren Speicher sofort frei
// (Safari auf dem iPhone hat eine feste Obergrenze für Leinwand-Speicher – wird sie überschritten, stürzt die Grafik ab)
export const CANVASES = [];
function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  CANVASES.push(c);
  return c;
}
// weich machen: schrittweise verkleinern und wieder vergrößern (geht in jedem Browser)
function softenCanvas(src, factor) {
  const res = src.width; let cur = src, w = res; const tmp = [];
  while (w > res / factor && w > 16) { const n = canvas(Math.max(16, Math.round(w / 2))); const g = n.getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(cur, 0, 0, n.width, n.height); tmp.push(n); cur = n; w = n.width; }
  const out = canvas(res), og = out.getContext('2d'); og.imageSmoothingEnabled = true; og.imageSmoothingQuality = 'high'; og.drawImage(cur, 0, 0, res, res);
  for (const t of tmp) { t.width = t.height = 0; }
  return out;
}
// 08.12.2026 (schneller laden): weiches Rauschen nur auf einem groben Raster rechnen und dazwischen glätten
function coarseField(res, half, ppm, step, fn) {
  const n = Math.ceil(res / step) + 2, g = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g[j * n + i] = fn((i * step - half) / ppm, (half - j * step) / ppm);
  return (x, y) => {
    const fx = x / step, fy = y / step, i = fx | 0, j = fy | 0, tx = fx - i, ty = fy - j, o = j * n + i;
    return (g[o] * (1 - tx) + g[o + 1] * tx) * (1 - ty) + (g[o + n] * (1 - tx) + g[o + n + 1] * tx) * ty;
  };
}
export function releaseCanvases(list) { for (const c of list) { c.width = 0; c.height = 0; } }

// Zeichnet etwas so, dass die Kachel nahtlos bleibt (auch über den Rand hinaus)
function wrap(size, x, y, r, fn) {
  for (const dx of [-size, 0, size]) {
    if (x + dx < -r || x + dx > size + r) continue;
    for (const dy of [-size, 0, size]) {
      if (y + dy < -r || y + dy > size + r) continue;
      fn(x + dx, y + dy);
    }
  }
}

function softBlob(g, x, y, r, color, alpha) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color); gr.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  g.globalAlpha = alpha;
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
}
const hexToRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (hex, a = 1) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

// Durchschnittsfarbe einer Leinwand (für Ersatzdarstellung)
export function avgColor(cv) {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 64) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  return [r / n / 255, g / n / 255, b / n / 255];
}

// ---------- Boden-Kacheln ----------
export function paintGrassTile(size = 512, seed = 11) {
  const cv = canvas(size), g = cv.getContext('2d'), r = rng(seed);
  // Grundton mit weichen Farbwolken
  const img = g.createImageData(size, size);
  const base = hexToRgb('#4f8c3b'), lite = hexToRgb('#6ea847'), dark = hexToRgb('#3b6e31'), warm = hexToRgb('#7a9c3e');
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const n = pfbm(u, v, 4, 4, seed), w = pfbm(u, v, 3, 3, seed + 50);
    const t = Math.min(1, Math.max(0, (n - 0.5) * 2.4 + 0.5));
    let c0 = dark.map((d, i) => d + (lite[i] - d) * t);
    const k = Math.max(0, (w - 0.6) * 2.5);
    c0 = c0.map((c, i) => c + (warm[i] - c) * k * 0.6);
    const i4 = (y * size + x) * 4;
    img.data[i4] = c0[0]; img.data[i4 + 1] = c0[1]; img.data[i4 + 2] = c0[2]; img.data[i4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.lineCap = 'round';
  // Halm-Büschel von oben: erst Schatten, dann Halme, dann Lichtkante
  const tufts = Math.round(size * size / 230);
  for (let i = 0; i < tufts; i++) {
    const x = r() * size, y = r() * size;
    const n = 3 + Math.floor(r() * 4);
    const bright = r();
    wrap(size, x, y, 16, (px, py) => {
      for (let j = 0; j < n; j++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 1.9;
        const len = 5 + r() * 9;
        const ex = px + Math.cos(a) * len, ey = py + Math.sin(a) * len;
        g.strokeStyle = 'rgba(32,62,28,0.55)'; g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(px + 1.2, py + 1.6); g.lineTo(ex + 1.2, ey + 1.6); g.stroke();
        const l = 38 + bright * 22 + r() * 8;
        g.strokeStyle = `hsl(${92 + r() * 18}, ${42 + r() * 18}%, ${l}%)`; g.lineWidth = 2;
        g.beginPath(); g.moveTo(px, py); g.lineTo(ex, ey); g.stroke();
      }
    });
  }
  // helle Glanzpunkte und ein paar Kleeblätter
  for (let i = 0; i < size * 0.8; i++) {
    const x = r() * size, y = r() * size;
    wrap(size, x, y, 4, (px, py) => { g.fillStyle = `rgba(190,232,120,${0.25 + r() * 0.35})`; g.fillRect(px, py, 1.5, 1.5); });
  }
  for (let i = 0; i < 14; i++) {
    const x = r() * size, y = r() * size;
    wrap(size, x, y, 10, (px, py) => {
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.4;
        g.fillStyle = 'rgba(70,128,52,0.9)';
        g.beginPath(); g.arc(px + Math.cos(a) * 3, py + Math.sin(a) * 3, 3, 0, Math.PI * 2); g.fill();
      }
    });
  }
  return cv;
}

export function paintDirtTile(size = 512, seed = 23) {
  const cv = canvas(size), g = cv.getContext('2d'), r = rng(seed);
  const img = g.createImageData(size, size);
  const a = hexToRgb('#7c5d40'), b = hexToRgb('#a1805a');
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const n = pfbm(u, v, 5, 4, seed);
    const grain = (hash2(x, y, seed) - 0.5) * 18;
    const t = Math.min(1, Math.max(0, (n - 0.5) * 2 + 0.5));
    const i4 = (y * size + x) * 4;
    for (let k = 0; k < 3; k++) img.data[i4 + k] = a[k] + (b[k] - a[k]) * t + grain;
    img.data[i4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // Risse
  g.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    let x = r() * size, y = r() * size, ang = r() * Math.PI * 2;
    g.strokeStyle = 'rgba(70,50,34,0.55)'; g.lineWidth = 1.4;
    for (let s = 0; s < 8; s++) {
      const nx = x + Math.cos(ang) * 9, ny = y + Math.sin(ang) * 9;
      wrap(size, x, y, 12, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + nx - x, py + ny - y); g.stroke(); });
      x = nx; y = ny; ang += (r() - 0.5) * 1.2;
    }
  }
  // Kiesel mit Schatten und Lichtkante
  for (let i = 0; i < 170; i++) {
    const x = r() * size, y = r() * size, rx = 2 + r() * 6, ry = rx * (0.6 + r() * 0.35), rot = r() * Math.PI;
    const c = pick(r, ['#a39684', '#8f8272', '#b4a790', '#7f7466', '#9b8a70']);
    wrap(size, x, y, 10, (px, py) => {
      g.fillStyle = 'rgba(52,36,24,0.55)'; g.beginPath(); g.ellipse(px + 1.6, py + 1.8, rx, ry, rot, 0, Math.PI * 2); g.fill();
      g.fillStyle = c; g.beginPath(); g.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,248,230,0.35)'; g.beginPath(); g.ellipse(px - rx * 0.3, py - ry * 0.35, rx * 0.45, ry * 0.35, rot, 0, Math.PI * 2); g.fill();
    });
  }
  // trockene Halme und Blätter
  for (let i = 0; i < 70; i++) {
    const x = r() * size, y = r() * size, ang = r() * Math.PI, len = 4 + r() * 6;
    wrap(size, x, y, 10, (px, py) => {
      g.strokeStyle = pick(r, ['rgba(150,140,70,0.7)', 'rgba(110,120,60,0.7)', 'rgba(170,120,60,0.6)']); g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len); g.stroke();
    });
  }
  return cv;
}

// Pflaster aus unregelmäßigen Steinen (Voronoi-Muster), nahtlos
export function paintStoneTile(size = 512, seed = 37, cells = 7) {
  const cv = canvas(size), g = cv.getContext('2d'), r = rng(seed);
  const cs = size / cells;
  const pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    pts.push({ x: (i + 0.2 + r() * 0.6) * cs, y: (j + 0.2 + r() * 0.6) * cs, tone: 0.82 + r() * 0.3, hue: r(), moss: r() < 0.3 });
  }
  const pal = [hexToRgb('#a69e8f'), hexToRgb('#9b9487'), hexToRgb('#b2a994'), hexToRgb('#8e8a82'), hexToRgb('#a89c86')];
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const ci = Math.floor(x / cs), cj = Math.floor(y / cs);
    let d1 = 1e9, d2 = 1e9, best = null, bx = 0, by = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = ci + di, jj = cj + dj;
      const p = pts[((jj + cells) % cells) * cells + ((ii + cells) % cells)];
      const px = p.x + Math.floor(ii / cells) * size + (ii < 0 ? 0 : 0), py = p.y + Math.floor(jj / cells) * size;
      const dx = x - px, dy = y - py, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; best = p; bx = dx; by = dy; } else if (d < d2) d2 = d;
    }
    const edge = Math.sqrt(d2) - Math.sqrt(d1); // Abstand zur Fuge
    const i4 = (y * size + x) * 4;
    const n = (pfbm(x / size, y / size, 8, 3, seed) - 0.5) * 30 + (hash2(x, y, seed) - 0.5) * 12;
    let col;
    if (edge < 3.2) {
      col = best.moss ? [62, 88, 46] : [72, 66, 56];
      col = col.map((c) => c + n * 0.4);
    } else {
      const c0 = pal[Math.floor(best.hue * pal.length)];
      const bevel = Math.min(1, (edge - 3.2) / 10);
      const len = Math.hypot(bx, by) || 1;
      const lightDir = (-bx * 0.7 - by * 0.7) / len; // Licht von oben links
      const rim = (1 - bevel) * lightDir * 0.22;
      const shade = best.tone * (0.72 + 0.28 * bevel) + rim;
      col = c0.map((c) => c * shade + n);
    }
    img.data[i4] = col[0]; img.data[i4 + 1] = col[1]; img.data[i4 + 2] = col[2]; img.data[i4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // Kratzer und Flecken
  for (let i = 0; i < 40; i++) {
    const x = r() * size, y = r() * size;
    wrap(size, x, y, 20, (px, py) => softBlob(g, px, py, 8 + r() * 16, 'rgba(60,70,50,1)', 0.12));
  }
  return cv;
}

// Wolkenschatten-Muster (Graustufen, nahtlos)
export function paintCloud(size = 256, seed = 5) {
  const cv = canvas(size), g = cv.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = pfbm(x / size, y / size, 3, 4, seed) * 255;
    const i4 = (y * size + x) * 4;
    img.data[i4] = img.data[i4 + 1] = img.data[i4 + 2] = v; img.data[i4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return cv;
}

// Wasser-Wellen als Normal-Map
export function paintWaterNormal(size = 256, seed = 9) {
  const cv = canvas(size), g = cv.getContext('2d');
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = pfbm(x / size, y / size, 6, 3, seed);
  const img = g.createImageData(size, size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 6, dy = (at(x, y + 1) - at(x, y - 1)) * 6;
    const l = Math.hypot(dx, dy, 1);
    const i4 = (y * size + x) * 4;
    img.data[i4] = (-dx / l * 0.5 + 0.5) * 255; img.data[i4 + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[i4 + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return cv;
}

// Grasbüschel (links) und Blumen (rechts) als Bild mit Transparenz
export function paintFoliageAtlas(seed = 77) {
  const W = 512, H = 256;
  const cv = canvas(W, H), g = cv.getContext('2d'), r = rng(seed);
  // Gras: geschwungene, spitze Halme
  const blade = (bx, by, tx, ty, w, c1, c2) => {
    const gr = g.createLinearGradient(bx, by, tx, ty);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr;
    const mx = (bx + tx) / 2 + (tx - bx) * 0.3, my = (by + ty) / 2;
    g.beginPath();
    g.moveTo(bx - w / 2, by);
    g.quadraticCurveTo(mx - w * 0.25, my, tx, ty);
    g.quadraticCurveTo(mx + w * 0.25, my, bx + w / 2, by);
    g.closePath(); g.fill();
  };
  for (let i = 0; i < 22; i++) {
    const bx = 128 + (r() - 0.5) * 120, tx = bx + (r() - 0.5) * 110, ty = 30 + r() * 120;
    const l = 55 + r() * 25;
    blade(bx, 256, tx, ty, 9 + r() * 8, `hsl(${100 + r() * 10},45%,${l - 28}%)`, `hsl(${84 + r() * 16},${55 + r() * 15}%,${l}%)`);
  }
  // Blumen: Stängel, Blätter, Blüten
  const ox = 256;
  for (let i = 0; i < 9; i++) {
    const bx = ox + 128 + (r() - 0.5) * 120, tx = bx + (r() - 0.5) * 70, ty = 70 + r() * 100;
    blade(bx, 256, tx, ty + 30, 7, 'hsl(105,40%,30%)', 'hsl(95,50%,58%)');
  }
  const blossomCols = ['#ff8fc8', '#ff6fb0', '#ffd84a', '#fff3e0', '#ff9cc8', '#c3a6ff'];
  for (let i = 0; i < 6; i++) {
    const x = ox + 40 + r() * 176, y = 50 + r() * 110;
    g.strokeStyle = 'hsl(100,45%,40%)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 30, (y + 256) / 2, ox + 128 + (r() - 0.5) * 60, 256); g.stroke();
    const c = pick(r, blossomCols), pr = 11 + r() * 7;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + r();
      g.fillStyle = c; g.beginPath(); g.ellipse(x + Math.cos(a) * pr * 0.8, y + Math.sin(a) * pr * 0.8, pr * 0.62, pr * 0.42, a, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#ffb21a'; g.beginPath(); g.arc(x, y, pr * 0.38, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(x - pr * 0.12, y - pr * 0.12, pr * 0.14, 0, Math.PI * 2); g.fill();
  }
  return cv;
}

// Leuchtender Runenkreis (auf Schwarz, für additives Leuchten)
export function paintRunes(size, hex, seed = 3) {
  const cv = canvas(size), g = cv.getContext('2d'), r = rng(seed);
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  const c = size / 2, s = size / 512;
  g.translate(c, c);
  g.strokeStyle = hex; g.fillStyle = hex;
  g.shadowColor = hex; g.shadowBlur = 14 * s;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const circle = (rad, w) => { g.lineWidth = w * s; g.beginPath(); g.arc(0, 0, rad * s, 0, Math.PI * 2); g.stroke(); };
  circle(238, 5); circle(222, 2); circle(160, 4); circle(146, 1.5);
  // Runen zwischen den Kreisen
  const n = 16;
  for (let i = 0; i < n; i++) {
    g.save();
    g.rotate((i / n) * Math.PI * 2);
    g.translate(0, -190 * s);
    g.lineWidth = 4 * s;
    g.beginPath();
    const strokes = 2 + Math.floor(r() * 3);
    for (let k = 0; k < strokes; k++) {
      const x1 = (r() - 0.5) * 22 * s, y1 = (r() - 0.5) * 30 * s, x2 = (r() - 0.5) * 22 * s, y2 = (r() - 0.5) * 30 * s;
      g.moveTo(x1, y1); g.lineTo(x2, y2);
    }
    g.stroke();
    g.restore();
  }
  // Stern in der Mitte
  g.lineWidth = 3 * s;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    g.beginPath(); g.moveTo(Math.cos(a) * 30 * s, Math.sin(a) * 30 * s); g.lineTo(Math.cos(a) * 140 * s, Math.sin(a) * 140 * s); g.stroke();
  }
  circle(30, 3);
  g.setTransform(1, 0, 0, 1, 0, 0);
  return cv;
}

// Startfeld-Kreis einer Mannschaft
export function paintSpawnRing(size, hex) {
  const cv = canvas(size), g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  const c = size / 2, s = size / 256;
  const gr = g.createRadialGradient(c, c, 0, c, c, c);
  gr.addColorStop(0, rgba(hex, 0.0)); gr.addColorStop(0.55, rgba(hex, 0.18)); gr.addColorStop(0.82, rgba(hex, 0.35)); gr.addColorStop(1, rgba(hex, 0));
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  g.strokeStyle = hex; g.shadowColor = hex; g.shadowBlur = 10 * s; g.lineWidth = 4 * s;
  g.beginPath(); g.arc(c, c, 100 * s, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2 * s;
  g.beginPath(); g.arc(c, c, 88 * s, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    g.save(); g.translate(c + Math.cos(a) * 112 * s, c + Math.sin(a) * 112 * s); g.rotate(a + Math.PI / 2);
    g.fillStyle = hex; g.beginPath(); g.moveTo(-7 * s, 0); g.lineTo(0, -9 * s); g.lineTo(7 * s, 0); g.closePath(); g.fill();
    g.restore();
  }
  return cv;
}

// Weicher runder Schatten unter Figuren
export function paintBlob(size = 64) {
  const cv = canvas(size), g = cv.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return cv;
}

// Weiche Verlaufsscheibe (Wasser-Transparenz)
export function paintPondAlpha(size = 128) {
  const cv = canvas(size), g = cv.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,0.92)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.8)'); gr.addColorStop(0.92, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return cv;
}

// ---------- Die große Arena-Karte ----------
// splat: R = Gras, G = Erde, B = Stein  ·  macro: Helligkeit/Farbton, Umgebungsschatten
export function paintArenaMaps(L, res = 1024) {
  const W = L.worldSize, ppm = res / W, half = res / 2;
  const P = (x, z) => [half + x * ppm, half - z * ppm];
  const r = rng(101);

  // --- Erde und Stein als Graustufen-Masken ---
  const dirt = canvas(res), dg = dirt.getContext('2d');
  const stone = canvas(res), sg = stone.getContext('2d');
  for (const c of [dg, sg]) { c.fillStyle = '#000'; c.fillRect(0, 0, res, res); c.globalCompositeOperation = 'lighter'; }
  const stamp = (g, x, z, rad, a) => { const [px, py] = P(x, z); softBlob(g, px, py, rad * ppm, 'rgba(255,255,255,1)', a); };

  // Hauptweg zwischen den Startfeldern (geschwungen)
  for (const path of L.paths || [L.path]) for (let i = 0; i < path.length - 1; i++) {
    const [x0, z0] = path[i], [x1, z1] = path[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0), steps = Math.ceil(len / 0.35);
    for (let s = 0; s < steps; s++) {
      const t = s / steps, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const w = 1.7 + fbm2(x * 0.25, z * 0.25, 3, 4) * 1.4;
      stamp(dg, x + (r() - 0.5) * 0.6, z + (r() - 0.5) * 0.6, w, 0.42);
    }
  }
  // Nebenwege zu den Kristallen
  for (const o of L.obstacles.filter((q) => q.kind === 'crystal')) {
    const steps = 30;
    for (let s = 0; s <= steps; s++) { const t = s / steps; stamp(dg, o.x * t + Math.sin(t * 6) * 0.5, o.z * t, 1.0 + r() * 0.4, 0.4); }
  }
  // Startfelder, Hindernisse, Rand
  for (const q of L.map.plazas || []) { stamp(sg, q.x, q.z, q.r, 0.75); stamp(dg, q.x, q.z, q.r * 1.15, 0.35); } // Insel: gepflasterte Plätze (Hafenstadt, Fabrik, Tempel)
  for (const sp of L.map.royale ? [] : Object.values(L.spawns)) { stamp(dg, sp.x, sp.z, 4.2, 0.9); stamp(sg, sp.x, sp.z, 2.5, 1.0); stamp(sg, sp.x, sp.z, 2.1, 0.8); }
  for (const o of L.obstacles) {
    if (o.kind === 'tree') stamp(dg, o.x, o.z, 2.0, 0.55);
    else stamp(dg, o.x, o.z, o.r * 1.9, 0.6);
  }
  const nEdge = Math.round(L.perim * 1.35);
  for (let i = 0; i < nEdge; i++) {
    const p = L.bp(r(), -1.2 + r() * 4);
    stamp(dg, p.x, p.z, 0.9 + r() * 1.5, 0.55);
  }
  // Waldboden außen
  const nForest = Math.round(L.perim * 5.9);
  for (let i = 0; i < nForest; i++) {
    const off = 3 + r() * 24, p = L.bp(r(), off);
    stamp(dg, p.x, p.z, 1.2 + r() * 2.4, 0.3 + Math.min(0.3, off * 0.02));
  }
  // vereinzelte kahle Stellen in der Wiese
  for (let i = 0; i < 26; i++) {
    const [x, z] = L.randInside(2, r);
    if (Math.hypot(x, z) < 4) continue;
    stamp(dg, x, z, 0.5 + r() * 0.9, 0.35);
  }
  // Steinsockel unter Türmen und Nexus
  for (const st of L.structures) {
    const big = st.kind === 'nexus';
    stamp(sg, st.x, st.z, big ? 3.4 : 2.3, 1); stamp(sg, st.x, st.z, big ? 3.0 : 2.0, 0.9);
    stamp(dg, st.x, st.z, big ? 4.6 : 3.4, 0.7);
  }
  // Teichgrund (Erde statt Gras unter dem Wasser) und Teichufer
  for (const p of L.ponds) stamp(dg, p.x, p.z, Math.max(p.rx, p.rz) * 1.05, 1);
  for (const p of L.ponds) {
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; stamp(dg, p.x + Math.cos(a) * (p.rx + 0.3), p.z + Math.sin(a) * (p.rz + 0.3), 0.9, 0.5); }
  }
  // Steinplatz in der Mitte mit unregelmäßigem Rand
  stamp(sg, 0, 0, 4.4, 1); stamp(sg, 0, 0, 4.0, 1);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; stamp(sg, Math.cos(a) * 4.2, Math.sin(a) * 4.2, 0.9 + r() * 0.7, 0.6); }
  stamp(dg, 0, 0, 6.2, 0.6);
  // alter, zerfallener Steinweg rund um die Arena
  const nRing = Math.round(L.perim * 2);
  for (let i = 0; i < nRing; i++) {
    const p = L.bp(i / nRing, 0.4 + (r() - 0.5) * 0.6);
    if (fbm2(p.x * 0.16, p.z * 0.16, 2, 8) < 0.42) continue;
    stamp(sg, p.x, p.z, 0.75 + r() * 0.4, 0.55);
  }
  // Trittsteine auf dem Hauptweg
  for (const path of L.paths || [L.path]) for (let i = 0; i < 9; i++) {
    const t = 0.12 + (i / 9) * 0.78, idx = Math.min(path.length - 2, Math.floor(t * (path.length - 1)));
    const f = t * (path.length - 1) - idx;
    const x = path[idx][0] + (path[idx + 1][0] - path[idx][0]) * f, z = path[idx][1] + (path[idx + 1][1] - path[idx][1]) * f;
    if (Math.hypot(x, z) < 6) continue;
    stamp(sg, x + (r() - 0.5), z + (r() - 0.5), 0.55, 0.9);
  }

  // --- zusammensetzen ---
  const dd = dg.getImageData(0, 0, res, res).data, sd = sg.getImageData(0, 0, res, res).data;
  const splat = canvas(res), spg = splat.getContext('2d');
  const simg = spg.createImageData(res, res);
  const grassW = new Float32Array(res * res), pathW = new Float32Array(res * res);
  const nF = coarseField(res, half, ppm, Math.max(1, Math.round(ppm * 0.25)), (wx, wz) => fbm2(wx * 0.35, wz * 0.35, 3, 12));
  for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) {
    const i = y * res + x, i4 = i * 4;
    const wx = (x - half) / ppm, wz = (half - y) / ppm;
    const n = nF(x, y);
    let s = Math.min(1, sd[i4] / 255 * 1.15);
    s = Math.min(1, Math.max(0, (s - 0.25) * 1.6 + (n - 0.5) * 0.5));
    let d = Math.min(1, dd[i4] / 255);
    d = Math.min(1, Math.max(0, (d - 0.15) * 1.5 + (n - 0.5) * 0.7));
    // 08.12.: ausgefranste Wegränder – am Rand wachsen einzelne Grasbüschel in den Weg
    const band = 1 - Math.min(1, Math.abs(d - 0.5) * 2.2);
    if (band > 0) d = Math.min(1, Math.max(0, d - band * (fbm2(wx * 2.6, wz * 2.6, 2, 77) - 0.45) * 0.95));
    d *= 1 - s;
    pathW[i] = d + s * 0.6;
    const gW = Math.max(0, 1 - s - d);
    grassW[i] = gW;
    simg.data[i4] = gW * 255; simg.data[i4 + 1] = d * 255; simg.data[i4 + 2] = s * 255; simg.data[i4 + 3] = 255;
  }
  spg.putImageData(simg, 0, 0);

  // Weg-Verteilung weich gezeichnet (≈0,8 m) – für die gemalte dunkle Wegkante und die hellere, ausgetretene Mitte
  const pw = canvas(res), pwg = pw.getContext('2d'), pwi = pwg.createImageData(res, res);
  for (let i = 0; i < pathW.length; i++) { const v = Math.min(255, pathW[i] * 255); pwi.data[i * 4] = pwi.data[i * 4 + 1] = pwi.data[i * 4 + 2] = v; pwi.data[i * 4 + 3] = 255; }
  pwg.putImageData(pwi, 0, 0);
  const pwb = softenCanvas(pw, Math.max(2, Math.round(0.8 * ppm / 1.6)));
  const pbd = pwb.getContext('2d').getImageData(0, 0, res, res).data;
  pw.width = pw.height = 0; pwb.width = pwb.height = 0;
  const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const green = !L.map.theme || ['forest', 'temple', 'archipel'].includes(L.map.theme);

  // --- Macro: Farbton, Umgebungsschatten ---
  const macro = canvas(res), mg = macro.getContext('2d');
  const mimg = mg.createImageData(res, res);
  const cs = Math.max(1, Math.round(ppm * 0.4));
  const edF = coarseField(res, half, ppm, cs, (wx, wz) => L.edge(wx, wz)), n1F = coarseField(res, half, ppm, cs, (wx, wz) => fbm2(wx * 0.08, wz * 0.08, 3, 21)), n2F = coarseField(res, half, ppm, cs, (wx, wz) => fbm2(wx * 0.2, wz * 0.2, 2, 33));
  for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) {
    const i4 = (y * res + x) * 4;
    const wx = (x - half) / ppm, wz = (half - y) / ppm;
    const rr = Math.hypot(wx, wz), ed = edF(x, y);
    const n1 = n1F(x, y), n2 = n2F(x, y);
    let k = 0.98 + (n1 - 0.5) * 0.3;
    // außen dunkler (Waldschatten)
    const edge = Math.min(1, Math.max(0, (ed - 1.5) / 14));
    k *= 1 - edge * 0.55;
    // Mitte etwas heller
    k *= 1 + Math.max(0, 1 - rr / 9) * 0.06;
    const warm = (n2 - 0.5) * 0.22;
    // Wege: dunkle, gemalte Kante auf der Grasseite, ausgetretene hellere Mitte
    const ii = i4 >> 2, dp = pathW[ii], dps = pbd[i4] / 255;
    const rim = Math.min(1, Math.max(0, (dps - dp * 0.75) * 2.6)) * (1 - ss(0.55, 0.9, dps));
    const core = Math.min(1, Math.max(0, dps * 1.6 - 0.6)) * ss(0.7, 0.98, dps);
    k *= (1 - rim * 0.42) * (1 + core * 0.07);
    // Gras etwas tiefer und blaugrüner (gemalter Wald statt Neon-Grün)
    const gw = green ? 1 - Math.min(1, dps) : 0;
    const base = 160 * k;
    mimg.data[i4] = Math.min(255, base * (1 + warm) * (1 - gw * 0.07)); mimg.data[i4 + 1] = Math.min(255, base * (1 + warm * 0.3) * (1 - gw * 0.04)); mimg.data[i4 + 2] = Math.min(255, base * (1 - warm - edge * 0.05) * (1 + gw * 0.03 - core * 0.03)); mimg.data[i4 + 3] = 255;
  }
  mg.putImageData(mimg, 0, 0);
  mg.globalCompositeOperation = 'multiply';
  const ao = (x, z, rad, strength) => {
    const [px, py] = P(x, z), v = Math.round(255 * (1 - strength));
    const gr = mg.createRadialGradient(px, py, 0, px, py, rad * ppm);
    gr.addColorStop(0, `rgb(${v},${v},${v + 6})`); gr.addColorStop(1, 'rgb(255,255,255)');
    mg.fillStyle = gr; mg.beginPath(); mg.arc(px, py, rad * ppm, 0, Math.PI * 2); mg.fill();
  };
  for (const o of L.obstacles) ao(o.x, o.z, o.kind === 'tree' ? 2.4 : o.r * 1.9, o.kind === 'tree' ? 0.45 : 0.5);
  for (const q of L.ringRocks) ao(q.x, q.z, q.s * 1.8, 0.45);
  for (const q of L.forest) ao(q.x, q.z, 2.6 * q.s, 0.35);
  for (const q of L.bushes) ao(q.x, q.z, 1.2 * q.s, 0.35);
  for (const b of L.brush || []) ao(b.x, b.z, Math.max(b.rx, b.rz) * 1.15, 0.42);
  for (const q of L.pillars) ao(q.x, q.z, 1.4, 0.4);
  for (const q of L.cliffs || []) ao(q.x, q.z, Math.max(q.w, q.d) * 0.95, 0.42);
  for (const q of L.braziers) ao(q.x, q.z, 0.9, 0.35);
  for (const q of L.structures) ao(q.x, q.z, q.kind === 'nexus' ? 3.6 : 2.6, 0.38);
  for (const p of L.ponds) { // nasses Ufer
    const [px, py] = P(p.x, p.z);
    mg.save(); mg.translate(px, py); mg.scale(1, p.rz / p.rx);
    const gr = mg.createRadialGradient(0, 0, 0, 0, 0, (p.rx + 1.1) * ppm);
    gr.addColorStop(0, 'rgb(70,92,108)'); gr.addColorStop(0.6, 'rgb(120,135,140)'); gr.addColorStop(0.8, 'rgb(165,160,150)'); gr.addColorStop(1, 'rgb(255,255,255)');
    mg.fillStyle = gr; mg.beginPath(); mg.arc(0, 0, (p.rx + 1.1) * ppm, 0, Math.PI * 2); mg.fill();
    mg.restore();
  }
  mg.globalCompositeOperation = 'source-over';
  // Pinselstriche: viele kurze, geschwungene Striche in hellen (Sonne) und dunklen (kühl) Tönen → gemalter Look
  const rs = rng(909), nS = Math.min(60000, Math.round(W * W * 1.6));
  mg.lineCap = 'round';
  for (let i = 0; i < nS; i++) {
    const x = (rs() - 0.5) * W, z = (rs() - 0.5) * W, [px, py] = P(x, z);
    const a = fbm2(x * 0.1, z * 0.1, 2, 41) * Math.PI * 2.2 + (rs() - 0.5) * 0.5;
    const ln = (0.5 + rs() * 1.1) * ppm, dx = Math.cos(a) * ln / 2, dy = Math.sin(a) * ln / 2;
    mg.strokeStyle = rs() < 0.5 ? `rgba(204,208,146,${0.05 + rs() * 0.06})` : `rgba(74,88,116,${0.05 + rs() * 0.06})`;
    mg.lineWidth = Math.max(1, (0.12 + rs() * 0.2) * ppm);
    mg.beginPath(); mg.moveTo(px - dx, py - dy); mg.lineTo(px + dx, py + dy); mg.stroke();
  }
  // warme Sonnenflecken (Licht fällt durch die Baumkronen)
  for (let i = 0, n = Math.round(W * W / 34); i < n; i++) {
    const x = (rs() - 0.5) * W, z = (rs() - 0.5) * W, [px, py] = P(x, z);
    mg.save(); mg.translate(px, py); mg.scale(1, 0.55 + rs() * 0.3);
    softBlob(mg, 0, 0, (0.9 + rs() * 1.6) * ppm, 'rgba(240,222,160,1)', 0.1 + rs() * 0.1);
    mg.restore();
  }
  const macroData = mg.getImageData(0, 0, res, res).data;

  return { splat, macro, grassW, macroData, res, ppm };
}

// Ersatz-Bodenbild, falls der Boden-Shader auf einem Gerät nicht läuft
export function compositeFallback(maps, avg) {
  const { res, splat, macroData } = maps;
  const sd = splat.getContext('2d').getImageData(0, 0, res, res).data;
  const cv = canvas(res), g = cv.getContext('2d'), img = g.createImageData(res, res);
  for (let i = 0; i < sd.length; i += 4) {
    const gw = sd[i] / 255, dw = sd[i + 1] / 255, sw = sd[i + 2] / 255;
    for (let k = 0; k < 3; k++) {
      const c = avg.grass[k] * gw + avg.dirt[k] * dw + avg.stone[k] * sw;
      img.data[i + k] = Math.min(255, c * (macroData[i + k] / 255) * 1.6 * 255);
    }
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return cv;
}

// Pinselstrich-Textur für Nadeln und Blätter (hell, wird mit der Baumfarbe multipliziert)
export function paintLeafTile(size = 256, seed = 61) {
  const cv = canvas(size), g = cv.getContext('2d'), r = rng(seed);
  g.fillStyle = 'rgb(206,214,196)'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 30; i++) {
    const x = r() * size, y = r() * size;
    wrap(size, x, y, 50, (px, py) => softBlob(g, px, py, 25 + r() * 25, r() < 0.5 ? 'rgba(255,255,240,1)' : 'rgba(120,140,110,1)', 0.25));
  }
  g.lineCap = 'round';
  // hängende Zweige: kurze, nach unten gebogene Striche, erst dunkler Schatten, dann helle Kante
  const n = Math.round(size * size / 70);
  for (let i = 0; i < n; i++) {
    const x = r() * size, y = r() * size, len = 7 + r() * 10, dir = r() < 0.5 ? -1 : 1;
    wrap(size, x, y, 22, (px, py) => {
      g.strokeStyle = 'rgba(40,60,40,0.42)'; g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(px, py + 2); g.quadraticCurveTo(px + dir * len * 0.6, py + 1, px + dir * len, py + len * 0.75 + 2); g.stroke();
      g.strokeStyle = `rgba(255,255,235,${0.35 + r() * 0.35})`; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + dir * len * 0.6, py - 1, px + dir * len, py + len * 0.75); g.stroke();
    });
  }
  return cv;
}

// Warmer Lichtschein auf dem Boden (für Laternen)
export function paintGlow(size = 128, hex = '#ff9a3a') {
  const cv = canvas(size), g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, rgba(hex, 1)); gr.addColorStop(0.35, rgba(hex, 0.45)); gr.addColorStop(1, rgba(hex, 0));
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return cv;
}

// Flache Bodendetails (4×2 Felder à 256 px): Laub, Klee, Moos, Zweige, Kiesel, Steinplatten, Gänseblümchen, Wurzeln
export const DECAL_KINDS = ['leaves', 'clover', 'moss', 'twigs', 'pebbles', 'slabs', 'daisies', 'roots'];
export function paintDecalAtlas(seed = 404) {
  const C = 256, cv = canvas(C * 4, C * 2), g = cv.getContext('2d'), r = rng(seed);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * C, Math.floor(i / 4) * C); g.beginPath(); g.rect(0, 0, C, C); g.clip(); fn(); g.restore(); };
  const inDisc = () => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 95; return [128 + Math.cos(a) * d, 128 + Math.sin(a) * d]; };
  const leaf = (x, y, len, w, ang, c1, c2) => {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = 'rgba(30,20,10,0.35)'; g.beginPath(); g.ellipse(2, 3, len, w, 0, 0, Math.PI * 2); g.fill();
    const gr = g.createLinearGradient(-len, 0, len, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(0, -w * 1.6, len, 0); g.quadraticCurveTo(0, w * 1.6, -len, 0); g.fill();
    g.strokeStyle = 'rgba(40,25,10,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-len * 0.9, 0); g.lineTo(len * 0.9, 0); g.stroke();
    g.restore();
  };
  // 0 Laub
  cell(0, () => { for (let i = 0; i < 26; i++) { const [x, y] = inDisc(); const c = pick(r, [['#7a4a1c', '#c8822e'], ['#8a5a1a', '#e0b040'], ['#5a6a24', '#9aa83a'], ['#6e2e18', '#c0562a']]); leaf(x, y, 12 + r() * 10, 5 + r() * 3, r() * 6.3, c[0], c[1]); } });
  // 1 Klee
  cell(1, () => {
    for (let i = 0; i < 30; i++) {
      const [x, y] = inDisc(), s = 6 + r() * 4;
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + r(), lx = x + Math.cos(a) * s, ly = y + Math.sin(a) * s;
        g.fillStyle = 'rgba(20,50,20,0.35)'; g.beginPath(); g.arc(lx + 1.5, ly + 2, s, 0, Math.PI * 2); g.fill();
        g.fillStyle = pick(r, ['#3f8a34', '#4c9a3c', '#357a2e']); g.beginPath(); g.arc(lx, ly, s, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(200,240,160,0.35)'; g.beginPath(); g.arc(lx - 1.5, ly - 1.5, s * 0.45, 0, Math.PI * 2); g.fill();
      }
    }
  });
  // 2 Moos
  cell(2, () => {
    for (let i = 0; i < 70; i++) { const [x, y] = inDisc(); g.fillStyle = pick(r, ['rgba(70,120,45,0.85)', 'rgba(90,140,55,0.85)', 'rgba(55,100,40,0.85)']); g.beginPath(); g.arc(x, y, 6 + r() * 14, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 200; i++) { const [x, y] = inDisc(); g.fillStyle = `rgba(${150 + r() * 60},${190 + r() * 40},90,0.8)`; g.fillRect(x, y, 2, 2); }
  });
  // 3 Zweige
  cell(3, () => {
    for (let i = 0; i < 9; i++) {
      const [x, y] = inDisc(), a = r() * Math.PI, l = 30 + r() * 50, ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l;
      g.strokeStyle = 'rgba(25,15,8,0.4)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 2, y + 3); g.lineTo(ex + 2, ey + 3); g.stroke();
      g.strokeStyle = pick(r, ['#5a3a22', '#6e4a2c', '#4a3020']); g.lineWidth = 3.5; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
      const bx = (x + ex) / 2, by = (y + ey) / 2; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + 0.7) * l * 0.3, by + Math.sin(a + 0.7) * l * 0.3); g.stroke();
    }
  });
  // 4 Kiesel
  cell(4, () => {
    for (let i = 0; i < 28; i++) {
      const [x, y] = inDisc(), rx = 4 + r() * 9, ry = rx * (0.6 + r() * 0.3), rot = r() * 3;
      g.fillStyle = 'rgba(30,24,18,0.5)'; g.beginPath(); g.ellipse(x + 2, y + 3, rx, ry, rot, 0, Math.PI * 2); g.fill();
      g.fillStyle = pick(r, ['#8e877a', '#a39b8b', '#7c7a74', '#b0a690']); g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,250,235,0.35)'; g.beginPath(); g.ellipse(x - rx * 0.3, y - ry * 0.3, rx * 0.45, ry * 0.35, rot, 0, Math.PI * 2); g.fill();
    }
  });
  // 5 Steinplatten-Bruchstücke
  cell(5, () => {
    for (let i = 0; i < 6; i++) {
      const [x, y] = inDisc(), n = 5 + Math.floor(r() * 3), rad = 18 + r() * 18, pts = [];
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + r() * 0.5; pts.push([x + Math.cos(a) * rad * (0.7 + r() * 0.4), y + Math.sin(a) * rad * (0.7 + r() * 0.4)]); }
      g.fillStyle = 'rgba(30,26,20,0.55)'; g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px + 3, py + 4) : g.moveTo(px + 3, py + 4))); g.fill();
      g.fillStyle = pick(r, ['#a59d8e', '#9b9487', '#b2a994']); g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,250,235,0.35)'; g.lineWidth = 2; g.stroke();
      g.strokeStyle = 'rgba(60,55,45,0.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); g.lineTo(x + (r() - 0.5) * 10, y + (r() - 0.5) * 10); g.stroke();
    }
  });
  // 6 Gänseblümchen
  cell(6, () => {
    for (let i = 0; i < 16; i++) {
      const [x, y] = inDisc(), c = pick(r, ['#ffffff', '#fff3c0', '#ffc0e0']);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.fillStyle = c; g.beginPath(); g.ellipse(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 4, 2, a, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#ffc21a'; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    }
  });
  // 7 Wurzeln
  cell(7, () => {
    for (let i = 0; i < 6; i++) {
      let x = 128, y = 128, a = (i / 6) * Math.PI * 2 + r() * 0.5, w = 9;
      for (let s = 0; s < 8; s++) {
        const nx = x + Math.cos(a) * 14, ny = y + Math.sin(a) * 14;
        g.strokeStyle = 'rgba(20,12,6,0.45)'; g.lineWidth = w + 2; g.beginPath(); g.moveTo(x + 2, y + 3); g.lineTo(nx + 2, ny + 3); g.stroke();
        g.strokeStyle = '#5e3e26'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        x = nx; y = ny; a += (r() - 0.5) * 0.7; w = Math.max(2, w * 0.82);
      }
    }
  });
  return cv;
}

// Gemalte Tannen-Nadeln: Reihen aus hängenden Nadelbüscheln, unten ein fransiger Rand mit Lücken.
// Hell gemalt – die Baumfarbe kommt aus der Form (wird multipliziert). Nahtlos in der Breite.
export function paintPineTile(size = 256, seed = 71) {
  const cv = canvas(size), g = cv.getContext('2d'), r = rng(seed);
  const fringe = Math.round(size * 0.2), bodyEnd = size - fringe;
  g.fillStyle = 'rgb(150,166,140)'; g.fillRect(0, 0, size, bodyEnd);
  g.lineCap = 'round';
  const clump = (x, y, len, spread, n) => {
    wrap(size, x, y, len + 4, (px, py) => {
      for (let k = 0; k < n; k++) { // Schatten unter dem Büschel
        const a = Math.PI / 2 + (r() - 0.5) * spread, l = len * (0.7 + r() * 0.35);
        g.strokeStyle = 'rgba(38,52,40,0.55)'; g.lineWidth = 3.6;
        g.beginPath(); g.moveTo(px + 1, py + 3); g.lineTo(px + 1 + Math.cos(a) * l, py + 3 + Math.sin(a) * l); g.stroke();
      }
      for (let k = 0; k < n; k++) { // Nadeln, oben hell
        const a = Math.PI / 2 + (r() - 0.5) * spread, l = len * (0.6 + r() * 0.4);
        const lite = 175 + r() * 70;
        g.strokeStyle = `rgba(${lite - 10},${lite},${lite - 25},0.9)`; g.lineWidth = 2.8;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke();
      }
    });
  };
  // Reihen von oben nach unten, versetzt
  let row = 0;
  for (let y = -10; y < bodyEnd - 14; y += 30, row++) {
    for (let x = (row % 2) * 21; x < size; x += 42) clump(x + (r() - 0.5) * 10, y + (r() - 0.5) * 8, 30 + r() * 8, 1.4, 12);
  }
  // unterste Reihe ragt in den durchsichtigen Rand → fransige, hängende Spitzen
  for (let x = 0; x < size; x += 21) clump(x + (r() - 0.5) * 8, bodyEnd - 16 + (r() - 0.5) * 6, fringe + 8 + r() * 8, 0.8, 8);
  return cv;
}

// Bild mit Transparenz für die Grafikkarte vorbereiten: Zeilen umdrehen (oben im Bild = oben am Objekt)
// und durchsichtige Pixel mit Nachbarfarbe füllen, damit aus der Entfernung keine dunklen Säume entstehen.
export function toRawRGBA(cv, fill) {
  const w = cv.width, h = cv.height, src = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = h - 1 - y;
    for (let x = 0; x < w; x++) {
      const i = (sy * w + x) * 4, o = (y * w + x) * 4, a = src[i + 3], t = Math.min(1, a / 200);
      out[o] = src[i] * t + fill[0] * (1 - t); out[o + 1] = src[i + 1] * t + fill[1] * (1 - t); out[o + 2] = src[i + 2] * t + fill[2] * (1 - t); out[o + 3] = a;
    }
  }
  return { data: out, w, h };
}
