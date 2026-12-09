// Benutzeroberfläche über dem Spiel: Karten, Lebensbalken, Schadenszahlen, Hinweise, Einstellungen.
import { ELEMENTS } from '../data/elements.js';
import { ROLES } from '../data/creatures.js';
import { CONFIG } from '../data/config.js';
import { xpProgress } from '../game/progression.js';
import { QUALITY } from '../core/engine.js';
import { ARENA } from '../data/config.js';
import { bossInfo } from '../game/jungle.js';
import { teamKills } from '../game/rift.js';
import { RECALL_TIME } from '../game/sim.js';
import { teamsLeft, creaturesLeft } from '../game/royale.js';
import { islandBiome, islandPlace, ISLAND_PLACES } from '../data/maps.js';
import { spotted } from '../game/vision.js';
import { ITEMS, SLOTS } from '../data/items.js';
import { save } from '../data/progress.js';
import { toggleFullscreen } from './fullscreen.js';
import { soundLevel, setSoundLevel } from '../audio/sfx.js';
import { musicLevel, setMusicLevel } from '../audio/music.js';

const $ = (sel, root = document) => root.querySelector(sel);
const h = (tag, cls, html) => { const el = document.createElement(tag); if (cls) el.className = cls; if (html !== undefined) el.innerHTML = html; return el; };

