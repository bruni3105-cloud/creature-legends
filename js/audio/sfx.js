// Soundeffekte – komplett per Code erzeugt (keine Audiodateien nötig).
// Jedes Element klingt anders: Feuer faucht, Wasser platscht, Pflanze raschelt, Luft rauscht, Boden rumpelt,
// Geist hallt, Elektro zischt, Drache klingt wie Kristall, Eis klirrt, Kampf schlägt dumpf zu.
// Lautstärke nach Entfernung zur Kamera und links/rechts verteilt (Stereo). Zu viele gleichzeitige Töne werden ausgedünnt.

const LS = 'cl-sound';
let ctx = null, master = null, noiseBuf = null, musicBus = null;
let shift = 0; // nur für die Klangprobe (Töne nacheinander vorausplanen)
let settings = { level: 2 }; // 0 = aus, 1 = leise, 2 = normal
try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s && typeof s.level === 'number') settings = s; } catch (e) { /* egal */ }
const VOL = [0, 0.35, 0.8];

export function soundLevel() { return settings.level; }
export function setSoundLevel(l) {
  settings.level = l;
  try { localStorage.setItem(LS, JSON.stringify(settings)); } catch (e) { /* egal */ }
  if (master) master.gain.value = VOL[l];
}

// Der Browser erlaubt Ton erst nach der ersten Berührung → beim ersten Tippen starten
function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = VOL[settings.level];
  const pre = ctx.createGain(); pre.gain.value = 3.2; // Handy-Lautsprecher sind leise → kräftig verstärken …
  const comp = ctx.createDynamicsCompressor(); // … und Spitzen begrenzen, wenn viel gleichzeitig passiert
  comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 10; comp.attack.value = 0.003; comp.release.value = 0.15;
  const clip = ctx.createWaveShaper(); // weiche Begrenzung: nie hart übersteuern
  const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6) * 0.92; }
  clip.curve = curve;
  master.connect(pre); pre.connect(comp); comp.connect(clip); clip.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = 1; musicBus.connect(pre); // Musik: eigene Lautstärke, gleicher Begrenzer
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
// iPhone: (1) Ton darf nur bei „touchend“/„click“ starten – nicht bei „pointerdown“ (dann bleibt er stumm).
// Deshalb bei jedem Tippen erneut versuchen, bis der Ton wirklich läuft.
// (2) Steht das iPhone auf „lautlos“, ist Web-Ton sonst stumm. Spiele-Modus („playback“) + ein stummes
// Audio-Element im Hintergrund sorgen dafür, dass man den Ton trotzdem hört (wie bei anderen Spielen).
let silentEl = null;
function silentWav() {
  const n = 4410, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let bin = ''; for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
  return 'data:audio/wav;base64,' + btoa(bin);
}
function iosUnmute() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* egal */ }
  try {
    if (!silentEl) {
      silentEl = document.createElement('audio');
      silentEl.setAttribute('playsinline', ''); silentEl.setAttribute('x-webkit-airplay', 'deny');
      silentEl.disableRemotePlayback = true; silentEl.loop = true; silentEl.src = silentWav();
      document.addEventListener('visibilitychange', () => { if (document.hidden) silentEl.pause(); else if (settings.level) silentEl.play().catch(() => {}); });
    }
    if (silentEl.paused) silentEl.play().catch(() => {});
  } catch (e) { /* egal */ }
}
export function audioState() { return ctx ? ctx.state : 'nicht gestartet'; }
export function unlockAudio() {
  const tryStart = () => {
    if (!ensure()) return;
    iosUnmute();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (ctx.state === 'running') for (const ev of ['touchend', 'click', 'keydown']) window.removeEventListener(ev, tryStart, true);
  };
  for (const ev of ['touchend', 'click', 'keydown']) window.addEventListener(ev, tryStart, true);
}

// Für die Musik (music.js): Kontext, eigener Ausgang und Rauschen
export function audioOut() { if (!ensure()) return null; return { ctx, bus: musicBus, noiseBuf }; }

