// Tutorial (Stand 19.11.2026): geführte erste Runde auf dem Smaragd-Riss (3 gegen 3, leichte KI).
// Ein Hinweis-Fenster oben zeigt den aktuellen Schritt; der passende Knopf leuchtet. Jeder Schritt prüft,
// ob du es geschafft hast, und springt dann weiter. „Überspringen“ beendet das Tutorial.
import { save, persist } from '../data/progress.js';

export const TUTORIAL_REWARD = 100;

const STEPS = [
  { text: '👋 Willkommen! <b>Lauf mit dem linken Daumen</b> ein Stück nach vorne (am PC: Rechtsklick).', hl: ['#stick-zone'], check: (t) => t.moved > 8 },
  { text: '⚔️ Das sind deine Minions. <b>Tippe A</b>, um anzugreifen – gib gegnerischen Minions den <b>letzten Treffer</b>, das bringt Gold (2×).', hl: ['.skill.sA'], goal: 2, count: (t) => t.lastHits },
  { text: '✨ Deine Fähigkeiten: <b>Tippe Q</b> – oder halte Q und ziehe zum Zielen. Loslassen auf ✕ bricht ab.', hl: ['.skill.sQ'], check: (t) => t.cast.Q },
  { text: '✨ Jetzt <b>W und E</b> ausprobieren. Jede Kreatur hat eigene Attacken – die Namen stehen auf den Knöpfen.', hl: ['.skill.sW', '.skill.sE'], check: (t) => t.cast.W && t.cast.E },
  { text: '⭐ Sammle Erfahrung, indem du kämpfst. Bei <b>Level 4</b> entwickelst du dich – und <b>R</b>, deine stärkste Attacke, wird frei. (Im Tutorial levelst du schneller.)', hl: [], check: (t, me) => me.level >= 4, xp: 12 },
  { text: '🔥 Entwickelt! Alle Attacken haben jetzt neue Namen und Effekte. <b>Tippe R</b>.', hl: ['.skill.sR'], check: (t) => t.cast.R },
  { text: '🏠 Wenig Leben heilt nur im Startkreis. <b>Tippe 🏠 Zurück</b> und halte 4 Sekunden still – du landest in der Basis.', hl: ['#btn-recall'], check: (t) => t.recalled, gold: 400 },
  { text: '💰 In der Basis kannst du einkaufen: <b>Tippe den leuchtenden Schnellkauf</b> (oder 💰 für den ganzen Shop).', hl: ['#quick-buy', '#btn-gold'], check: (t) => t.bought },
  { text: '🗼 Türme schießen weit! Greif einen gegnerischen <b>Turm</b> nur an, wenn deine <b>Minions davor</b> stehen – nur Grundangriffe (A) schaden ihm. <b>Zerstört einen Turm.</b>', hl: ['.skill.sA'], check: (t) => t.towers > 0 },
  { text: '🏆 Super – du kennst jetzt alles Wichtige! Zerstört den gegnerischen <b>Nexus</b>, um zu gewinnen. Tipp: Tippe oben auf den Punktestand für die Übersicht.', hl: ['#score'], check: () => false, last: true },
];

export function createTutorial(root, { onDone }) {
  const el = document.createElement('div');
  el.id = 'tutorial';
  el.hidden = true;
  root.appendChild(el);
  let active = false, i = 0, t = null, lastX = 0, lastZ = 0, marked = [];

  function unmark() { for (const m of marked) m.classList.remove('tut-hl'); marked = []; }
  function mark() {
    unmark();
    for (const sel of STEPS[i].hl) root.querySelectorAll(sel).forEach((n) => { n.classList.add('tut-hl'); marked.push(n); });
  }
  function render() {
    const s = STEPS[i];
    const prog = s.goal ? ` <span class="tp">${Math.min(s.goal, s.count(t))} / ${s.goal}</span>` : '';
    el.innerHTML = `<div class="tbar"><span class="tn">Tutorial ${i + 1}/${STEPS.length}</span><button class="tskip">${s.last ? 'Fertig ✓' : 'Überspringen'}</button></div><p>${s.text}${prog}</p>`;
    el.querySelector('.tskip').addEventListener('click', () => (s.last ? finish(true) : api.skip()));
    mark();
  }
  function next(state) {
    i++;
    const s = STEPS[i];
    if (s.gold) { const me = state.entities.find((e) => e.id === t.meId); if (me) me.gold = (me.gold || 0) + s.gold; } // genug Gold zum Ausprobieren
    if (s.last) finish(false);
    render();
  }
  // Abschluss: einmalig Kristalle, Tutorial als erledigt merken
  function finish(close) {
    if (!save.tutorial) { save.tutorial = true; save.crystals += TUTORIAL_REWARD; persist(); onDone?.(TUTORIAL_REWARD); }
    if (close) api.stop();
  }

  const api = {
    get active() { return active; },
    start(state, me) {
      active = true; i = 0; el.hidden = false; root.classList.add('tut');
      t = { meId: me.id, moved: 0, lastHits: 0, cast: {}, recalled: false, bought: false, towers: 0 };
      lastX = me.x; lastZ = me.z;
      state.xpMul = (state.xpMul || 1);
      t.baseXp = state.xpMul;
      render();
    },
    stop() { active = false; el.hidden = true; unmark(); root.classList.remove('tut'); },
    skip() { finish(false); api.stop(); },
    // Ereignisse aus der Spiellogik (jeder Takt)
    onEvents(state, events) {
      if (!active) return;
      for (const ev of events) {
        if (ev.type === 'cast' && ev.id === t.meId && ev.slot) t.cast[ev.slot] = true;
        if (ev.type === 'death' && ev.by === t.meId && (ev.kind === 'melee' || ev.kind === 'ranged')) t.lastHits++;
        if (ev.type === 'recalled' && ev.id === t.meId) t.recalled = true;
        if (ev.type === 'buy' && ev.id === t.meId) t.bought = true;
        if (ev.type === 'towerDown' && ev.team === 'red') t.towers++;
      }
    },
    // jedes Bild: Fortschritt prüfen
    update(state, me) {
      if (!active || !me) return;
      if (!me.dead) { t.moved += Math.hypot(me.x - lastX, me.z - lastZ); }
      lastX = me.x; lastZ = me.z;
      const s = STEPS[i];
      state.xpMul = s.xp ? t.baseXp * s.xp : t.baseXp;
      const done = s.goal ? s.count(t) >= s.goal : s.check(t, me);
      if (done && !s.last) next(state);
      else if (s.goal) { const p = el.querySelector('.tp'); if (p) p.textContent = `${Math.min(s.goal, s.count(t))} / ${s.goal}`; }
    },
  };
  return api;
}
