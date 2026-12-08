// Musik – per Code erzeugt (19.11.2026, Entscheidung des Nutzers: Option 1).
// Zwei Stücke: „Menü“ (ruhiges Klavier, a-Moll) und „Match“ (treibendes Klavier, d-Moll, mit leichtem Schlagzeug).
// 19.11.: auf Wunsch des Nutzers Klavier statt Synthesizer-Flächen.
// Im Match wird die Musik spannender, wenn Gegner in der Nähe sind (mehr Schlagzeug).
// Die Noten werden kurz im Voraus geplant (Taktgeber alle 50 ms) – so bleibt der Rhythmus genau.
import { audioOut } from './sfx.js';

const LS = 'cl-music';
let level = 1; // 0 aus, 1 leise, 2 normal
try { const raw = localStorage.getItem(LS); const v = raw === null ? 1 : +raw; if (v === 0 || v === 1 || v === 2) level = v; } catch (e) { /* egal */ }
const VOL = [0, 0.22, 0.42]; // Klavier ist leiser als die Synthesizer-Flächen

let A = null;          // { ctx, bus, noiseBuf }
let want = null;       // gewünschtes Stück
let cur = null;        // { name, gain, step, next }
let intensity = 0, intensityTarget = 0;
let timer = null;

export function musicLevel() { return level; }
export function setMusicLevel(l) {
  level = l;
  try { localStorage.setItem(LS, String(l)); } catch (e) { /* egal */ }
  if (cur) cur.gain.gain.setTargetAtTime(VOL[level], A.ctx.currentTime, 0.3);
}
// Spannung im Match (0 = ruhig, 1 = Kampf)
export function setIntensity(v) { intensityTarget = Math.max(0, Math.min(1, v)); }

// Stück wählen ('menu', 'match' oder null = Stille). Darf jedes Bild aufgerufen werden.
export function setMusic(name) {
  want = name;
  if (!timer) timer = setInterval(tick, 50);
}

// ---------- Noten und Akkorde ----------
const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const hz = (n) => { const m = /^([A-G][b#]?)(\d)$/.exec(n); return 440 * Math.pow(2, (NOTE[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
const chord = (s) => s.split(' ').map(hz);

const SONGS = {
  menu: {
    bpm: 84, steps: 16, // 16 Achtel = 2 Takte je Akkord
    chords: [chord('A3 C4 E4 A4'), chord('F3 A3 C4 F4'), chord('C4 E4 G4 C5'), chord('G3 B3 D4 G4')],
    bass: ['A2', 'F2', 'C3', 'G2'].map(hz),
    scale: ['A4', 'C5', 'D5', 'E5', 'G5', 'A5'].map(hz),
  },
  // 19.11. abends, Wunsch des Nutzers: sehr entspannte Musik im Match (ruhiges Klavier in Dur, kein Schlagzeug)
  match: {
    bpm: 66, steps: 16, // 16 Achtel = 2 Takte je Akkord
    chords: [chord('F3 A3 C4 E4'), chord('A3 C4 E4 G4'), chord('D3 F3 A3 C4'), chord('C3 E3 G3 B3')],
    bass: ['F2', 'A2', 'D2', 'C2'].map(hz),
    scale: ['C5', 'D5', 'E5', 'G5', 'A5'].map(hz),
  },
};

// ---------- Instrumente ----------
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
// Jede Quelle hängt sich nach dem Ende selbst ab – mit den Knoten, die nur ihr gehören (wichtig fürs iPhone)
function done(src, ...nodes) { src.onended = () => { try { src.disconnect(); for (const n of nodes) n.disconnect(); } catch (e) { /* egal */ } }; }
function osc(type, f, t, dur, dest, detune = 0) { const o = A.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(dest); o.start(t); o.stop(t + dur + 0.1); done(o); return o; }
function pad(dest, t, freqs, dur, vol) {
  const f = A.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
  const g = A.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.05);
  f.connect(g); g.connect(dest);
  for (const fr of freqs) { osc('triangle', fr, t, dur * 1.05, f, -7); osc('triangle', fr, t, dur * 1.05, f, 7); }
}
// Klavier: mehrere Obertöne (leicht verstimmt wie bei echten Saiten), harter Anschlag, die hohen Töne klingen schneller ab,
// dazu ein leises Hammer-Klicken und ein Filter, der den Klang beim Ausklingen weicher macht
function piano(dest, t, f, vol, dur = 1.6, parts = 4) {
  const lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(12000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2.5), t + dur * 0.6);
  const out = A.ctx.createGain(); out.gain.value = 1; lp.connect(out); out.connect(dest);
  const P = [1, 0.55, 0.32, 0.2, 0.12, 0.07];
  const gains = [];
  let first = null;
  P.slice(0, parts).forEach((amp, i) => {
    const k = i + 1, fr = f * k * Math.sqrt(1 + 0.00035 * k * k);
    if (fr > 9000) return;
    const g = A.ctx.createGain(); env(g, t, 0.004, vol * amp, dur / Math.pow(k, 0.6));
    g.connect(lp); gains.push(g);
    const o = osc('sine', fr, t, dur / Math.pow(k, 0.6), g, i ? (Math.random() - 0.5) * 6 : 0);
    if (!first) first = o;
  });
  if (first) done(first, ...gains, lp, out); // Grundton klingt am längsten
  // Hammer
  const s2 = A.ctx.createBufferSource(); s2.buffer = A.noiseBuf;
  const bp = A.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(5000, f * 6); bp.Q.value = 1.2;
  const hg = A.ctx.createGain(); env(hg, t, 0.001, vol * 0.08, 0.03);
  s2.connect(bp); bp.connect(hg); hg.connect(out); s2.start(t, Math.random() * 0.5); s2.stop(t + 0.06); done(s2, bp, hg);
}
function pianoChord(dest, t, freqs, vol, dur, spread = 0.012, parts = 3) { freqs.forEach((f, i) => piano(dest, t + i * spread, f, vol, dur, parts)); }
function pluck(dest, t, f, vol, dec = 0.45) { const g = A.ctx.createGain(); env(g, t, 0.005, vol, dec); g.connect(dest); done(osc('triangle', f, t, dec, g), g); }
function bell(dest, t, f, vol) { const g = A.ctx.createGain(); env(g, t, 0.01, vol, 1.6); g.connect(dest); osc('sine', f, t, 1.6, g); const g2 = A.ctx.createGain(); env(g2, t, 0.01, vol * 0.25, 0.6); g2.connect(dest); osc('sine', f * 2.76, t, 0.6, g2); }
function bass(dest, t, f, dur, vol) {
  const fl = A.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(700, t); fl.frequency.exponentialRampToValueAtTime(180, t + dur);
  const g = A.ctx.createGain(); env(g, t, 0.01, vol, dur); fl.connect(g); g.connect(dest); done(osc('sawtooth', f, t, dur, fl), fl, g);
}
function kick(dest, t, vol) { const g = A.ctx.createGain(); env(g, t, 0.003, vol, 0.25); g.connect(dest); const o = osc('sine', 120, t, 0.25, g); done(o, g); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22); }
function noiseHit(dest, t, vol, type, freq, dur) {
  const s = A.ctx.createBufferSource(); s.buffer = A.noiseBuf;
  const f = A.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = A.ctx.createGain(); env(g, t, 0.002, vol, dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); done(s, f, g);
}