// ---------- Bausteine ----------
// Ausgang mit Lautstärke und Stereo-Position
// Jeder Klang bekommt einen eigenen Ausgang; nach 3 s wird er wieder abgehängt (sonst sammeln sich auf dem
// iPhone tausende Knoten an und das Gerät stürzt ab). Höchstens 20 Klänge gleichzeitig.
let live = 0;
export const audioStats = () => ({ live, nodes: nodeCount });
let nodeCount = 0;
function out(vol, pan) {
  const g = ctx.createGain(); g.gain.value = vol;
  let p = null;
  if (ctx.createStereoPanner && pan) { p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); p.connect(master); }
  else g.connect(master);
  live++;
  setTimeout(() => { live--; try { g.disconnect(); p?.disconnect(); } catch (e) { /* egal */ } }, shift ? 60000 : 3000);
  return g;
}
const busy = () => live >= 20;
// Quelle zu Ende → alle Knoten dieses Tons abhängen
function cleanup(src, ...nodes) {
  nodeCount += nodes.length + 1;
  src.onended = () => { nodeCount -= nodes.length + 1; try { src.disconnect(); for (const n of nodes) n.disconnect(); } catch (e) { /* egal */ } };
}
// Ton mit Hüllkurve (Anschlag, Ausklingen) und Tonhöhen-Verlauf
function tone(dest, { type = 'sine', f0 = 440, f1 = f0, t = 0, dur = 0.2, a = 0.005, vol = 0.5, detune = 0 }) {
  const n = ctx.currentTime + t + shift;
  const o = ctx.createOscillator(); o.type = type; o.detune.value = detune;
  o.frequency.setValueAtTime(f0, n); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), n + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(vol, n + a); g.gain.exponentialRampToValueAtTime(0.0001, n + dur);
  o.connect(g); g.connect(dest); o.start(n); o.stop(n + dur + 0.05);
  cleanup(o, g);
}
// Rauschen durch einen Filter (Fauchen, Rauschen, Rumpeln, Platschen)
function noise(dest, { t = 0, dur = 0.3, a = 0.01, vol = 0.5, type = 'bandpass', f0 = 1000, f1 = f0, q = 1 }) {
  const n = ctx.currentTime + t + shift;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, n); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), n + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(Math.min(1.5, vol * 3), n + a); g.gain.exponentialRampToValueAtTime(0.0001, n + dur); // gefiltertes Rauschen verliert viel Lautstärke
  s.connect(f); f.connect(g); g.connect(dest); s.start(n, Math.random() * 0.5); s.stop(n + dur + 0.05);
  cleanup(s, f, g);
}

// ---------- Klänge je Element: Attacke (big = Spezialattacke/Ultimate) ----------
const CAST = {
  F(d, big) { noise(d, { dur: big ? 0.7 : 0.35, vol: 0.6, f0: 500, f1: 2400, q: 0.8 }); noise(d, { t: 0.05, dur: big ? 0.6 : 0.3, vol: 0.25, type: 'lowpass', f0: 300, f1: 120 }); },
  W(d, big) { noise(d, { dur: 0.3, vol: 0.5, type: 'lowpass', f0: 1800, f1: 300 }); for (let i = 0; i < (big ? 5 : 3); i++) tone(d, { f0: 500 + i * 140, f1: 900 + i * 200, t: 0.04 + i * 0.05, dur: 0.08, vol: 0.18 }); },
  P(d, big) { for (let i = 0; i < (big ? 6 : 3); i++) noise(d, { t: i * 0.05, dur: 0.09, vol: 0.35, type: 'highpass', f0: 2500 + i * 300, q: 0.7 }); tone(d, { f0: 260, f1: 180, dur: 0.18, vol: 0.12, type: 'triangle' }); },
  L(d, big) { noise(d, { dur: big ? 0.8 : 0.4, a: 0.08, vol: 0.55, f0: 400, f1: big ? 3000 : 1800, q: 4 }); noise(d, { t: 0.1, dur: 0.35, a: 0.05, vol: 0.25, f0: 1800, f1: 700, q: 5 }); },
  G(d, big) { tone(d, { f0: 110, f1: 40, dur: big ? 0.6 : 0.35, vol: 0.8 }); noise(d, { dur: big ? 0.6 : 0.3, vol: 0.5, type: 'lowpass', f0: 600, f1: 90 }); },
  S(d, big) { tone(d, { f0: 330, f1: 220, dur: big ? 0.9 : 0.5, a: 0.08, vol: 0.22, type: 'sine', detune: 15 }); tone(d, { f0: 336, f1: 210, dur: big ? 0.9 : 0.5, a: 0.08, vol: 0.18, type: 'triangle', detune: -20 }); noise(d, { dur: 0.5, a: 0.1, vol: 0.15, f0: 800, f1: 400, q: 2 }); },
  E(d, big) { tone(d, { type: 'square', f0: 1400, f1: 160, dur: big ? 0.35 : 0.18, vol: 0.18 }); for (let i = 0; i < (big ? 6 : 3); i++) noise(d, { t: i * 0.035, dur: 0.03, vol: 0.4, type: 'highpass', f0: 3000 }); },
  D(d, big) { [880, 1320, 1760, big ? 2640 : 0].filter(Boolean).forEach((f, i) => tone(d, { f0: f, dur: 0.4 + i * 0.1, t: i * 0.03, vol: 0.14, type: 'triangle' })); noise(d, { dur: 0.25, vol: 0.15, type: 'highpass', f0: 5000 }); },
  I(d, big) { for (let i = 0; i < (big ? 6 : 4); i++) tone(d, { f0: 2000 + Math.random() * 2500, dur: 0.12, t: i * 0.04, vol: 0.12 }); noise(d, { dur: 0.3, vol: 0.25, type: 'highpass', f0: 4000, f1: 6000 }); },
  K(d, big) { tone(d, { f0: 160, f1: 50, dur: big ? 0.35 : 0.2, vol: 0.8 }); noise(d, { dur: 0.06, vol: 0.5, type: 'bandpass', f0: 1800, q: 1.5 }); },
  N(d) { noise(d, { dur: 0.12, vol: 0.25, f0: 1200, q: 1 }); },
};
// Treffer (kürzer, je Element etwas anders gefärbt)
const HIT_F = { F: 900, W: 600, P: 1400, L: 1800, G: 300, S: 700, E: 2600, D: 2000, I: 3000, K: 500, N: 800 };

