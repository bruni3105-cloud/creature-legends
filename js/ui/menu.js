// Hauptmenü (Stand 19.11.2026): eigener gemalter Hintergrund (Nachthimmel, Polarlicht, Berge, Smaragd-Kristall,
// Glühwürmchen), links eine wechselnde Kreatur auf einem leuchtenden Sockel, rechts die Spielmodi.
// Solange das Menü offen ist, wird die 3D-Welt nicht gezeichnet (spart Akku).
import { CREATURES, KADER_IDS, ROLES } from '../data/creatures.js';
import { ELEMENTS } from '../data/elements.js';
import { save, exportCode, importCode, resetSave, nextUnlock, priceOf } from '../data/progress.js';
import { rankLabel, questsOpen, masteryProgress } from '../data/meta.js';
import { createMetaUi } from './meta-ui.js';
import { checkAchievements, achFresh } from '../data/achievements.js';
import { cloud } from '../data/cloud.js';
import { online, onlineReady, signIn, signUp, signOut, sync } from '../data/online.js';

export const MODES = {
  rift: { icon: '🌿', name: 'Klassisch', text: '3 Lanes, Dschungel, 2 Bosse · 3v3 oder 5v5', map: 'rift', lanes: true },
  royale: { icon: '🌀', name: 'Battle Royale', text: 'Große Insel · Solo, Duo oder Trio · wer zuletzt steht, gewinnt', map: 'island', random: true, royale: true },
  ranked: { icon: '🏆', name: 'Rangliste', text: 'Ligen mit Auf- und Abstieg', map: 'rift', lanes: true, ranked: true },
  bridge: { icon: '🌉', name: 'Brücken-Arena', text: 'Eine Lane · zufällige Kreaturen · 3v3 oder 5v5', map: 'bridge', lanes: true, random: true },
  arena: { icon: '⚔️', name: 'Arena-Duell', text: '1 gegen 1 in der runden Arena' },
  lane: { icon: '🗼', name: 'Lane-Training', text: '1 gegen 1 mit Minions und Türmen' },
  training: { icon: '🎯', name: 'Training', text: 'Jede Kreatur ausprobieren · Übungspuppen', map: 'arena', training: true },
  tutorial: { icon: '🎓', name: 'Tutorial', text: 'Geführte erste Runde', map: 'rift', lanes: true, tutorial: true },
};