// ---------- Ein Achtel planen ----------
let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function schedule(song, s, t, dest) {
  const S = SONGS[song];
  const ci = Math.floor(s / S.steps) % S.chords.length, k = s % S.steps;
  const ch = S.chords[ci], eighth = 60 / S.bpm / 2;
  if (song === 'menu') {
    // ruhiges Klavier: tiefer Ton + Akkord, darüber eine fließende Begleitung und ab und zu eine kleine Melodie
    if (k === 0) { piano(dest, t, S.bass[ci], 0.11, 3.2); pianoChord(dest, t + 0.02, ch.slice(0, 3), 0.05, 2.6, 0.03); }
    if (k === 8) piano(dest, t, S.bass[ci] * 2, 0.06, 2.2);
    const arp = [0, 1, 2, 3, 2, 1, 2, 3];
    if (k % 2 === 0 && k) piano(dest, t, ch[arp[(k / 2) % 8] % ch.length] * 2, 0.045 + (k === 4 ? 0.01 : 0), 1.4);
    if ((k === 5 || k === 13) && rnd() < 0.6) piano(dest, t, S.scale[Math.floor(rnd() * S.scale.length)] * (rnd() < 0.3 ? 2 : 1), 0.06, 1.8);
  } else {
    // sehr entspannt: weicher tiefer Ton, sanft gebrochener Akkord, leise fließende Begleitung, selten ein Melodieton
    if (k === 0) { piano(dest, t, S.bass[ci], 0.1, 4, 3); pianoChord(dest, t + 0.05, ch, 0.042, 3.4, 0.07, 2); }
    const arp = [1, 2, 3, 2];
    if (k % 4 === 2) piano(dest, t, ch[arp[(k >> 2) % 4] % ch.length] * 2, 0.036, 2, 2);
    if ((k === 6 || k === 12) && rnd() < 0.45) piano(dest, t, S.scale[Math.floor(rnd() * S.scale.length)], 0.045, 2.4, 3);
  }
}

function tick() {
  if (!A) { A = audioOut(); if (!A) return; }
  const ctx = A.ctx;
  if (ctx.state !== 'running') return;
  intensity += (intensityTarget - intensity) * 0.05;
  const target = level ? want : null;
  // Stückwechsel: altes ausblenden, neues einblenden
  if (!cur || cur.name !== target) {
    if (cur) { const g = cur.gain; g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); setTimeout(() => { try { g.disconnect(); } catch (e) { /* egal */ } }, 2500); cur = null; }
    if (target) {
      const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(A.bus);
      g.gain.setTargetAtTime(VOL[level], ctx.currentTime + 0.1, 0.8);
      cur = { name: target, gain: g, step: 0, next: ctx.currentTime + 0.15 };
    }
  }
  if (!cur) return;
  const S = SONGS[cur.name], eighth = 60 / S.bpm / 2;
  while (cur.next < ctx.currentTime + 0.3) {
    if (cur.next > ctx.currentTime - 0.05) schedule(cur.name, cur.step, cur.next, cur.gain);
    cur.step++; cur.next += eighth;
  }
}

// Für die Hörprobe
export const __test = { schedule: (song, s, t, dest, I = 0) => { intensity = I; schedule(song, s, t, dest); }, init: (a) => { A = a; }, SONGS };