// ---------- Allgemeine Klänge ----------
const SOUNDS = {
  levelUp(d) { [523, 659, 784].forEach((f, i) => tone(d, { f0: f, t: i * 0.07, dur: 0.25, vol: 0.2, type: 'triangle' })); },
  evolve(d) { noise(d, { dur: 1.2, a: 0.4, vol: 0.3, f0: 300, f1: 4000, q: 2 }); [392, 523, 659, 784, 1047].forEach((f, i) => tone(d, { f0: f, t: 0.5 + i * 0.09, dur: 0.7, vol: 0.18, type: 'triangle' })); },
  lavaWarn(d) { noise(d, { dur: 1.4, a: 1.1, vol: 0.22, type: 'lowpass', f0: 120, f1: 380, q: 3 }); tone(d, { f0: 55, f1: 80, dur: 1.4, vol: 0.18, type: 'sine' }); },
  avalWarn(d) { noise(d, { dur: 2.4, a: 2, vol: 0.25, type: 'lowpass', f0: 150, f1: 600 }); },
  avalHit(d) { noise(d, { dur: 1.2, vol: 0.5, type: 'lowpass', f0: 1200, f1: 100 }); tone(d, { f0: 70, f1: 30, dur: 0.9, vol: 0.3, type: 'sine' }); },
  shrine(d) { tone(d, { f0: 600, f1: 1400, dur: 0.4, vol: 0.12, type: 'sine' }); noise(d, { dur: 0.5, vol: 0.12, type: 'bandpass', f0: 1200, f1: 3000, q: 1.2 }); },
  monumentSpawn(d) { noise(d, { dur: 0.25, vol: 0.4, type: 'highpass', f0: 3000, f1: 800 }); tone(d, { t: 0.05, f0: 80, f1: 40, dur: 1.2, vol: 0.3, type: 'sawtooth' }); },
  altarReady(d) { tone(d, { f0: 523, f1: 523, dur: 0.5, vol: 0.12, type: 'sine' }); tone(d, { t: 0.15, f0: 784, f1: 784, dur: 0.6, vol: 0.1, type: 'sine' }); tone(d, { t: 0.3, f0: 1046, f1: 1046, dur: 0.8, vol: 0.08, type: 'triangle' }); },
  altarTaken(d) { tone(d, { f0: 392, f1: 392, dur: 0.25, vol: 0.14, type: 'triangle' }); tone(d, { t: 0.12, f0: 523, f1: 523, dur: 0.25, vol: 0.14, type: 'triangle' }); tone(d, { t: 0.24, f0: 659, f1: 659, dur: 0.6, vol: 0.14, type: 'triangle' }); },
  monsoonStart(d) { noise(d, { dur: 3.5, a: 1.5, vol: 0.22, type: 'highpass', f0: 1800, f1: 1400 }); tone(d, { t: 0.4, f0: 70, f1: 45, dur: 1.6, vol: 0.2, type: 'sine' }); },
  caveJump(d) { tone(d, { f0: 300, f1: 1200, dur: 0.35, vol: 0.12, type: 'sine' }); tone(d, { t: 0.08, f0: 900, f1: 1800, dur: 0.3, vol: 0.08, type: 'triangle' }); noise(d, { dur: 0.4, vol: 0.12, type: 'bandpass', f0: 2500, f1: 5000, q: 2 }); },
  stormStart(d) { noise(d, { dur: 3.0, a: 1.2, vol: 0.3, type: 'bandpass', f0: 400, f1: 900, q: 0.8 }); noise(d, { t: 1, dur: 2.5, vol: 0.18, type: 'highpass', f0: 2500, f1: 1500 }); },
  rockWarn(d) { tone(d, { f0: 1500, f1: 300, dur: 1.4, vol: 0.06, type: 'sine' }); noise(d, { dur: 1.4, a: 1.2, vol: 0.08, type: 'bandpass', f0: 3000, f1: 600, q: 2 }); }, // Pfeifen beim Fallen
  rockHit(d) { noise(d, { dur: 0.5, vol: 0.4, type: 'lowpass', f0: 900, f1: 90 }); tone(d, { f0: 90, f1: 35, dur: 0.4, vol: 0.32, type: 'sine' }); },
  lavaRainStart(d) { tone(d, { f0: 45, f1: 70, dur: 2.2, vol: 0.28, type: 'sawtooth' }); noise(d, { dur: 2.2, a: 1, vol: 0.25, type: 'lowpass', f0: 200, f1: 500 }); },
  lavaErupt(d) { noise(d, { dur: 0.9, vol: 0.55, type: 'lowpass', f0: 1400, f1: 120 }); tone(d, { f0: 110, f1: 40, dur: 0.6, vol: 0.4, type: 'sawtooth' }); noise(d, { t: 0.1, dur: 0.8, vol: 0.25, type: 'bandpass', f0: 2500, f1: 700, q: 1.5 }); },
  death(d) { tone(d, { f0: 300, f1: 70, dur: 0.6, vol: 0.4, type: 'sawtooth' }); noise(d, { dur: 0.4, vol: 0.2, type: 'lowpass', f0: 500, f1: 100 }); },
  shield(d) { tone(d, { f0: 600, f1: 900, dur: 0.25, vol: 0.18, type: 'triangle' }); tone(d, { f0: 1200, dur: 0.3, t: 0.05, vol: 0.08 }); },
  heal(d) { [660, 880, 1100].forEach((f, i) => tone(d, { f0: f, t: i * 0.06, dur: 0.3, vol: 0.12 })); },
  towerShot(d) { tone(d, { type: 'sawtooth', f0: 900, f1: 200, dur: 0.22, vol: 0.18 }); },
  towerDown(d) { tone(d, { f0: 80, f1: 30, dur: 1.4, vol: 0.9 }); noise(d, { dur: 1.3, a: 0.01, vol: 0.7, type: 'lowpass', f0: 1200, f1: 60 }); noise(d, { t: 0.2, dur: 0.8, vol: 0.3, type: 'highpass', f0: 2000 }); },
  boss(d) { [196, 247, 294, 392].forEach((f, i) => tone(d, { f0: f, t: i * 0.12, dur: 0.6, vol: 0.2, type: 'sawtooth' })); },
  gold(d) { tone(d, { f0: 1568, dur: 0.08, vol: 0.12, type: 'square' }); tone(d, { f0: 2093, t: 0.07, dur: 0.18, vol: 0.12, type: 'square' }); },
  buy(d) { [1047, 1319, 1568].forEach((f, i) => tone(d, { f0: f, t: i * 0.05, dur: 0.15, vol: 0.12, type: 'triangle' })); },
  recall(d) { noise(d, { dur: 1.2, a: 0.5, vol: 0.2, f0: 400, f1: 2400, q: 6 }); },
  dodge(d) { noise(d, { dur: 0.18, a: 0.02, vol: 0.3, f0: 1500, f1: 3500, q: 3 }); },
  counter(d) { tone(d, { f0: 1800, dur: 0.15, vol: 0.25, type: 'square' }); tone(d, { f0: 2400, t: 0.02, dur: 0.2, vol: 0.12 }); },
  click(d) { tone(d, { f0: 900, f1: 600, dur: 0.05, vol: 0.12, type: 'triangle' }); },
  win(d) { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(d, { f0: f, t: i * 0.13, dur: i === 5 ? 0.9 : 0.2, vol: 0.22, type: 'triangle' })); },
  lose(d) { [392, 349, 311, 262].forEach((f, i) => tone(d, { f0: f, t: i * 0.22, dur: i === 3 ? 0.9 : 0.3, vol: 0.2, type: 'triangle' })); },
};