// ---------- gemalter Hintergrund ----------
function paintBackground(cv) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
  if (!W || !H) return;
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // Himmel
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#070b1c'); sky.addColorStop(0.45, '#13213d'); sky.addColorStop(0.72, '#1f3b4a'); sky.addColorStop(1, '#0c1a17');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // Sterne
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = r() * H * 0.62, s = (r() * 1.4 + 0.3) * dpr;
    g.globalAlpha = 0.3 + r() * 0.7; g.fillStyle = r() < 0.15 ? '#ffe9b8' : '#dfe9ff';
    g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  // Polarlicht: weiche, wellige Bänder
  g.globalCompositeOperation = 'lighter';
  const bands = [['rgba(60,255,170,', 0.18, 0.2], ['rgba(80,170,255,', 0.25, 0.14], ['rgba(190,110,255,', 0.32, 0.1]];
  for (const [col, yy, a] of bands) {
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      const base = H * (yy + k * 0.03), amp = H * 0.06, ph = r() * 6;
      for (let x = 0; x <= W; x += 8 * dpr) { const y = base + Math.sin(x / W * 5 + ph) * amp + Math.sin(x / W * 13 + ph * 2) * amp * 0.3; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.lineTo(W, base + H * 0.22); g.lineTo(0, base + H * 0.22); g.closePath();
      const gr = g.createLinearGradient(0, base - amp, 0, base + H * 0.22);
      gr.addColorStop(0, col + '0)'); gr.addColorStop(0.25, col + a + ')'); gr.addColorStop(1, col + '0)');
      g.fillStyle = gr; g.fill();
    }
  }
  // Mond
  const mx = W * 0.82, my = H * 0.16, mr = H * 0.07;
  const mg = g.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 4);
  mg.addColorStop(0, 'rgba(255,240,200,0.55)'); mg.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = mg; g.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#fff4d6'; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();
  g.fillStyle = 'rgba(19,33,61,0.9)'; g.beginPath(); g.arc(mx + mr * 0.45, my - mr * 0.2, mr * 0.95, 0, 7); g.fill();
  // Bergketten (hinten hell, vorne dunkel) mit Nebel dazwischen
  const ridge = (y0, amp, col, rough) => {
    g.beginPath(); g.moveTo(0, H);
    let y = y0;
    for (let x = 0; x <= W; x += 6 * dpr) {
      y += (r() - 0.5) * amp * rough; y = Math.max(y0 - amp, Math.min(y0 + amp * 0.4, y));
      const peak = Math.sin(x / W * 7 + y0) * amp * 0.5;
      g.lineTo(x, y - Math.abs(peak));
    }
    g.lineTo(W, H); g.closePath(); g.fillStyle = col; g.fill();
  };
  ridge(H * 0.62, H * 0.12, '#1c3446', 0.35);
  const fog = (y) => { const f = g.createLinearGradient(0, y - H * 0.06, 0, y + H * 0.08); f.addColorStop(0, 'rgba(120,190,200,0)'); f.addColorStop(0.5, 'rgba(120,190,200,0.16)'); f.addColorStop(1, 'rgba(120,190,200,0)'); g.fillStyle = f; g.fillRect(0, y - H * 0.06, W, H * 0.14); };
  fog(H * 0.64);
  ridge(H * 0.72, H * 0.1, '#132636', 0.45);
  // Smaragd-Kristall auf einem Felsen (das Wahrzeichen der Karte)
  const cx = W * 0.62, cy = H * 0.66;
  const cg = g.createRadialGradient(cx, cy - H * 0.06, 2, cx, cy - H * 0.06, H * 0.32);
  cg.addColorStop(0, 'rgba(90,255,180,0.55)'); cg.addColorStop(1, 'rgba(90,255,180,0)');
  g.globalCompositeOperation = 'lighter'; g.fillStyle = cg; g.fillRect(cx - H * 0.4, cy - H * 0.45, H * 0.8, H * 0.8); g.globalCompositeOperation = 'source-over';
  const cr = H * 0.11;
  const shard = (dx, h, w, c1, c2) => {
    const gr = g.createLinearGradient(cx + dx - w, 0, cx + dx + w, 0); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.beginPath(); g.moveTo(cx + dx, cy - h); g.lineTo(cx + dx + w, cy - h * 0.25); g.lineTo(cx + dx + w * 0.6, cy); g.lineTo(cx + dx - w * 0.6, cy); g.lineTo(cx + dx - w, cy - h * 0.25); g.closePath(); g.fill();
  };
  shard(-cr * 0.55, cr * 0.9, cr * 0.22, '#1fa874', '#6dffc4');
  shard(cr * 0.5, cr * 0.75, cr * 0.2, '#1a9a6c', '#5df0b6');
  shard(0, cr * 1.5, cr * 0.3, '#2bd99a', '#c8ffe8');
  g.fillStyle = '#0d1d26'; g.beginPath(); g.ellipse(cx, cy + 2, cr * 1.3, cr * 0.25, 0, 0, 7); g.fill();
  fog(H * 0.76);
  ridge(H * 0.84, H * 0.07, '#0a1820', 0.6);
  // Vordergrund: dunkles Gras
  g.fillStyle = '#06110f'; g.fillRect(0, H * 0.93, W, H * 0.07);
  g.strokeStyle = '#06110f'; g.lineWidth = 1.6 * dpr;
  for (let i = 0; i < 420; i++) {
    const x = r() * W, h = (4 + r() * 16) * dpr;
    g.beginPath(); g.moveTo(x, H * 0.935); g.quadraticCurveTo(x + (r() - 0.5) * 6 * dpr, H * 0.935 - h * 0.6, x + (r() - 0.5) * 10 * dpr, H * 0.935 - h); g.stroke();
  }
  // Vignette
  const vg = g.createRadialGradient(W / 2, H * 0.45, H * 0.3, W / 2, H * 0.5, W * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}

import { toggleFullscreen } from './fullscreen.js';

