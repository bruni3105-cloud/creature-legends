// Eingebranntes Licht für alle Karten (08.12.2026): Beim Kartenbau werden alle festen Teile (Bäume, Felsen, Mauern,
// Säulen, Gebüsch …) entlang der Sonne auf den Boden „projiziert“ und als weiche, kühl-blaue Schatten ins große
// Bodenbild gemalt – dazu dunkle Stellen direkt am Fuß (Umgebungsschatten). Danach brauchen diese Teile keine
// Live-Schatten mehr (spart auf dem Handy Rechenzeit); Kreaturen, Minions und Türme werfen weiter echte Schatten.
// Reines Canvas-Zeichnen, ohne Babylon.

const SUN = [0.55, 0.3]; // so weit wandert der Schatten pro Meter Höhe (x, z) – Sonne aus arena.js (0.55, -1, 0.3)

function cv(w) { const c = document.createElement('canvas'); c.width = c.height = w; return c; }

// weich machen: schrittweise verkleinern und wieder vergrößern (geht in jedem Browser, auch ohne ctx.filter)
function soften(src, factor, keep) {
  const res = src.width; let cur = src, w = res;
  const tmp = [];
  while (w > res / factor && w > 16) {
    const n = cv(Math.max(16, Math.round(w / 2))); const g = n.getContext('2d');
    g.imageSmoothingEnabled = true; g.drawImage(cur, 0, 0, n.width, n.height);
    tmp.push(n); cur = n; w = n.width;
  }
  const out = cv(res), og = out.getContext('2d');
  og.imageSmoothingEnabled = true; og.imageSmoothingQuality = 'high';
  og.drawImage(cur, 0, 0, res, res);
  for (const t of tmp) { t.width = t.height = 0; }
  keep?.push(out);
  return out;
}

// sources: [{ pos (Float32Array, xyz), ind, mats? (Float32Array, je 16 = eine Babylon-Matrix), leaf? }]
// macro: Leinwand des großen Bodenbilds (wird verändert). W = Kartengröße in Metern.
export function bakeShadows(macro, W, sources, opts = {}) {
  const full = macro.width, res = Math.round(full / (opts.down || 2)), ppm = res / W, half = res / 2; // 08.12.: halbe Auflösung reicht (wird ohnehin weich gemacht) → schneller
  const solid = cv(res), leaf = cv(res), foot = cv(res);
  const gS = solid.getContext('2d'), gL = leaf.getContext('2d'), gF = foot.getContext('2d');
  for (const g of [gS, gL, gF]) g.fillStyle = '#000';
  let tris = 0;
  const one = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  for (const src of sources) {
    const P = src.pos, I = src.ind, mats = src.mats || one, n = mats.length / 16;
    const g = src.leaf ? gL : gS;
    const nv = P.length / 3;
    const wx = new Float32Array(nv), wy = new Float32Array(nv), wz = new Float32Array(nv);
    for (let k = 0; k < n; k++) {
      const m = mats.subarray(k * 16, k * 16 + 16);
      for (let i = 0; i < nv; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        wx[i] = x * m[0] + y * m[4] + z * m[8] + m[12];
        wy[i] = x * m[1] + y * m[5] + z * m[9] + m[13];
        wz[i] = x * m[2] + y * m[6] + z * m[10] + m[14];
      }
      g.beginPath(); gF.beginPath();
      let cnt = 0, fcnt = 0;
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t], b = I[t + 1], c = I[t + 2];
        const ya = Math.max(0, wy[a]), yb = Math.max(0, wy[b]), yc = Math.max(0, wy[c]);
        const ax = half + (wx[a] + ya * SUN[0]) * ppm, ay = half - (wz[a] + ya * SUN[1]) * ppm;
        let bx = half + (wx[b] + yb * SUN[0]) * ppm, by = half - (wz[b] + yb * SUN[1]) * ppm;
        let cx = half + (wx[c] + yc * SUN[0]) * ppm, cy = half - (wz[c] + yc * SUN[1]) * ppm;
        const ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (ar < 0) { const tx = bx, ty = by; bx = cx; by = cy; cx = tx; cy = ty; } // alle gleich herum → keine Löcher beim Füllen
        g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.closePath();
        if (++cnt >= 3000) { g.fill(); g.beginPath(); cnt = 0; }
        if (!src.leaf && Math.min(wy[a], wy[b], wy[c]) < 0.35) { // Fuß: senkrecht nach unten
          const px = [half + wx[a] * ppm, half - wz[a] * ppm, half + wx[b] * ppm, half - wz[b] * ppm, half + wx[c] * ppm, half - wz[c] * ppm];
          const ar2 = (px[2] - px[0]) * (px[5] - px[1]) - (px[4] - px[0]) * (px[3] - px[1]);
          if (ar2 < 0) { gF.moveTo(px[0], px[1]); gF.lineTo(px[4], px[5]); gF.lineTo(px[2], px[3]); } else { gF.moveTo(px[0], px[1]); gF.lineTo(px[2], px[3]); gF.lineTo(px[4], px[5]); }
          gF.closePath();
          if (++fcnt >= 3000) { gF.fill(); gF.beginPath(); fcnt = 0; }
        }
        tris++;
      }
      g.fill(); gF.fill();
    }
  }
  // weich machen: Halbschatten (ca. 0,3 m), Blätter etwas weicher, Fuß-Schatten deutlich weicher
  const keep = [];
  const sSoft = soften(solid, 2, keep), lSoft = soften(leaf, 3, keep), fSoft = soften(foot, 8, keep);
  const shade = cv(res), sh = shade.getContext('2d');
  sh.fillStyle = '#fff'; sh.fillRect(0, 0, res, res);
  const tint = (mask, color, alpha) => {
    const mg = mask.getContext('2d');
    mg.globalCompositeOperation = 'source-in'; mg.fillStyle = color; mg.fillRect(0, 0, res, res); mg.globalCompositeOperation = 'source-over';
    sh.globalAlpha = alpha; sh.drawImage(mask, 0, 0); sh.globalAlpha = 1;
  };
  const SH = opts.shadowColor || 'rgb(104,118,162)';
  tint(lSoft, SH, opts.leafAlpha ?? 0.86);
  tint(sSoft, SH, 1);
  sh.globalCompositeOperation = 'multiply';
  tint(fSoft, opts.footColor || 'rgb(120,116,108)', opts.footAlpha ?? 0.55);
  sh.globalCompositeOperation = 'source-over';
  const g = macro.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.globalCompositeOperation = 'multiply'; g.drawImage(shade, 0, 0, full, full); g.globalCompositeOperation = 'source-over';
  for (const c of [solid, leaf, foot, shade, ...keep]) { c.width = c.height = 0; } // Speicher sofort frei (iPhone)
  return { tris };
}