// ---------- Abspielen ----------
let recent = []; // gegen Klangbrei: höchstens wenige Töne pro kurzer Zeit
function allowed(key, gap = 0.05, max = 7) {
  const now = ctx.currentTime;
  recent = recent.filter((r) => now - r.t < 0.25);
  if (recent.length >= max) return false;
  if (recent.some((r) => r.k === key && now - r.t < gap)) return false;
  recent.push({ k: key, t: now });
  return true;
}
export function play(name, { vol = 1, pan = 0 } = {}) {
  if (!settings.level || !ensure() || ctx.state !== 'running') return;
  if (!SOUNDS[name] || busy() || !allowed(name, 0.06)) return;
  SOUNDS[name](out(vol, pan));
}
export function playCast(el, big, opts = {}) {
  if (!settings.level || !ensure() || ctx.state !== 'running') return;
  if (busy() || !allowed('c' + el + big, 0.05)) return;
  (CAST[el] || CAST.N)(out((opts.vol ?? 1) * (big ? 0.9 : 0.6), opts.pan || 0), big);
}
export function playHit(el, strong, opts = {}) {
  if (!settings.level || !ensure() || ctx.state !== 'running') return;
  if (busy() || !allowed('h' + el, 0.07, 6)) return;
  const d = out((opts.vol ?? 1) * (strong ? 0.7 : 0.4), opts.pan || 0);
  const f = HIT_F[el] || 800;
  noise(d, { dur: strong ? 0.16 : 0.09, vol: 0.6, f0: f, f1: f * 0.5, q: 1.2 });
  tone(d, { f0: strong ? 180 : 240, f1: 70, dur: strong ? 0.18 : 0.1, vol: 0.5 });
}