export function createMenu(root, { onMode, onBook, onSettings, onHowto, onLab }) {
  const el = document.createElement('div');
  el.id = 'menu';
  root.appendChild(el);
  const flies = Array.from({ length: 18 }, (_, i) => `<i style="left:${(i * 53) % 100}%;top:${35 + ((i * 37) % 60)}%;animation-delay:${-(i * 1.7) % 9}s;animation-duration:${7 + (i % 5) * 1.6}s"></i>`).join('');
  el.innerHTML = `
    <canvas class="m-bg"></canvas>
    <div class="m-flies">${flies}</div>
    <div class="m-top">
      <div class="m-logo"><b>Creature Legends</b><small>Kreaturen-MOBA</small></div>
      <div class="m-pills"><span class="pill" id="m-rankpill"></span><span class="pill" id="m-crypill"></span><button class="pill" id="m-full" title="Vollbild">⛶</button></div>
    </div>
    <div class="m-show">
      <div class="m-ped"><div class="m-ring"></div><img id="m-hero" alt=""></div>
      <div class="m-heroname" id="m-heroname"></div>
      <div class="m-cry" id="m-cry"></div>
    </div>
    <div class="m-modes">
      ${Object.entries(MODES).map(([k, m]) => `<button class="m-card ${['tutorial', 'training', 'arena', 'lane'].includes(k) ? 'small' : ['ranked', 'bridge'].includes(k) ? 'half' : ''}" data-mode="${k}"><span class="ic">${m.icon}</span><b>${m.name}</b><small>${m.text}</small></button>`).join('')}
    </div>
    <div class="m-row">
      <button id="m-quests">📜 Aufgaben <i class="badge" id="m-qbadge"></i></button>
      <button id="m-shop">🛍️ Shop</button>
      <button id="m-ach">🏅 Erfolge <i class="badge" id="m-abadge"></i></button>
      <button id="m-book">📖 Buch</button>
      <button id="m-rank">🏆 Liga</button>
      <button id="m-settings" class="ico" title="Einstellungen">⚙︎</button>
      <button id="m-howto" class="ico" title="Steuerung">🎮</button>
      <button id="m-lab" class="ico" title="Balance-Labor">🧪</button>
      <button id="m-save" class="ico" title="Speicherstand">💾</button>
    </div>
    <p class="m-log" id="m-log" hidden></p>
    <div class="m-save panel" id="m-savepanel" hidden></div>`;
  const bg = el.querySelector('.m-bg');
  const repaint = () => { if (!el.hidden) paintBackground(bg); };
  window.addEventListener('resize', () => { clearTimeout(repaint._t); repaint._t = setTimeout(repaint, 150); });

  el.querySelectorAll('.m-card').forEach((b) => b.addEventListener('click', () => { api.hide(); onMode(b.dataset.mode); }));
  el.querySelector('#m-book').addEventListener('click', () => { api.hide(); onBook(); });
  el.querySelector('#m-full').addEventListener('click', () => toggleFullscreen());
  el.querySelector('#m-settings').addEventListener('click', () => { api.hide(); onSettings(); });
  el.querySelector('#m-howto').addEventListener('click', () => onHowto());
  el.querySelector('#m-lab').addEventListener('click', () => { api.hide(); onLab(); });

  // Wechselnde Kreatur auf dem Sockel (freigeschaltete zuerst)
  let heroI = 0, heroT = null;
  function showHero() {
    const ids = [...save.unlocked, ...KADER_IDS.filter((id) => !save.unlocked.includes(id))];
    const id = ids[heroI % ids.length];
    const c = CREATURES[id], img = el.querySelector('#m-hero');
    el.querySelector('.m-ped').style.setProperty('--el', ELEMENTS[c.element].color);
    img.classList.remove('in'); void img.offsetWidth;
    img.src = c.portrait; img.classList.add('in');
    const locked = !save.unlocked.includes(id);
    el.querySelector('#m-heroname').innerHTML = `<b>${c.name}</b><small>${ELEMENTS[c.element].name} · ${ROLES[c.role].name}${locked ? ` · 🔒 ${priceOf(id)} 💎` : ` · Meisterschaft ${masteryProgress(id).level}`}</small>`;
    img.classList.toggle('locked', locked);
  }
  el.querySelector('.m-ped').addEventListener('click', () => { heroI++; showHero(); });

  const meta = createMetaUi(el, { onChange: () => refresh() });
  el.querySelector('#m-quests').addEventListener('click', () => { meta.quests(); });
  el.querySelector('#m-shop').addEventListener('click', () => { meta.shop(); });
  el.querySelector('#m-rank').addEventListener('click', () => { meta.ranked(); });
  el.querySelector('#m-ach').addEventListener('click', () => { meta.achievements(); });

  // Kristalle, Liga und Fortschritt
  let achMsg = '';
  el.querySelector('#m-log').addEventListener('click', () => { achMsg = ''; el.querySelector('#m-log').hidden = true; });
  function refresh() {
    { const p = el.querySelector('#m-savepanel'); if (p && !p.hidden && p.querySelector('.ol-box') && !p.contains(document.activeElement)) savePanel(p.querySelector('.sv-msg')?.textContent || '', p.querySelector('.ol-msg')?.textContent || ''); } // Online-Konto: Anzeige aktuell halten
    const newAch = checkAchievements(); // Erfolge, die am Spielstand hängen (Kreaturen, Meisterschaft, Liga), auch rückwirkend
    if (newAch.length) achMsg = `🏅 Erfolg geschafft: ${newAch.map((a) => `${a.icon} ${a.name}`).join(', ')} (+${newAch.reduce((t, a) => t + a.reward, 0)} 💎)`;
    const rk = el.querySelector('[data-mode="ranked"] small');
    if (rk) rk.textContent = `${rankLabel()} · Auf- und Abstieg`;
    el.querySelector('#m-rankpill').textContent = rankLabel();
    el.querySelector('#m-crypill').innerHTML = `💎 <b>${save.crystals}</b>`;
    const af = achFresh(), ab = el.querySelector('#m-abadge');
    ab.textContent = af || ''; ab.hidden = !af;
    const qn = questsOpen(), qb = el.querySelector('#m-qbadge');
    qb.textContent = qn || ''; qb.hidden = !qn;
    const log = el.querySelector('#m-log');
    if (achMsg) { log.hidden = false; log.textContent = achMsg; }
    else if (save.log.length) { log.hidden = false; log.textContent = '🎉 ' + save.log[0]; } else log.hidden = true;
    const n = nextUnlock();
    el.querySelector('#m-cry').innerHTML = `${save.unlocked.length}/${KADER_IDS.length} Kreaturen${n ? ` · nächste: ${CREATURES[n].name} (${priceOf(n)} 💎)` : ' · alle frei ✓'}${cloud.status === 'on' ? ' · ☁️ gesichert' : cloud.status === 'loading' ? ' · ☁️ …' : ''}`;
    if (!sp.hidden) savePanel();
    // Tutorial hervorheben, solange es noch nicht gespielt wurde
    el.querySelector('[data-mode="tutorial"]').classList.toggle('new', !save.tutorial);
    { let seen = false; try { seen = !!localStorage.getItem('cl-br-seen'); } catch (e) { /* egal */ } el.querySelector('[data-mode="royale"]').classList.toggle('new', !seen); }
  }

  // Speicherstand: Code anzeigen/kopieren, Code eingeben, neu anfangen
  const sp = el.querySelector('#m-savepanel');
  // Online-Konto im Speicherstand-Fenster (09.12.)
  function onlinePart(olMsg = '') {
    if (!onlineReady()) return '';
    const t = online.lastSync ? new Date(online.lastSync).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
    if (online.email && online.status !== 'out') return `<div class="ol-box on"><b>🔄 Online-Konto</b><p>Angemeldet als <b>${online.email}</b> · ${online.status === 'busy' ? 'gleiche ab …' : online.status === 'error' ? '⚠ gerade nicht erreichbar' : `✓ gesichert${t ? ` (${t})` : ''}`}</p>
      <p class="mut">Melde dich auf deinem anderen Handy mit derselben E-Mail an – dann haben beide denselben Spielstand. Der weiter fortgeschrittene Stand gewinnt.</p>
      <div class="row2"><button id="ol-sync">Jetzt abgleichen</button><button id="ol-out">Abmelden</button></div><p class="ol-msg">${olMsg || online.msg || ''}</p></div>`;
    return `<div class="ol-box"><b>🔄 Online-Konto</b><p class="mut">Mit einem Konto hast du auf allen Handys denselben Spielstand – automatisch nach jeder Runde.</p>
      <div class="ol-form"><input id="ol-mail" type="email" autocomplete="username" placeholder="E-Mail"><input id="ol-pw" type="password" autocomplete="current-password" placeholder="Passwort (mind. 6 Zeichen)"></div>
      <div class="row2"><button id="ol-in" class="primary">Anmelden</button><button id="ol-up">Konto erstellen</button></div><p class="ol-msg">${olMsg || online.msg || ''}</p></div>`;
  }
  function savePanel(msg = '', olMsg = '') {
    const code = exportCode();
    sp.innerHTML = `
      <div class="bh"><b>💾 Speicherstand</b><button class="sh-x" aria-label="Schließen">✕</button></div>
      <p class="mut">Dein Fortschritt wird automatisch auf diesem Gerät gespeichert. Safari kann ihn löschen, wenn du das Spiel lange nicht öffnest – kopiere deshalb ab und zu den Code (z. B. in deine Notizen). Mit dem Code kannst du den Fortschritt auch auf ein anderes Gerät mitnehmen.</p>
      ${onlineReady() && cloud.status !== 'on' ? '' : `<p class="sv-cloud">${cloud.status === 'on' ? '☁️ <b>Online gesichert</b> – dein Fortschritt liegt zusätzlich in deinem Claude-Konto und kommt beim nächsten Öffnen automatisch zurück.' : cloud.status === 'loading' ? '☁️ Verbinde mit dem Online-Speicher …' : '📱 <b>Nur auf diesem Gerät</b> – der Online-Speicher ist gerade nicht erreichbar. Kopiere zur Sicherheit den Code.'}</p>`}
      ${onlinePart(olMsg)}
      <p class="sv-stats">💎 ${save.crystals} · ${save.unlocked.length}/${KADER_IDS.length} Kreaturen · ${save.matches} Matches · ${save.wins} Siege · ${rankLabel()}</p>
      <div class="sv-code"><input id="sv-out" readonly value="${code}"><button id="sv-copy">Kopieren</button></div>
      <div class="sv-code"><input id="sv-in" placeholder="Code hier einfügen (CL2-…)"><button id="sv-load">Laden</button></div>
      <p class="sv-msg">${msg}</p>
      <button class="wide" id="sv-reset">Neu anfangen (alles löschen)</button>`;
    sp.querySelector('.sh-x').addEventListener('click', () => { sp.hidden = true; });
    // Online-Konto
    const say = (t) => { const m = sp.querySelector('.ol-msg'); if (m) m.textContent = t; };
    const creds = () => [sp.querySelector('#ol-mail')?.value.trim(), sp.querySelector('#ol-pw')?.value];
    sp.querySelector('#ol-in')?.addEventListener('click', async () => { const [m, p] = creds(); if (!m || !p) return say('Bitte E-Mail und Passwort eingeben.'); say('Melde an …'); const r = await signIn(m, p); refresh(); savePanel('', r.msg); });
    sp.querySelector('#ol-up')?.addEventListener('click', async () => { const [m, p] = creds(); if (!m || !p) return say('Bitte E-Mail und ein Passwort (mind. 6 Zeichen) eingeben.'); say('Lege Konto an …'); const r = await signUp(m, p); refresh(); savePanel('', r.msg); });
    sp.querySelector('#ol-out')?.addEventListener('click', () => { signOut(); savePanel('', 'Abgemeldet. Dein Spielstand bleibt auf diesem Gerät.'); });
    sp.querySelector('#ol-sync')?.addEventListener('click', async () => { say('Gleiche ab …'); const r = await sync(); refresh(); savePanel('', r === 'down' ? 'Neuerer Stand aus dem Online-Konto geladen ✓' : r === 'up' ? 'Online gesichert ✓' : online.msg || ''); });
    sp.querySelector('#sv-copy').addEventListener('click', async () => {
      const inp = sp.querySelector('#sv-out');
      let ok = false;
      try { await navigator.clipboard.writeText(code); ok = true; } catch (e) { inp.select(); try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } }
      sp.querySelector('.sv-msg').textContent = ok ? 'Code kopiert ✓' : 'Kopieren ging nicht – bitte den Code markieren und kopieren.';
    });
    sp.querySelector('#sv-load').addEventListener('click', () => {
      const r = importCode(sp.querySelector('#sv-in').value);
      refresh(); savePanel((r.ok ? '✓ ' : '⚠ ') + r.msg);
    });
    let sure = false;
    sp.querySelector('#sv-reset').addEventListener('click', (ev) => {
      if (!sure) { sure = true; ev.currentTarget.textContent = 'Wirklich alles löschen? Nochmal tippen'; ev.currentTarget.classList.add('danger'); return; }
      resetSave(); refresh(); savePanel('Fortschritt gelöscht – du startest neu.');
    });
  }
  el.querySelector('#m-save').addEventListener('click', () => { savePanel(); sp.hidden = false; });

  const api = {
    get open() { return !el.hidden; },
    refresh,
    show() {
      el.hidden = false; root.classList.add('in-menu'); refresh();
      requestAnimationFrame(() => paintBackground(bg));
      showHero(); clearInterval(heroT); heroT = setInterval(() => { heroI++; showHero(); }, 6000);
    },
    hide() { el.hidden = true; root.classList.remove('in-menu'); clearInterval(heroT); },
  };
  api.show();
  return api;
}
