// PC-Steuerung wie in League of Legends: Rechtsklick laufen, Q/W/E/R in Richtung Maus, A angreifen.
import { kitOf } from '../game/state.js';
import { Cmd } from '../game/commands.js';

export function createPcControls({ canvas, scene, ground, send, getMe, effects, getState }) {
  let mouse = null;       // Weltposition unter dem Mauszeiger
  let rightHeld = false, lastMove = 0;
  let used = false;

  const pickGround = (ev) => {
    const r = canvas.getBoundingClientRect();
    const pick = scene.pick(ev.clientX - r.left, ev.clientY - r.top, (m) => m === (typeof ground === 'function' ? ground() : ground));
    return pick && pick.hit ? pick.pickedPoint : null;
  };

  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    used = true;
    const me = getMe(); if (!me) return;
    const p = pickGround(ev); if (!p) return;
    mouse = p;
    if (ev.button === 2) {
      rightHeld = true;
      send(Cmd.moveTo(me.id, p.x, p.z));
      effects.ring(p.x, p.z, { color: '#7dffb0', from: 0.6, to: 0.15, dur: 0.35, thickness: 0.06 });
    } else if (ev.button === 0) {
      // Linksklick auf einen Gegner = angreifen
      const foe = getState().entities.find((o) => o.team !== me.team && !o.dead && !(o.seen && o.seen[me.team] === false) && Math.hypot(o.x - p.x, o.z - p.z) < 1.4);
      if (foe) send(Cmd.attack(me.id, foe.id));
    }
  });
  window.addEventListener('pointerup', (ev) => { if (ev.button === 2) rightHeld = false; });

  let lastPick = 0;
  canvas.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    const now = performance.now();
    if (now - lastPick < 40) return;
    lastPick = now;
    const p = pickGround(ev); if (!p) return;
    mouse = p;
    const me = getMe();
    if (rightHeld && me && now - lastMove > 90) { send(Cmd.moveTo(me.id, p.x, p.z)); lastMove = now; }
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.repeat || ev.target.closest?.('input, textarea')) return;
    const me = getMe(); if (!me || me.dead) return;
    const k = ev.key.toUpperCase();
    used = true;
    const toMouse = (ab) => {
      if (!mouse) return null;
      const dx = mouse.x - me.x, dz = mouse.z - me.z, l = Math.hypot(dx, dz);
      if (l < 0.2) return null;
      // Ziel-Fähigkeiten: Entfernung zur Maus zählt (bis zur Reichweite)
      const mag = ab && ab.aim === 'point' ? Math.max(0.15, Math.min(1, l / ab.castRange)) : 1;
      return { x: (dx / l) * mag, z: (dz / l) * mag };
    };
    if (['Q', 'W', 'E', 'R'].includes(k)) send(Cmd.cast(me.id, k, toMouse(kitOf(me)[k])));
    else if (k === 'A') send(Cmd.attack(me.id));
    else if (k === 'S') send(Cmd.stop(me.id));
  });

  return { get used() { return used; } };
}
