// Training (Phase 6, 19.11.2026): jede Kreatur ausprobieren – auch noch nicht freigeschaltete.
// Übungspuppen stehen (oder laufen) vor dir, kommen sofort zurück und heilen sich nach kurzer Pause.
// Oben: Schaden pro Sekunde, Level-Wahl (1 / 4 / 9 / 15 = alle Entwicklungsstufen), Abklingzeiten an/aus.
import { spawnEntity } from '../game/state.js';
import { levelUp } from '../game/progression.js';

export const TRAIN_LEVELS = [1, 4, 9, 15];

// Spielzustand für das Training aufbauen
export function setupTraining(state, pick, level) {
  state.training = { dummies: [], log: [], cdOff: false, moving: false };
  const me = spawnEntity(state, pick.me, 'blue', 'player');
  me.x = me.px = -4; me.z = me.pz = 0; me.facing = 0;
  const slots = [[3, 0], [5.5, -3.2], [5.5, 3.2]];
  for (const [x, z] of slots) {
    const d = spawnEntity(state, pick.foe, 'red', 'dummy');
    d.x = d.px = x; d.z = d.pz = z; d.facing = Math.PI; d.home = { x, z };
    d.dummy = true;
    state.training.dummies.push(d);
  }
  for (const e of [me, ...state.training.dummies]) { while (e.level < level) levelUp(state, e); e.hp = e.maxHp; e.invulT = 0; }
  state.events.length = 0;
  return { me, foe: state.training.dummies[0] };
}

// Je Takt: Puppen wiederbeleben/heilen, Schaden messen, Abklingzeiten
export function trainingTick(state, me, events) {
  const T = state.training;
  if (!T) return;
  for (const ev of events) if (ev.type === 'hit' && ev.by === me.id && T.dummies.some((d) => d.id === ev.id)) T.log.push({ t: state.time, a: ev.amount });
  T.log = T.log.filter((l) => state.time - l.t < 5);
  for (const d of T.dummies) {
    if (d.dead) { // sofort zurück
      d.dead = false; d.hp = d.maxHp; d.x = d.px = d.home.x; d.z = d.pz = d.home.z; d.kx = d.kz = 0; d.respawnT = 0;
      for (const k in d.status) d.status[k] = 0;
    }
    if (state.time - (d.lastHitT ?? -99) > 4 && d.hp < d.maxHp) d.hp = Math.min(d.maxHp, d.hp + d.maxHp * 0.5 / 30); // nach 4 s Ruhe schnell heilen
    // laufende Puppen: langsam hin und her
    if (T.moving && !d.dash) { const k = Math.sin(state.time * 0.8 + d.home.z); d.move = { mode: 'to', x: d.home.x + 0.5, z: d.home.z + k * 3.5, target: null }; }
    else if (!T.moving && Math.hypot(d.x - d.home.x, d.z - d.home.z) > 0.6 && !d.dash) d.move = { mode: 'to', x: d.home.x, z: d.home.z, target: null };
  }
  if (T.cdOff) for (const k of ['Q', 'W', 'E', 'R']) me.cds[k] = Math.min(me.cds[k], 0.25);
}
export const trainingDps = (state) => (state.training ? state.training.log.reduce((n, l) => n + l.a, 0) / 5 : 0);

// Anzeige oben in der Mitte
export function createTrainingUi(root, { onLevel, onReset, onSwitch }) {
  const el = document.createElement('div');
  el.id = 'training';
  el.className = 'panel';
  el.hidden = true;
  el.innerHTML = `
    <div class="tr-dps"><small>Schaden/s</small><b id="tr-dps">0</b></div>
    <div class="tr-lv"><small>Level</small>${TRAIN_LEVELS.map((l) => `<button data-l="${l}">${l}</button>`).join('')}</div>
    <button id="tr-cd" title="Abklingzeiten">⏱ An</button>
    <button id="tr-move" title="Übungspuppen">🎯 Stehen</button>
    <button id="tr-reset" title="Neu starten">🔄</button>
    <button id="tr-switch" title="Andere Kreatur">🔀</button>`;
  root.appendChild(el);
  let state = null;
  const q = (s) => el.querySelector(s);
  el.querySelectorAll('.tr-lv button').forEach((b) => b.addEventListener('click', () => onLevel(+b.dataset.l)));
  q('#tr-cd').addEventListener('click', () => { if (!state?.training) return; state.training.cdOff = !state.training.cdOff; sync(); });
  q('#tr-move').addEventListener('click', () => { if (!state?.training) return; state.training.moving = !state.training.moving; sync(); });
  q('#tr-reset').addEventListener('click', () => onReset());
  q('#tr-switch').addEventListener('click', () => onSwitch());
  function sync() {
    const T = state?.training;
    if (!T) return;
    q('#tr-cd').textContent = T.cdOff ? '⏱ Aus' : '⏱ An';
    q('#tr-cd').classList.toggle('on', T.cdOff);
    q('#tr-move').textContent = T.moving ? '🎯 Laufen' : '🎯 Stehen';
  }
  let shown = -1;
  return {
    bind(st, level) {
      state = st; el.hidden = !st.training;
      root.classList.toggle('training', !!st.training); // Gegner-Karte, Punktestand, Rückruf ausblenden
      el.querySelectorAll('.tr-lv button').forEach((b) => b.classList.toggle('on', +b.dataset.l === level));
      sync();
    },
    update(st) {
      if (!st.training) return;
      const v = Math.round(trainingDps(st));
      if (v !== shown) { shown = v; q('#tr-dps').textContent = v; }
    },
    hide() { el.hidden = true; },
  };
}
