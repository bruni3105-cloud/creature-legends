// 3D-Engine starten und Qualitätsstufen verwalten.
export const QUALITY = {
  // grass: Anteil der Grasbüschel · motes: schwebende Lichtpünktchen · post: Bloom + Kantenglättung
  low: { label: 'Niedrig', ratio: 1, shadows: false, glow: false, particles: 0.5, grass: 0.3, motes: false, post: false },
  mid: { label: 'Mittel', ratio: 1.5, shadows: true, shadowHigh: false, glow: true, glowSize: 256, particles: 0.8, grass: 0.65, motes: true, post: false },
  high: { label: 'Hoch', ratio: 2, shadows: true, shadowHigh: true, glow: true, glowSize: 512, particles: 1, grass: 1, motes: true, post: true },
};

export function createEngine(canvas) {
  const BJ = window.BABYLON;
  const engine = new BJ.Engine(canvas, true, { stencil: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }, false);
  engine.enableOfflineSupport = false;
  return engine;
}

export function isTouchDevice() {
  return matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
}

// Startstufe: Handy „Mittel“ (im Technik-Test auf dem iPhone flüssig), PC „Hoch“
export function defaultQuality() {
  try { const q = localStorage.getItem('cl-quality'); if (q && QUALITY[q]) return q; } catch (e) { /* kein Speicher verfügbar */ }
  return isTouchDevice() ? 'mid' : 'high';
}

export function applyQuality(engine, world, level) {
  const q = QUALITY[level];
  const dpr = window.devicePixelRatio || 1;
  engine.setHardwareScalingLevel(1 / Math.min(dpr, q.ratio));
  world.arena.setShadows(q.shadows, q.shadowHigh);
  world.arena.setGlow(q.glow, q.glowSize);
  world.effects.particleScale = q.particles;
  world.arena.setDetail?.(q);
  world.atmo?.setQuality(q);
  try { localStorage.setItem('cl-quality', level); } catch (e) { /* egal */ }
  return q;
}