// Spielereignisse in Töne übersetzen (aus main.js je Bild aufgerufen)
// listener = Punkt, an dem „gehört“ wird (Kamera-Mitte), me = eigene Kreatur
export function onGameEvents(state, events, me, listener) {
  if (!settings.level || !ctx || ctx.state !== 'running' || !events.length) return;
  const byId = (id) => state.entities.find((x) => x.id === id);
  // Lautstärke nach Entfernung, Stereo nach links/rechts
  const where = (x, z, near = 6, far = 24) => {
    const d = Math.hypot(x - listener.x, z - listener.z);
    if (d > far) return null;
    return { vol: d < near ? 1 : 1 - (d - near) / (far - near), pan: (x - listener.x) / 14 };
  };
  for (const ev of events) {
    const e = ev.id !== undefined ? byId(ev.id) : null;
    switch (ev.type) {
      case 'cast': {
        if (!e || e.kind !== 'creature' || ev.kind === 'block') break;
        const w = where(e.x, e.z); if (!w) break;
        if (ev.kind === 'dash') { play('dodge', w); break; }
        const big = ev.slot === 'R' || (ev.slot !== 'A' && ev.kind === 'pattern');
        if (ev.slot === 'A' && e !== me && Math.random() < 0.5) break; // fremde Grundangriffe nur teilweise
        playCast(e.def.element, big && ev.slot === 'R', { vol: w.vol * (e === me ? 1 : 0.7), pan: w.pan });
        break;
      }
      case 'hit': {
        if (!e || ev.dot) break;
        const by = ev.by != null ? byId(ev.by) : null;
        if (!by || by.kind !== 'creature') { if (e === me) playHit('N', false, { vol: 0.5 }); break; }
        const w = where(e.x, e.z, 5, 20); if (!w) break;
        if (e.minion && by !== me) break;
        playHit(by.def.element, ev.amount > (e.maxHp || 100) * 0.08, { vol: w.vol * (by === me || e === me ? 1 : 0.6), pan: w.pan });
        break;
      }
      case 'death': if (e && (e.kind === 'creature' || e.structure)) { const w = where(e.x, e.z, 8, 30); if (w) play('death', { vol: w.vol * (e === me ? 1 : 0.6), pan: w.pan }); } break;
      case 'levelUp': if (e === me) play('levelUp'); break;
      case 'evolve': if (e) { const w = where(e.x, e.z); if (w) play('evolve', { vol: e === me ? 1 : w.vol * 0.5, pan: w.pan }); } break;
      case 'shield': if (e === me) play('shield'); break;
      case 'heal': if (e === me && ev.amount > (me.maxHp || 100) * 0.04) play('heal'); break;
      case 'counter': if (e) { const w = where(e.x, e.z); if (w) play('counter', w); } break;
      case 'towerShot': { const t = byId(ev.target); if (t === me) play('towerShot'); else if (e) { const w = where(e.x, e.z, 6, 18); if (w) play('towerShot', { vol: w.vol * 0.4, pan: w.pan }); } break; }
      case 'lavaRainStart': play('lavaRainStart', {}); break;
      case 'stormStart': play('stormStart', {}); break;
      case 'altarReady': case 'altarTaken': case 'monsoonStart': play(ev.type, {}); break;
      case 'monumentSpawn': play('monumentSpawn', {}); break;
      case 'avalWarn': case 'avalHit': { const w = where(ev.x, ev.z, 8, 30); if (w) play(ev.type, { vol: w.vol, pan: w.pan }); break; }
      case 'monumentTaken': play('altarTaken', {}); break;
      case 'shrine': { const w = where(ev.x, ev.z, 6, 20); if (w) play('shrine', { vol: w.vol, pan: w.pan }); break; }
      case 'caveJump': { const w = where(ev.tx, ev.tz, 6, 20) || where(ev.fx, ev.fz, 6, 20); if (w) play('caveJump', { vol: w.vol, pan: w.pan }); break; }
      case 'rockWarn': case 'rockHit': { const w = where(ev.x, ev.z, 6, 22); if (w) play(ev.type, { vol: w.vol, pan: w.pan }); break; }
      case 'lavaWarn': case 'lavaErupt': { const w = where(ev.x, ev.z, 8, 26); if (w) play(ev.type, { vol: w.vol, pan: w.pan }); break; }
      case 'towerDown': { const w = where(ev.x, ev.z, 10, 60); play('towerDown', { vol: w ? Math.max(0.4, w.vol) : 0.4, pan: w?.pan || 0 }); break; }
      case 'bossSlain': play('boss', { vol: 0.7 }); break;
      case 'gold': if (e === me && ev.amount >= 20) play('gold', { vol: 0.7 }); break;
      case 'buy': if (e === me) play('buy'); break;
      case 'chest': if (e === me) play('buy'); break; // Battle Royale
      case 'jumpPad': if (e === me) play('caveJump', {}); break;
      case 'miniBoss': play('boss', { vol: 0.6 }); break;
      case 'zoneShrink': play('stormStart', { vol: 0.6 }); break;
      case 'peaceEnd': play('altarReady', {}); break;
      case 'teamOut': if (ev.team === me.team) play('lose'); else if (state.over?.winner === me.team) play('win'); break;
      case 'recallStart': if (e === me) play('recall'); break;
      case 'gameOver': play(ev.winner === me.team ? 'win' : 'lose'); break;
    }
  }
}

// Für die Klangprobe: alle Klänge nacheinander in einen Kontext planen
export const __test = { setShift: (v) => { shift = v; }, CAST, SOUNDS, out: (v, p) => out(v, p), ensure, hit: (el, strong) => { const d = out(strong ? 0.7 : 0.4, 0); const f = HIT_F[el] || 800; noise(d, { dur: strong ? 0.16 : 0.09, vol: 0.6, f0: f, f1: f * 0.5, q: 1.2 }); tone(d, { f0: strong ? 180 : 240, f1: 70, dur: strong ? 0.18 : 0.1, vol: 0.5 }); } };