export function createHud(root) {
  root.innerHTML = `
    <div id="card-me" class="card me">
      <div class="portrait"><span class="lvl">1</span></div>
      <div class="info">
        <div class="name"></div>
        <div class="bar hp"><div></div><span></span></div>
        <div class="bar xp"><div></div></div>
      </div>
    </div>
    <div id="team" hidden></div>
    <div id="score" class="pill"><span class="b">0</span><i class="sep"> : </i><span class="r">0</span><small id="clock">0:00</small></div>
    <div id="card-foe" class="card foe">
      <div class="info">
        <div class="name"></div>
        <div class="bar hp"><div></div><span></span></div>
      </div>
      <div class="portrait"><span class="lvl">1</span></div>
    </div>
    <div id="top-right">
      <span id="fps" class="pill small" hidden></span>
      <button id="btn-settings" class="round" aria-label="Einstellungen">⚙︎</button>
    </div>
    <div id="lane-info" class="pill small" hidden></div>
    <div id="br-items" hidden></div>
    <div id="storm-tint" hidden></div>
    <canvas id="minimap" width="208" height="208" hidden></canvas>
    <div id="killfeed"></div>
    <div id="board" class="panel" hidden></div>
    <button id="btn-recall" hidden aria-label="Rückruf">🏠<em>Zurück</em></button>
    <div id="recall-bar" class="pill" hidden>Rückruf …<div><i></i></div></div>
    <div id="toast" hidden></div>
    <div id="result" class="panel" hidden></div>
    <div id="bars"></div>
    <div id="floaters"></div>
    <div id="center-msg" hidden></div>
    <div id="banner" hidden></div>
    <div id="flash"></div>
    <div id="rotate" class="panel">📱↻<br><b>Bitte ins Querformat drehen</b></div>
    <div id="settings" class="panel" hidden>
      <h3>Einstellungen</h3>
      <div class="row"><span>Grafik</span><div class="seg" id="seg-quality">${Object.entries(QUALITY).map(([k, q]) => `<button data-q="${k}">${q.label}</button>`).join('')}</div></div>
      <div class="row"><span>Gegner</span><div class="seg" id="seg-diff"><button data-d="0.35">Leicht</button><button data-d="0.6">Normal</button><button data-d="0.9">Schwer</button></div></div>
      <div class="row"><span>Ton</span><div class="seg" id="seg-sound"><button data-s="0">Aus</button><button data-s="1">Leise</button><button data-s="2">Normal</button></div></div>
      <div class="row"><span>Musik</span><div class="seg" id="seg-music"><button data-m="0">Aus</button><button data-m="1">Leise</button><button data-m="2">Normal</button></div></div>
      <div class="row"><span>Bildschirm</span><div class="seg"><button id="btn-full">⛶ Vollbild</button></div></div>
      <div class="row"><span>Figuren</span><div class="seg" id="seg-bodies"><button data-b="mix">3D + Bild</button><button data-b="sprite">Bilder</button><button data-b="smooth">3D glatt</button><button data-b="parts">3D alt</button></div></div>
      <div class="row"><span>Bildrate</span><div class="seg" id="seg-cap"><button data-c="30">30 · Akku</button><button data-c="60">60 · flüssig</button></div></div>
      <div class="row"><span>FPS anzeigen</span><div class="seg" id="seg-fps"><button data-f="1">An</button><button data-f="0">Aus</button></div></div>
      <div class="row"><span>Test</span><div class="seg"><button id="btn-level">+1 Level</button><button id="btn-restart">Neu starten</button></div></div>
      <div class="row2"><button id="btn-pick" class="wide">Kreaturen wechseln</button><button id="btn-book" class="wide">📖 Kreaturen-Buch</button></div>
      <div class="row2"><button id="btn-menu" class="wide">🏠 Hauptmenü</button></div>
      <p class="note">„Glatt“: jede Kreatur ist ein Körper aus einem Stück. Falls etwas falsch aussieht, auf „Bauteile“ zurückschalten.</p>
      <button id="btn-close" class="wide">Weiterspielen</button>
    </div>
    <div id="howto" class="panel" hidden>
      <b>Steuerung</b>
      <span>Linker Daumen: laufen · A: Angriff · Q W E R antippen oder zum Zielen ziehen · auf ✕ loslassen = abbrechen</span>
      <span class="pc">Am PC: Rechtsklick laufen · Q W E R zur Maus · A angreifen</span>
    </div>
  `;

  const barsEl = $('#bars', root);
  const floatersEl = $('#floaters', root);
  const bars = new Map();
  let floaters = []; const dmgAcc = new Map(); // gesammelte Kleinst-Schäden je Ziel
  const handlers = {};

  // Mitspieler-Liste (links unter der eigenen Karte)
  function fillTeam(state, me) {
    const box = $('#team', root);
    const mates = state.entities.filter((o) => o.kind === 'creature' && o.team === me.team && o !== me);
    const ids = mates.map((o) => o.id).join();
    if (box.dataset.ids !== ids) {
      box.dataset.ids = ids;
      box.innerHTML = mates.map((o) => `<div class="mate" data-id="${o.id}"><div class="portrait"><span class="lvl"></span><b class="rt"></b></div><div class="bar hp"><div></div></div></div>`).join('');
    }
    for (const o of mates) {
      const row = box.querySelector(`[data-id="${o.id}"]`);
      const pt = $('.portrait', row);
      const img = o.def.stages[o.stage].img;
      if (pt.dataset.src !== img) { pt.dataset.src = img; pt.style.backgroundImage = `url(${img})`; row.style.setProperty('--el', ELEMENTS[o.def.element].color); }
      $('.lvl', row).textContent = o.level;
      $('.hp > div', row).style.width = `${Math.max(0, (o.hp / o.maxHp) * 100)}%`;
      $('.rt', row).textContent = o.dead ? (o.respawnT > 1e6 ? '💀' : Math.ceil(o.respawnT)) : '';
      row.classList.toggle('dead', o.dead);
      row.classList.toggle('low', !o.dead && o.hp < o.maxHp * 0.3);
    }
  }

  function fillCard(card, e) {
    if (card.id === 'card-me') { const f = save.cosm.frame; if (card.dataset.frame !== f) { card.dataset.frame = f; card.querySelector('.portrait').className = 'portrait' + (f ? ' frame-' + f : ''); } }
    const el = ELEMENTS[e.def.element];
    card.style.setProperty('--el', el.color);
    const pt = $('.portrait', card);
    const img = e.def.stages[e.stage].img;
    if (pt.dataset.src !== img) { pt.dataset.src = img; pt.style.backgroundImage = `url(${img})`; }
    const st = e.def.stages[e.stage];
    const key = e.def.id + ':' + e.stage;
    if (card.dataset.key !== key) {
      card.dataset.key = key;
      $('.name', card).innerHTML = `${st.label} <small>${ROLES[e.def.role].name} · ${el.name} · ${e.stage ? 'Entwicklung ' + e.stage : 'Grundform'}</small>`;
    }
    $('.lvl', card).textContent = e.level;
    $('.hp > div', card).style.width = `${Math.max(0, (e.hp / e.maxHp) * 100)}%`;
    $('.hp > span', card).textContent = `${Math.ceil(Math.max(0, e.hp))} / ${Math.round(e.maxHp)}`;
    const xp = $('.xp > div', card);
    if (xp) xp.style.width = `${xpProgress(e) * 100}%`;
    card.classList.toggle('dead', e.dead);
  }

  const clock = (sec) => { const t = Math.ceil(sec); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  // Turm ist geschützt, solange der/die Türme davor stehen (needs: Schlüssel oder Liste, needMode 'any'/'all')
  function isShielded(e, list) {
    if (!e.needs) return false;
    const keys = Array.isArray(e.needs) ? e.needs : [e.needs];
    const alive = (k) => list.some((o) => o.e.key === k && !o.e.dead);
    return e.needMode === 'any' ? keys.every(alive) : keys.some(alive);
  }

  // Minikarte: oben = +z, rechts = +x (wie die Kamera)
  let api_invalidate = () => {};
  const mm = $('#minimap', root);
  const mctx = mm.getContext('2d');
  let mmBase = null, mmMap = null;
  function mmPos(x, z) {
    const W = mm.width, pad = 8, E = Math.max(ARENA.hx, ARENA.hz); // gleicher Maßstab in beide Richtungen
    return [pad + ((x + E) / (2 * E)) * (W - 2 * pad), pad + ((E - z) / (2 * E)) * (W - 2 * pad)];
  }
  function mmWorld(px, py) { // Umkehrung von mmPos (Tippen auf die Minikarte)
    const W = mm.width, pad = 8, E = Math.max(ARENA.hx, ARENA.hz);
    return { x: ((px - pad) / (W - 2 * pad)) * 2 * E - E, z: E - ((py - pad) / (W - 2 * pad)) * 2 * E };
  }
  mm.addEventListener('pointerdown', (ev) => {
    if (!hud.onMinimapTap) return;
    const r = mm.getBoundingClientRect();
    hud.onMinimapTap(mmWorld((ev.clientX - r.left) / r.width * mm.width, (ev.clientY - r.top) / r.height * mm.height));
  });
  function minimapBase() {
    const c = document.createElement('canvas'); c.width = mm.width; c.height = mm.height;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(30, 70, 45, 0.55)'; g.fillRect(0, 0, c.width, c.height);
    if (ARENA.bridge) { // Wasser, Ufer und die Brücke
      const [x0] = mmPos(-ARENA.shoreX, 0), [x1] = mmPos(ARENA.shoreX, 0), [, y0] = mmPos(0, ARENA.hz + 0.6), [, y1] = mmPos(0, -ARENA.hz - 0.6);
      g.fillStyle = 'rgba(40, 110, 140, 0.7)'; g.fillRect(x0, 0, x1 - x0, c.height);
      g.fillStyle = 'rgba(170, 160, 140, 0.8)'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    if (ARENA.biomes) { // Kreatur-Insel: Meer, Insel mit Gebieten in ihren Farben, Wege
      g.fillStyle = 'rgba(30, 70, 110, 0.75)'; g.fillRect(0, 0, c.width, c.height);
      const BC = { forest: '#3f7a34', temple: '#25642d', archipel: '#4f7f5a', desert: '#c8a060', fjord: '#dfe8f2', volcano: '#5a3e38', cliffs: '#6f7a6c', crystal: '#5a4f8a', swamp: '#3c5530', factory: '#6a5e52', harbor: '#a09a8a' };
      const step = 4;
      for (let py = 0; py < c.height; py += step) for (let px = 0; px < c.width; px += step) {
        const w = mmWorld(px + step / 2, py + step / 2);
        if (Math.hypot(w.x, w.z) > (ARENA.radius || 52)) continue;
        g.fillStyle = BC[islandBiome(w.x, w.z)]; g.fillRect(px, py, step, step);
      }
      g.strokeStyle = 'rgba(225, 205, 150, 0.6)'; g.lineWidth = 2.5; g.lineCap = 'round';
      for (const path of ARENA.roads || []) { g.beginPath(); path.forEach(([x, z], i) => { const [px, py] = mmPos(x, z); if (i) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke(); }
      for (const o of ARENA.obstacles || []) if (['house', 'factory', 'pyramid', 'hut', 'chimney'].includes(o.kind)) { const [x, y] = mmPos(o.x, o.z), w = Math.max(2, o.r * 1.6 * (mm.width - 16) / (2 * Math.max(ARENA.hx, ARENA.hz))); g.fillStyle = o.kind === 'house' ? '#c8604a' : '#4a443e'; g.fillRect(x - w / 2, y - w / 2, w, w); }
      for (const j of ARENA.jumpPads || []) { const [x, y] = mmPos(j.x, j.z), [tx, ty] = mmPos(j.tx, j.tz); g.strokeStyle = 'rgba(110, 255, 150, 0.8)'; g.lineWidth = 1; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]); g.fillStyle = '#6aff96'; g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); }
    }
    if (ARENA.theme === 'volcano') { g.fillStyle = 'rgba(60, 40, 36, 0.6)'; g.fillRect(0, 0, c.width, c.height); }
    if (ARENA.theme === 'fjord') { g.fillStyle = 'rgba(200, 215, 230, 0.35)'; g.fillRect(0, 0, c.width, c.height); }
    if (ARENA.theme === 'desert') { g.fillStyle = 'rgba(150, 110, 60, 0.55)'; g.fillRect(0, 0, c.width, c.height); }
    const sc = (mm.width - 16) / (2 * Math.max(ARENA.hx, ARENA.hz)); // Weltmaß → Minikarte
    const crater = (ARENA.obstacles || []).find((o) => o.kind === 'crater');
    if (crater) { // Glutkrater: dunkler Rand, glühender See
      const [x, y] = mmPos(crater.x, crater.z);
      g.fillStyle = 'rgba(25, 18, 18, 0.9)'; g.beginPath(); g.arc(x, y, crater.r * sc, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255, 110, 30, 0.85)'; g.beginPath(); g.arc(x, y, crater.r * 0.8 * sc, 0, Math.PI * 2); g.fill();
    }
    for (const p of ARENA.ponds || []) { // Lava orange, Wasser blau – pro Teich
      const lava = p.lava || (ARENA.lava && !crater && !ARENA.biomes);
      g.fillStyle = p.ice ? 'rgba(190, 235, 255, 0.85)' : p.sand ? 'rgba(110, 72, 36, 0.8)' : lava ? 'rgba(255, 110, 30, 0.8)' : 'rgba(70, 150, 210, 0.75)';
      const [x, y] = mmPos(p.x, p.z); g.beginPath(); g.ellipse(x, y, Math.max(3, (p.rx || 3) * sc), Math.max(3, (p.rz || p.rx || 3) * sc), 0, 0, Math.PI * 2); g.fill();
    }
    for (const o of ARENA.obstacles || []) if (o.kind === 'canyon') { // Felswände als dunkle Punkte
      const [x, y] = mmPos(o.x, o.z); g.fillStyle = 'rgba(80, 45, 25, 0.7)'; g.beginPath(); g.arc(x, y, Math.max(2, o.r * sc), 0, Math.PI * 2); g.fill();
    }
    for (const c of ARENA.channels || []) { // Sturmarchipel: Seekanäle (mit Lücke für die Brücke)
      const [ax, ay] = mmPos(c.a[0], c.a[1]), [bx, by] = mmPos(c.b[0], c.b[1]);
      g.strokeStyle = 'rgba(40, 130, 170, 0.9)'; g.lineWidth = Math.max(4, 2.6 * sc); g.lineCap = 'round';
      if (c.gap == null) { g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); continue; } // Flussabschnitt ohne Brücke
      const gx = ax + (bx - ax) * c.gap, gy = ay + (by - ay) * c.gap, ux = (bx - ax), uy = (by - ay), ul = Math.hypot(ux, uy) || 1, cut = 2.2 * sc;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(gx - ux / ul * cut, gy - uy / ul * cut); g.moveTo(gx + ux / ul * cut, gy + uy / ul * cut); g.lineTo(bx, by); g.stroke();
    }
    if (ARENA.altar) { // Dschungeltempel: Tempelplatz mit Altar
      const [x, y] = mmPos(ARENA.altar.x, ARENA.altar.z);
      g.fillStyle = 'rgba(205, 200, 170, 0.75)'; g.beginPath(); g.arc(x, y, 7.6 * sc, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(90, 90, 70, 0.9)'; g.lineWidth = 2; g.stroke();
    }
    for (const cv of ARENA.caves || []) { // Kristallhöhlen: Paare mit gestrichelter Linie
      const [ax, ay] = mmPos(cv.a.x, cv.a.z), [bx, by] = mmPos(cv.b.x, cv.b.z);
      g.setLineDash([3, 4]); g.strokeStyle = 'rgba(200, 130, 255, 0.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.setLineDash([]);
      for (const [x, y] of [[ax, ay], [bx, by]]) { g.fillStyle = '#c070ff'; g.strokeStyle = '#2a0a4a'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
    }
    g.strokeStyle = 'rgba(225, 205, 150, 0.75)'; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const path of [...Object.values(ARENA.lanes || {}), ...(ARENA.lanes ? ARENA.roads || [] : [])]) {
      g.lineWidth = ARENA.lanes[Object.keys(ARENA.lanes).find((k) => ARENA.lanes[k] === path)] ? 7 : 4.5;
      g.beginPath();
      path.forEach(([x, z], i) => { const [px, py] = mmPos(x, z); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
      g.stroke();
    }
    return c;
  }
  // nach einem Grafik-Neustart des iPhones kann auch dieses Bild leer sein → neu malen
  api_invalidate = () => { mmBase = null; };
  // Glutkrater: Lava-Regen-Anzeige oben (Countdown bzw. „läuft“)
  const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  const rain = (state) => {
    if (state.aval) { // Frostfjord: Lawinen
      const A = state.aval;
      return A.left || A.zones.length ? ' · <b class="r">🏔️ Lawinen!</b>' : ` · 🏔️ ${mmss(Math.max(0, Math.ceil(A.nextT - state.time)))}`;
    }
    if (state.monument) { // Sturmarchipel: Sturmwächter
      const M = state.monument, g = M.entityId && state.entities.find((o) => o.id === M.entityId && !o.dead);
      return g ? ' · <b class="b">⚡ Sturmwächter!</b>' : M.nextT >= 0 ? ` · ⚡ ${mmss(Math.max(0, Math.ceil(M.nextT - state.time)))}` : '';
    }
    if (state.altar || state.monsoon) { // Dschungeltempel: Altar und Monsun
      const A = state.altar, M = state.monsoon;
      let out = '';
      if (A) {
        if (A.active) { const p = Math.max(A.prog.blue, A.prog.red); out += p > 0.05 ? ` · <b class="${A.prog.blue >= A.prog.red ? 'b' : 'r'}">🛕 ${Math.round(p / 5 * 100)} %</b>` : ' · <b class="b">🛕 Altar bereit!</b>'; }
        else out += ` · 🛕 ${mmss(Math.max(0, Math.ceil(A.nextT - state.time)))}`;
      }
      if (M) out += M.on ? ' · <b class="r">🌧️ Monsun</b>' : ` · 🌧️ ${mmss(Math.max(0, Math.ceil(M.nextT - state.time)))}`;
      return out;
    }
    const W = state.storm; // Kristallwüste: Sandsturm
    if (W) { if (W.on) return ' · <b class="r">🌪️ Sandsturm!</b>'; const t = Math.max(0, Math.ceil(W.nextT - state.time)); return ` · 🌪️ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
    const L = state.lavaRain; if (!L) return '';
    if (L.on) return ' · <b class="r">☄️ Lava-Regen!</b>';
    const t = Math.max(0, Math.ceil(L.nextT - state.time));
    return ` · ☄️ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };
  function drawMinimap(state, me) {
    if (mmMap !== ARENA.id || !mmBase) { mmBase = minimapBase(); mmMap = ARENA.id; }
    const g = mctx;
    g.clearRect(0, 0, mm.width, mm.height);
    g.drawImage(mmBase, 0, 0);
    const col = state.royale ? (t) => (t === me.team ? '#5fb4ff' : t === 'neutral' ? '#ffc95a' : '#ff5a6a') : (t) => (t === 'blue' ? '#5fb4ff' : t === 'red' ? '#ff5a6a' : '#ffc95a');
    if (state.zone) { // Battle Royale: Sturm (außen lila), jetziger und nächster Kreis
      const Z = state.zone, sc = (mm.width - 16) / (2 * Math.max(ARENA.hx, ARENA.hz));
      const [zx, zy] = mmPos(Z.x, Z.z);
      g.save(); g.beginPath(); g.rect(0, 0, mm.width, mm.height); g.arc(zx, zy, Math.max(0.5, Z.r * sc), 0, Math.PI * 2, true);
      g.fillStyle = 'rgba(140, 60, 230, 0.38)'; g.fill('evenodd'); g.restore();
      g.strokeStyle = '#c99aff'; g.lineWidth = 2; g.beginPath(); g.arc(zx, zy, Math.max(0.5, Z.r * sc), 0, Math.PI * 2); g.stroke();
      if (Z.to && Z.to.r < Z.r - 0.5) { const [nx, ny] = mmPos(Z.to.x, Z.to.z); g.setLineDash([4, 3]); g.strokeStyle = '#ffffff'; g.lineWidth = 1.8; g.beginPath(); g.arc(nx, ny, Math.max(2, Z.to.r * sc), 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
      for (const ch of state.chests || []) { if (ch.open) continue; const [x, y] = mmPos(ch.x, ch.z); g.fillStyle = ch.drop ? '#d8a8ff' : '#ffcf4a'; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 1; g.fillRect(x - 2.5, y - 2, 5, 4); g.strokeRect(x - 2.5, y - 2, 5, 4); }
      for (const p of state.packs || []) { if (state.time < p.nextT) continue; const [x, y] = mmPos(p.x, p.z); g.fillStyle = '#5cf08a'; g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill(); }
    }
    for (const z of state.aval?.zones || []) { // Lawinen-Warnung
      const [x, y] = mmPos(z.x, z.z); g.fillStyle = 'rgba(255, 255, 255, 0.85)'; g.strokeStyle = '#c0392b'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    for (const q of state.shrines || []) { // Sturm-Schreine: türkis, wenn bereit
      const [x, y] = mmPos(q.x, q.z); g.fillStyle = state.time >= q.readyT ? '#5affff' : 'rgba(60, 90, 100, 0.9)'; g.strokeStyle = '#0a2a3a'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    if (state.altar) { // Altar: leuchtet grün, wenn aktiv
      const [x, y] = mmPos(state.altar.x, state.altar.z);
      g.fillStyle = state.altar.active ? '#6affb0' : 'rgba(80, 110, 90, 0.9)'; g.strokeStyle = '#0a2a18'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 5, y); g.lineTo(x, y + 6); g.lineTo(x - 5, y); g.closePath(); g.fill(); g.stroke();
    }
    for (const k of state.lavaRain?.rocks || []) { // Lava-Regen: Einschlagstellen
      const [x, y] = mmPos(k.x, k.z); g.fillStyle = 'rgba(255, 120, 30, 0.75)'; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
    }
    // Nebel wie in LoL: Gegner (Kreaturen, Minions, Begleiter) nur, wenn jemand aus deinem Team sie gerade sieht
    // Minions zuerst (darunter), als gut sichtbare Punkte mit dunklem Rand (Wunsch 23.11.)
    for (const e of state.entities) {
      if (e.dead || !e.minion || !spotted(state, me.team, e)) continue;
      const [x, y] = mmPos(e.x, e.z);
      g.fillStyle = col(e.team); g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 1;
      g.beginPath(); g.arc(x, y, e.kind === 'super' ? 3.6 : 2.6, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    for (const e of state.entities) {
      if (e.dead || e.minion) continue;
      if (!spotted(state, me.team, e)) continue;
      const [x, y] = mmPos(e.x, e.z);
      if (e.structure) {
        const s = e.kind === 'nexus' ? 9 : 6;
        g.fillStyle = col(e.team); g.strokeStyle = '#000'; g.lineWidth = 1.5;
        g.fillRect(x - s / 2, y - s / 2, s, s); g.strokeRect(x - s / 2, y - s / 2, s, s);
      } else if (e.boss) {
        g.fillStyle = e.team === 'neutral' ? '#ffc95a' : col(e.team); g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke();
      } else if (e.type === 'monument') { // Sturmwächter: großer türkiser Blitz-Punkt
        g.fillStyle = '#9affff'; g.strokeStyle = '#0a2a3a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); g.stroke();
      } else if (e.kind === 'monster') {
        g.fillStyle = 'rgba(255, 201, 90, 0.85)'; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
      } else if (e.kind === 'creature') {
        g.fillStyle = col(e.team); g.beginPath(); g.arc(x, y, e === me ? 7 : 5.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = e === me ? '#ffe27a' : '#fff'; g.lineWidth = e === me ? 2.5 : 1.5; g.stroke();
      } else {
        g.fillStyle = col(e.team); g.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
  }

  // Kill-Meldungen (rechts unter der Minikarte)
  const feedEl = $('#killfeed', root);
  function feed(html, good) {
    const d = h('div', 'kf ' + (good ? 'good' : 'bad'), html);
    feedEl.prepend(d);
    while (feedEl.children.length > 4) feedEl.lastChild.remove();
    setTimeout(() => d.classList.add('out'), 4500);
    setTimeout(() => d.remove(), 5200);
  }

  // Übersichtstafel aller Kreaturen (Punktestand antippen, am PC Tab)
  const boardEl = $('#board', root);
  let boardState = null, boardMe = null, boardT = 0;
  function renderBoard() {
    const state = boardState, me = boardMe;
    if (!state || !me) return;
    const row = (e) => {
      const st = e.def.stages[e.stage];
      const items = (e.items || []).map((id) => `<span title="${ITEMS[id].name}">${ITEMS[id].icon}</span>`).join('') + '<span class="empty"></span>'.repeat(Math.max(0, SLOTS - (e.items || []).length));
      return `<div class="br ${e === me ? 'me' : ''} ${e.dead ? 'dead' : ''}">
        <span class="pt" style="background-image:url(${st.img});--el:${ELEMENTS[e.def.element].color}"><b>${e.level}</b></span>
        <span class="nm">${st.label}<small>${ROLES[e.def.role].name}${e.dead ? ` · ⏳ ${Math.ceil(e.respawnT)} s` : ''}</small></span>
        <span class="kda">${e.kills} / ${e.deaths} / ${e.assists || 0}</span>
        <span class="its">${items}</span>
      </div>`;
    };
    const team = (t) => state.entities.filter((e) => e.kind === 'creature' && e.team === t);
    const tw = (t) => state.entities.filter((x) => x.kind === 'tower' && x.team === t && !x.dead).length;
    boardEl.innerHTML = `
      <div class="bh"><b>Übersicht</b><small>Siege / Niederlagen / Mithilfe</small><button class="sh-x" aria-label="Schließen">✕</button></div>
      <div class="bt"><div class="side blue"><h4>Dein Team · 🗼 ${tw(me.team)}</h4>${team(me.team).map(row).join('')}</div>
      <div class="side red"><h4>Gegner · 🗼 ${tw(me.team === 'blue' ? 'red' : 'blue')}</h4>${team(me.team === 'blue' ? 'red' : 'blue').map(row).join('')}</div></div>`;
    $('.sh-x', boardEl).addEventListener('click', () => { boardEl.hidden = true; });
  }
  $('#score', root).addEventListener('click', () => { if (!boardState?.lane) return; boardEl.hidden = !boardEl.hidden; if (!boardEl.hidden) renderBoard(); });
  window.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Tab' || !boardState?.lane) return;
    ev.preventDefault(); boardEl.hidden = !boardEl.hidden; if (!boardEl.hidden) renderBoard();
  });

  const hud = {
    on(name, fn) { handlers[name] = fn; },
    // Meldung „X besiegt Y“
    killFeed(state, killer, victim, myTeam) {
      const nm = (e) => {
        if (!e) return 'Unbekannt';
        if (e.kind === 'creature' || e.kind === 'clone') return e.def.stages[e.stage].label;
        return { tower: 'Turm', nexus: 'Nexus', melee: 'Minion', ranged: 'Minion', companion: 'Boss-Begleiter', monster: 'Monster', bossA: 'Boss A', bossB: 'Boss B' }[e.kind] || 'Unbekannt';
      };
      const dot = (e) => (!e || e.team === 'neutral' ? '🟠' : e.team === myTeam ? '🔵' : '🔴');
      if (!killer && state.royale) { feed(`🌀 <b>Sturm</b> <i>⚔</i> ${dot(victim)} <b>${nm(victim)}</b>`, victim.team !== myTeam); return; }
      feed(`${dot(killer)} <b>${nm(killer)}</b> <i>⚔</i> ${dot(victim)} <b>${nm(victim)}</b>`, victim.team !== myTeam);
    },
    royaleOut(name, place, mine) { feed(`${mine ? '💀' : '🏳️'} <b>${name}</b> ist raus · Platz ${place}`, !mine); },
    towerFeed(tower, myTeam) {
      feed(`🗼 ${tower.team === myTeam ? 'Euer' : 'Gegnerischer'} Turm (${{ top: 'Top', mid: 'Mid', bot: 'Bot' }[tower.laneName] || 'Basis'}) zerstört`, tower.team !== myTeam);
    },
    showHowto(ms = 7000) {
      const el = $('#howto', root);
      el.hidden = false;
      clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, ms);
    },
    update(state, me, foe) {
      boardState = state; boardMe = me;
      if (!boardEl.hidden) { if (!state.lane) boardEl.hidden = true; else if ((boardT -= 1) <= 0) { boardT = 20; renderBoard(); } }
      const li = $('#lane-info', root);
      const rift = !!state.rift, br = !!state.royale;
      root.classList.toggle('br', br);
      $('#minimap', root).hidden = !rift && !br;
      $('#btn-recall', root).hidden = !rift || !!state.bridge; // Brücken-Arena: kein Rückruf (die Basis heilt hier nicht)
      if (rift) {
        const left = (t) => state.entities.filter((x) => x.kind === 'tower' && x.team === t && !x.dead).length;
        const boss = (k, name) => {
          const b = bossInfo(state, k);
          if (!b) return '';
          if (b.alive) return `<b class="boss">${name} ⚠</b>`;
          return b.in != null ? `${name} ${clock(b.in)}` : `${name} ✓`;
        };
        li.hidden = false;
        if (state.bridge) {
          const ready = (state.packs || []).filter((p) => state.time >= p.nextT).length;
          li.innerHTML = `🗼 <b class="b">${left('blue')}</b> : <b class="r">${left('red')}</b> · 💚 Heilpakete ${ready}/${(state.packs || []).length}${state.time > 420 ? ' · <b class="r">Türme bröckeln</b>' : ''}`;
        } else
        li.innerHTML = `🗼 <b class="b">${left('blue')}</b> : <b class="r">${left('red')}</b> · ${boss('A', '🗿 Boss A')} · ${boss('B', '🔮 Boss B')}${state.buffs?.blue > state.time ? ' · <b class="b">✦ Bonus</b>' : ''}${state.time > 1200 ? ' · <b class="r">Spätphase</b>' : ''}${rain(state)}`;
        drawMinimap(state, me);
        const rb = $('#recall-bar', root);
        if (me.recallT > 0 && !me.dead) {
          rb.hidden = false;
          $('i', rb).style.width = `${Math.min(100, (1 - me.recallT / RECALL_TIME) * 100)}%`;
        } else rb.hidden = true;
        $('#btn-recall', root).classList.toggle('on', me.recallT > 0);
      } else if (br) { // Battle Royale: Teams/Kreaturen übrig, Sturm-Zeit, Schonzeit
        const Z = state.zone, R = state.royale;
        const z = !Z ? '' : Z.shrinking ? '<b class="r">🌀 Sturm zieht zu!</b>' : Z.phase < 5 && Z.to.r < Z.r - 0.5 ? `🌀 ${mmss(Math.max(0, Math.ceil(Z.hold - state.time)))}` : '🌀 Endkreis';
        li.hidden = false;
        li.innerHTML = `${R.size > 1 ? `👥 <b>${teamsLeft(state)}</b> Teams · ` : ''}👤 <b>${creaturesLeft(state)}</b> übrig · ${z}${state.time < R.peace ? ` · 🕊️ Schonzeit ${Math.ceil(R.peace - state.time)} s` : ''}`;
        drawMinimap(state, me);
        const outside = Z && !me.dead && Math.hypot(me.x - Z.x, me.z - Z.z) > Z.r;
        if (ARENA.biomes && !me.dead) { const pl = islandPlace(me.x, me.z), id = pl && Math.hypot(me.x - pl.x, me.z - pl.z) < pl.r * 0.8 ? pl.id : null; if (id !== hud._place) { hud._place = id; if (id) hud.banner(`📍 ${pl.name}`, 'info'); } }
        $('#storm-tint', root).hidden = !outside;
        const bi = $('#br-items', root), key = (me.items || []).join();
        bi.hidden = false;
        if (bi.dataset.k !== key) { bi.dataset.k = key; bi.innerHTML = (me.items || []).map((id) => `<span title="${ITEMS[id].name}">${ITEMS[id].icon}</span>`).join('') + '<span class="empty"></span>'.repeat(Math.max(0, SLOTS - (me.items || []).length)); }
      } else if (state.lane) {
        const left = (t) => state.entities.filter((x) => x.kind === 'tower' && x.team === t && !x.dead).length;
        li.hidden = false;
        li.innerHTML = `🗼 <b class="b">${left('blue')}</b> : <b class="r">${left('red')}</b> · nächste Welle ${Math.max(0, Math.ceil(state.lane.waveT))} s`;
      } else li.hidden = true;
      if (!br) { $('#br-items', root).hidden = true; $('#storm-tint', root).hidden = true; }
      fillCard($('#card-me', root), me);
      // Klassisch: statt des Gegners die Lebenspunkte der Mitspieler zeigen
      const team = !!state.rift || (br && state.royale.size > 1);
      $('#card-foe', root).hidden = team || br;
      $('#team', root).hidden = !team;
      if (team) fillTeam(state, me);
      else if (foe) fillCard($('#card-foe', root), foe);
      $('#score', root).classList.toggle('br', br);
      $('#score .b', root).textContent = br ? `⚔ ${me.kills}` : state.rift ? teamKills(state, 'blue') : me.kills;
      $('#score .r', root).textContent = br ? `👤 ${creaturesLeft(state)}` : state.rift ? teamKills(state, 'red') : foe ? foe.kills : 0;
      const t = Math.floor(state.time);
      $('#clock', root).textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      const msg = $('#center-msg', root);
      if (state.rift) $('#recall-bar', root).hidden ||= me.dead;
      if (me.dead && br) { msg.hidden = false; msg.innerHTML = `Ausgeschieden!<small>${state.entities.some((o) => o.kind === 'creature' && !o.dead && o.team === me.team) ? 'Dein Team kämpft weiter – du schaust zu' : 'Gleich kommt die Auswertung …'}</small><small class="look">👆 Wischen oder Minikarte antippen, um dich umzusehen</small>`; }
      else if (me.dead) { msg.hidden = false; msg.innerHTML = `Besiegt!<small>Wiederbelebung in ${Math.ceil(me.respawnT)} …</small>${state.rift ? '<small class="look">👆 Wischen oder Minikarte antippen, um dich umzusehen</small>' : ''}`; }
      else msg.hidden = true;
    },
    setFps(text, show) { const f = $('#fps', root); f.hidden = !show; f.textContent = text; },
    setBodies(v) { root.querySelectorAll('#seg-bodies button').forEach((b) => b.classList.toggle('on', b.dataset.b === v)); },
    setQuality(q) { root.querySelectorAll('#seg-quality button').forEach((b) => b.classList.toggle('on', b.dataset.q === q)); },
    setDifficulty(d) { root.querySelectorAll('#seg-diff button').forEach((b) => b.classList.toggle('on', +b.dataset.d === d)); },
    setFpsCap(v) { root.querySelectorAll('#seg-cap button').forEach((b) => b.classList.toggle('on', +b.dataset.c === v)); },
    setFpsToggle(on) { root.querySelectorAll('#seg-fps button').forEach((b) => b.classList.toggle('on', (b.dataset.f === '1') === on)); },

    invalidateMinimap() { api_invalidate(); },
    updateBars(list, meId) {
      const seen = new Set();
      for (const { e, x, y, visible } of list) {
        seen.add(e.id);
        let b = bars.get(e.id);
        // Neues Match: dieselbe Nummer kann jetzt ein anderes Wesen sein (vorher z. B. ein Minion oder ein Gegner) → Balken neu bauen,
        // sonst behielt er die alte Farbe/Größe (alle Balken sahen gleich aus, passten nicht zur Anzeige oben links)
        if (b && (b._e !== e || b._me !== meId)) { b.remove(); bars.delete(e.id); b = null; }
        if (!b) {
          const kind = e.kind === 'creature' || !e.kind ? '' : e.boss ? ' boss' : e.structure ? ' struct' : ' mini';
          // Farben: du = grün, Mitspieler = blau, Gegner = rot (dein Team kann auch Rot sein)
          const myTeam = list.find((o) => o.e.id === meId)?.e.team || 'blue';
          const side = e.id === meId ? 'me' : e.team === myTeam ? 'ally' : e.team === 'neutral' ? 'enemy neutral' : 'enemy';
          b = h('div', 'ubar ' + side + kind, '<span class="lv"></span><div class="hpb"><div></div></div>');
          b._e = e; b._me = meId;
          barsEl.appendChild(b); bars.set(e.id, b);
        }
        const show = visible && !e.dead;
        b.style.display = show ? '' : 'none';
        if (!show) continue;
        b.style.transform = `translate(${x}px, ${y}px)`;
        b.querySelector('.lv').textContent = e.level;
        b.querySelector('.hpb > div').style.width = `${(e.hp / e.maxHp) * 100}%`;
        b.classList.toggle('burn', e.status.burn > 0);
        b.classList.toggle('stun', e.status.stun > 0);
        if (e.structure) b.classList.toggle('shielded', isShielded(e, list));
      }
      for (const [id, b] of bars) if (!seen.has(id)) { b.remove(); bars.delete(id); }
    },

    damageNumber(e, amount, o = {}) {
      // 09.12.: Brennen/Gift/Bluten und Kleinsttreffer werden gesammelt und nur alle 0,5 s als eine Zahl gezeigt (kein Zahlensalat)
      if (o.dot || amount < 5) {
        const k = e.id + (o.mine ? 'm' : '');
        const acc = dmgAcc.get(k) || { e, sum: 0, t: 0, mine: o.mine };
        acc.sum += amount; dmgAcc.set(k, acc);
        return;
      }
      amount = Math.round(amount); // nie „-0.7979999…“
      if (amount < 1) return;
      const cls = o.dot ? 'dot' : o.blocked ? 'blocked' : o.eff > 1 ? 'super' : o.eff < 1 ? 'weak' : '';
      hud.floatText(e, (o.blocked ? '🛡 ' : '') + '-' + amount + (o.eff > 1 && !o.dot ? '!' : ''), null, o.eff > 1, cls + (o.mine ? ' mine' : ''));
    },

    floatText(e, text, color, big, cls = '') {
      if (floaters.length > 24) { floaters[0].el.remove(); floaters.shift(); }
      const el = h('div', `float ${cls} ${big ? 'big' : ''}`, text);
      if (color) el.style.color = color;
      floatersEl.appendChild(el);
      floaters.push({ e, el, t: 0, life: big ? 1.1 : 0.85, dx: (Math.random() - 0.5) * 40 });
    },

    tickFloaters(dt, posFn) {
      for (const [k, a] of dmgAcc) {
        a.t += dt;
        if (a.t < 0.5) continue;
        dmgAcc.delete(k);
        const n = Math.round(a.sum);
        if (n >= 1 && !a.e.dead) hud.floatText(a.e, '-' + n, null, false, 'dot' + (a.mine ? ' mine' : ''));
      }
      floaters = floaters.filter((f) => {
        f.t += dt;
        if (f.t >= f.life) { f.el.remove(); return false; }
        const p = posFn(f.e);
        const k = f.t / f.life;
        f.el.style.transform = `translate(${p.x + f.dx * k}px, ${p.y - 26 - k * 46}px) translate(-50%, -50%) scale(${k < 0.15 ? 0.6 + k * 3 : 1})`;
        f.el.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
        return true;
      });
    },

    // kurzer Hinweis oben (z. B. „Turm zerstört!“). type: good | bad | info
    banner(text, type = 'info') {
      const t = $('#toast', root);
      t.hidden = false; t.className = type; t.textContent = text;
      t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
      clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 2600);
    },

    // Ergebnis nach dem Lane-Kampf
    showResult({ win, time, kills, deaths, assists = 0, level, towers, gold, reward, crystals, next, meta, royale }) {
      const r = $('#result', root);
      const m = Math.floor(time / 60), sec = String(Math.floor(time % 60)).padStart(2, '0');
      const rew = reward ? `<div class="reward"><b>+${reward.total} 💎</b><small>${reward.parts.map(([n, v]) => `${n} +${v}`).join(' · ')}</small>
          <span>Du hast jetzt <b>${crystals} 💎</b>${next ? (crystals >= next.price ? ` – genug für <b>${next.name}</b>! Im Auswahlbildschirm freischalten.` : ` · ${next.name} kostet ${next.price} 💎 (noch ${next.price - crystals})`) : ' · alle Kreaturen frei ✓'}</span></div>` : '';
      const B = royale;
      r.innerHTML = B ? `<h2 class="${win ? 'win' : 'lose'}">${win ? '🏆 Sieg! Platz 1' : `Platz ${B.place} von ${B.n}`}</h2>
        <p>${win ? (B.size > 1 ? 'Euer Team hat als letztes überlebt!' : 'Du hast als Letzte*r überlebt!') : B.place <= 3 ? 'Knapp! Fast ganz oben.' : 'Du bist ausgeschieden.'}</p>
        <div class="stats"><span>Zeit<b>${m}:${sec}</b></span><span>Platz<b>${B.place}/${B.n}</b></span><span>Siege<b>${kills}</b></span><span>Level<b>${level}</b></span><span>Truhen<b>${B.chests}</b></span></div>`
        : `<h2 class="${win ? 'win' : 'lose'}">${win ? '🏆 Sieg!' : 'Niederlage'}</h2>
        <p>${win ? 'Ihr habt den gegnerischen Nexus zerstört.' : 'Euer Nexus wurde zerstört.'}</p>
        <div class="stats"><span>Zeit<b>${m}:${sec}</b></span><span>S / N / M<b>${kills}/${deaths}/${assists}</b></span><span>Level<b>${level}</b></span><span>Türme<b>${towers}</b></span>${gold !== undefined ? `<span>Gold<b>${Math.round(gold).toLocaleString('de-DE')}</b></span>` : ''}</div>`;
      r.innerHTML += `
        ${rew}
        ${meta ? `<div class="metares">
          ${meta.rank ? `<div class="rk ${meta.rank.promo ? 'up' : meta.rank.demo ? 'down' : ''}"><b>${meta.rank.delta > 0 ? '+' : ''}${meta.rank.delta} LP</b> ${meta.rank.text}</div>` : ''}
          <div class="ms"><b>Meisterschaft ${meta.name}</b> +${meta.mastery.pts}${meta.mastery.after > meta.mastery.before ? ` · <em>Stufe ${meta.mastery.after}!</em>` : ''}
            <div class="qbar"><i style="width:${meta.mp.frac * 100}%"></i><span>Stufe ${meta.mp.level}${meta.mp.level < 7 ? ` · noch ${meta.mp.need}` : ' (max.)'}</span></div></div>
          ${[...meta.mastery.rewards, ...meta.quests.map((q) => `Aufgabe erledigt: ${q.text} (+${q.reward} 💎)`)].map((t) => `<div class="qd">✓ ${t}</div>`).join('')}
          ${(meta.ach || []).map((a) => `<div class="qd ach">🏅 Erfolg: ${a.icon} <b>${a.name}</b> (+${a.reward} 💎)</div>`).join('')}
        </div>` : ''}
        <div class="row2"><button class="wide" id="res-menu">🏠 Hauptmenü</button><button class="wide primary" id="res-again">Nochmal</button></div>`;
      r.hidden = false;
      $('#res-menu', r).addEventListener('click', () => { r.hidden = true; handlers.menu?.(); });
      $('#res-again', r).addEventListener('click', () => { r.hidden = true; handlers.again?.(); });
    },
    hideResult() { $('#result', root).hidden = true; },

    evolveBanner(e) {
      const b = $('#banner', root);
      b.hidden = false;
      const from = e.def.stages[e.stage - 1], to = e.def.stages[e.stage];
      b.innerHTML = `<img src="${to.img}" alt=""><small>Level ${e.level} · Entwicklung ${e.stage}</small>${from.label} entwickelt sich zu ${to.label}!<small>stärker · größer · neue Form</small>`;
      b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
      const fl = $('#flash', root);
      fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
      clearTimeout(b._t); b._t = setTimeout(() => { b.hidden = true; }, 3200);
    },
  };

  // Einstellungen
  $('#btn-settings', root).addEventListener('click', () => { $('#settings', root).hidden = false; handlers.pause?.(true); });
  $('#btn-full', root).addEventListener('click', () => toggleFullscreen());
  const markSound = () => $('#seg-sound', root).querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.s === soundLevel()));
  $('#seg-sound', root).querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { setSoundLevel(+b.dataset.s); markSound(); }));
  markSound();
  const markMusic = () => $('#seg-music', root).querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.m === musicLevel()));
  $('#seg-music', root).querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { setMusicLevel(+b.dataset.m); markMusic(); }));
  markMusic();
  $('#btn-close', root).addEventListener('click', () => { $('#settings', root).hidden = true; handlers.pause?.(false); });
  root.querySelectorAll('#seg-quality button').forEach((b) => b.addEventListener('click', () => handlers.quality?.(b.dataset.q)));
  root.querySelectorAll('#seg-bodies button').forEach((b) => b.addEventListener('click', () => handlers.bodies?.(b.dataset.b)));
  root.querySelectorAll('#seg-diff button').forEach((b) => b.addEventListener('click', () => handlers.difficulty?.(+b.dataset.d)));
  root.querySelectorAll('#seg-fps button').forEach((b) => b.addEventListener('click', () => handlers.fps?.(b.dataset.f === '1')));
  root.querySelectorAll('#seg-cap button').forEach((b) => b.addEventListener('click', () => handlers.fpscap?.(+b.dataset.c)));
  $('#btn-level', root).addEventListener('click', () => handlers.levelUp?.());
  $('#btn-restart', root).addEventListener('click', () => handlers.restart?.());
  $('#btn-pick', root).addEventListener('click', () => { $('#settings', root).hidden = true; handlers.pick?.(); });
  $('#btn-book', root).addEventListener('click', () => { $('#settings', root).hidden = true; handlers.book?.(); });
  $('#btn-menu', root).addEventListener('click', () => { $('#settings', root).hidden = true; handlers.menu?.(); });
  $('#btn-recall', root).addEventListener('click', () => handlers.recall?.());
  $('#howto', root).addEventListener('click', () => { $('#howto', root).hidden = true; });

  return hud;
}
