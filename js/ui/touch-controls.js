// Handy-Steuerung im Stil von Wild Rift:
// linker Daumen = Joystick, rechter Daumen = Angriff + Fähigkeiten (antippen = automatisch zielen,
// ziehen = selbst zielen, auf ✕ loslassen = abbrechen).
import { Cmd } from '../game/commands.js';
import { CONFIG } from '../data/config.js';
import { kitOf } from '../game/state.js';
import { abilitySVG, CATEGORY_NAMES } from './ability-icons.js';

const SLOTS = ['A', 'Q', 'W', 'E', 'R'];

export function createTouchControls({ root, send, getMe, worldView, isPC }) {
  root.insertAdjacentHTML('beforeend', `
    <div id="stick-zone"><div id="stick"><div id="knob"></div></div></div>
    <div id="skills">
      ${SLOTS.map((s) => `<div class="skill s${s}" data-s="${s}"><i></i><b>${s}</b><em></em><div class="cd"></div><small></small></div>`).join('')}
      <div id="cancel" hidden>✕</div>
    </div>
  `);
  const zone = root.querySelector('#stick-zone');
  const stick = root.querySelector('#stick');
  const knob = root.querySelector('#knob');
  const cancelEl = root.querySelector('#cancel');
  const btns = {};
  root.querySelectorAll('.skill').forEach((b) => { btns[b.dataset.s] = b; });

  // Beschriftung der Knöpfe aus den Kreaturen-Daten
  // 09.12.: Form = Art der Attacke, Farbe = Element der Kreatur
  function label(me) {
    for (const s of SLOTS) {
      const ab = kitOf(me)[s];
      const ic = abilitySVG(ab, me.def?.element);
      const b = btns[s];
      b.querySelector('i').innerHTML = ic.svg;
      b.querySelector('em').textContent = ab.name;
      b.dataset.cat = ic.cat;
      b.title = `${ab.name} · ${CATEGORY_NAMES[ic.cat] || ''}`;
      b.style.setProperty('--c0', ic.colors[0]); b.style.setProperty('--c1', ic.colors[1]); b.style.setProperty('--c2', ic.colors[2]);
    }
  }

  // ---------- Joystick ----------
  const R = 56;
  let stickId = null, sx = 0, sy = 0, dir = { x: 0, z: 0 }, lastSent = 0;
  const homeStick = () => { stick.classList.remove('active'); stick.style.left = ''; stick.style.top = ''; knob.style.transform = ''; };
  zone.addEventListener('pointerdown', (ev) => {
    if (stickId !== null) return;
    ev.preventDefault();
    stickId = ev.pointerId;
    try { zone.setPointerCapture(ev.pointerId); } catch (e) { /* ältere Browser */ }
    const r = zone.getBoundingClientRect();
    sx = ev.clientX; sy = ev.clientY;
    stick.classList.add('active');
    stick.style.left = `${sx - r.left}px`;
    stick.style.top = `${sy - r.top}px`;
  });
  zone.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== stickId) return;
    let dx = ev.clientX - sx, dy = ev.clientY - sy;
    const l = Math.hypot(dx, dy);
    if (l > R) {
      // Joystick wandert mit, wenn der Daumen weiter rausgeht (wie in Wild Rift)
      sx += (dx / l) * (l - R); sy += (dy / l) * (l - R);
      const r = zone.getBoundingClientRect();
      stick.style.left = `${sx - r.left}px`; stick.style.top = `${sy - r.top}px`;
      dx = ev.clientX - sx; dy = ev.clientY - sy;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const m = Math.min(1, Math.hypot(dx, dy) / R);
    const k = m < 0.18 ? 0 : 1; // kleine Bewegungen ignorieren, sonst immer volle Geschwindigkeit
    const n = Math.hypot(dx, dy) || 1;
    dir = { x: (dx / n) * k, z: (-dy / n) * k };
  });
  const endStick = (ev) => {
    if (ev.pointerId !== stickId) return;
    stickId = null; dir = { x: 0, z: 0 };
    homeStick();
    const me = getMe(); if (me) send(Cmd.moveDir(me.id, 0, 0));
  };
  zone.addEventListener('pointerup', endStick);
  zone.addEventListener('pointercancel', endStick);

  // ---------- Fähigkeiten ----------
  let aiming = null; // { slot, id, sx, sy, dir, manual }
  let attackHeld = null, attackRepeat = 0;

  for (const s of SLOTS) {
    const b = btns[s];
    b.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const me = getMe(); if (!me || me.dead) return;
      const ab = kitOf(me)[s];
      b.classList.add('down');
      if (s === 'A') { attackHeld = ev.pointerId; attackRepeat = 0; send(Cmd.attack(me.id)); return; }
      if (ab.aim === 'none') { send(Cmd.cast(me.id, s)); return; }
      try { b.setPointerCapture(ev.pointerId); } catch (e) { /* ältere Browser */ }
      aiming = { slot: s, id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, dir: null, manual: false, over: false, point: ab.aim === 'point' };
    });
    b.addEventListener('pointermove', (ev) => {
      if (!aiming || aiming.id !== ev.pointerId) return;
      const dx = ev.clientX - aiming.sx, dy = ev.clientY - aiming.sy;
      if (Math.hypot(dx, dy) > 16) {
        aiming.manual = true;
        const l = Math.hypot(dx, dy);
        // Ziel-Fähigkeiten: Ziehweite = Entfernung (bis 90 Pixel = volle Reichweite)
        const mag = aiming.point ? Math.max(0.15, Math.min(1, l / 90)) : 1;
        aiming.dir = { x: (dx / l) * mag, z: (-dy / l) * mag };
      }
      cancelEl.hidden = !aiming.manual;
      const r = cancelEl.getBoundingClientRect();
      aiming.over = aiming.manual && ev.clientX > r.left - 10 && ev.clientX < r.right + 10 && ev.clientY > r.top - 10 && ev.clientY < r.bottom + 10;
      cancelEl.classList.toggle('hot', aiming.over);
    });
    const up = (ev) => {
      b.classList.remove('down');
      if (s === 'A' && ev.pointerId === attackHeld) { attackHeld = null; return; }
      if (!aiming || aiming.id !== ev.pointerId) return;
      const me = getMe();
      if (me && !aiming.over && ev.type !== 'pointercancel') send(Cmd.cast(me.id, s, aiming.manual ? aiming.dir : null));
      aiming = null;
      cancelEl.hidden = true; cancelEl.classList.remove('hot');
      worldView.aim.hide();
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', (ev) => { if (aiming && aiming.id === ev.pointerId) up(ev); });
  }

  return {
    label,
    get aiming() { return aiming; },
    update(dt, me, autoAim) {
      if (!me) return;
      // Joystick-Richtung regelmäßig senden
      const now = performance.now();
      if (stickId !== null && now - lastSent > 60) { send(Cmd.moveDir(me.id, dir.x, dir.z)); lastSent = now; }
      // Angriff gedrückt halten = weiter angreifen
      if (attackHeld !== null) { attackRepeat -= dt; if (attackRepeat <= 0) { send(Cmd.attack(me.id)); attackRepeat = 0.12; } }
      // Ziel-Anzeige
      if (aiming && !me.dead) {
        const ab = kitOf(me)[aiming.slot];
        const info = autoAim(me, ab, aiming.manual ? aiming.dir : null);
        worldView.aim.show(me, ab, info, me.def.stages[me.stage], aiming.over);
      }
      // Abklingzeiten
      for (const s of SLOTS) {
        const ab = kitOf(me)[s];
        const left = me.cds[s];
        const b = btns[s];
        const cd = b.querySelector('.cd');
        const small = b.querySelector('small');
        if (left > 0.05 && ab.cd > 0.6) {
          cd.style.setProperty('--p', `${(left / ab.cd) * 360}deg`);
          cd.style.display = 'block';
          small.textContent = left >= 1 ? Math.ceil(left) : left.toFixed(1);
        } else { cd.style.display = 'none'; small.textContent = ''; }
        // R ist bis zur ersten Entwicklung gesperrt
        const rLock = s === 'R' && me.level < CONFIG.rUnlockLevel;
        if (rLock) { cd.style.display = 'none'; small.textContent = `Lv ${CONFIG.rUnlockLevel}`; }
        b.classList.toggle('locked', me.dead || me.status.stun > 0 || rLock);
      }
    },
    reset() { stickId = null; dir = { x: 0, z: 0 }; homeStick(); aiming = null; worldView.aim.hide(); cancelEl.hidden = true; },
    setPC(on) { root.classList.toggle('pc', on); },
  };
}
