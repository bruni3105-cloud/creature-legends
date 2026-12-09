// Startpunkt von Creature Legends (Prototyp).
// Ablauf: Babylon.js laden → 3D-Welt bauen → Spiel starten → Spiellogik (30× pro Sekunde) + Grafik (so oft wie möglich).
import { loadBabylon } from './core/babylon-loader.js';
import { preloadTrees } from './render/model-trees.js';
import { createEngine, applyQuality, defaultQuality, isTouchDevice, QUALITY } from './core/engine.js';
import { CONFIG, ARENA, setMap } from './data/config.js';
import { DEFAULT_PLAYER, DEFAULT_ENEMY } from './data/creatures.js';
import { createState, spawnEntity } from './game/state.js';
import { step } from './game/sim.js';
import { createAI, updateAI, updateLaneAI } from './game/ai.js';
import { setupRift, teamKills } from './game/rift.js';
import { updateRiftAI } from './game/rift-ai.js';
import { setupRoyale } from './game/royale.js';
import { updateRoyaleAI } from './game/royale-ai.js';
import { Cmd } from './game/commands.js';
import { setupLane, towersLeft } from './game/lane.js';
import { sendCommand } from './game/commands.js';
import { resolveAim } from './game/abilities.js';
import { levelUp } from './game/progression.js';
import { createArena } from './render/arena.js';
import { smoothBodiesOn, preloadUnitBodies, setSmoothBodies, figureMode, setFigureMode } from './render/bodies.js';
import { createClassicArena } from './render/arena-classic.js';
import { createAtmosphere } from './render/atmosphere.js';
import { createEffects } from './render/effects.js';
import { CANVASES, releaseCanvases } from './render/paint.js';
import { createCamera } from './render/camera.js';
import { createWorldView } from './render/world-view.js';
import { createHud } from './ui/hud.js';
import { createTouchControls } from './ui/touch-controls.js';
import { createPcControls } from './ui/pc-controls.js';
import { createSelect } from './ui/select.js';
import { createBook } from './ui/book.js';
import { createMenu, MODES } from './ui/menu.js';
import { createLabScreen } from './ui/lab.js';
import { createShopUi } from './ui/shop-ui.js';
import { matchReward, finishMatch, save, nextUnlock, priceOf, adoptSave } from './data/progress.js';
import { initCloud } from './data/cloud.js';
import { initOnline } from './data/online.js';
import { finishMeta, rankedAI, rankResult, checkSeason, refreshQuests, equippedVariant, masteryProgress } from './data/meta.js';
import { ITEMS } from './data/items.js';
import { createTutorial } from './ui/tutorial.js';
import { CREATURES } from './data/creatures.js';
import { unlockAudio, onGameEvents, play as playSound, audioStats, soundLevel, audioState } from './audio/sfx.js';
import { setMusic, setIntensity, musicLevel } from './audio/music.js';
import { setupTraining, trainingTick, createTrainingUi } from './ui/training.js';
import { crumb, status as trailStatus, takeLastTrail, currentTrail } from './core/trail.js';
import { CLASSIC_MAPS, MAPS } from './data/maps.js';

const lastTrail = takeLastTrail(); // Spur der letzten Sitzung (nach einem Absturz anzeigen)
crumb('Spiel startet');

window.__moduleOk = true;
const bootMsg = document.getElementById('boot-msg');

try {
  await loadBabylon((m) => { bootMsg.textContent = m; });
} catch (err) {
  bootMsg.innerHTML = `❌ <b>Die 3D-Engine konnte nicht geladen werden.</b><br>${err.message}<br><br>Bitte mach einen Screenshot und schick ihn mir.`;
  throw err;
}
bootMsg.textContent = 'Baue die Arena …';

const BJ = window.BABYLON;
// Schutz: eine fehlende Farbe (undefined) ließ das Spiel mit „e.substring“ abstürzen → weiß nehmen und im Protokoll merken
for (const C of [BJ.Color3, BJ.Color4]) {
  const orig = C.FromHexString;
  let told = 0;
  C.FromHexString = function (hex) {
    if (typeof hex !== 'string' || hex[0] !== '#') {
      if (told++ < 3) crumb('Farbe fehlt: ' + String(hex) + ' ' + ((new Error().stack || '').split('\n')[2] || '').trim().slice(-90));
      hex = '#ffffff';
    }
    return orig.call(C, hex);
  };
}
const canvas = document.getElementById('render');
const engine = createEngine(canvas);
const scene = new BJ.Scene(engine);
scene.skipPointerMovePicking = true;   // spart Rechenzeit: nur picken, wenn wir es selbst wollen
scene.autoClearDepthAndStencil = true;

// Fehler sichtbar machen (für Screenshots) und für den nächsten Start merken
function reportError(err) {
  const msg = (err && (err.message || err.reason?.message || err.reason)) || String(err);
  const where = (err && err.stack ? String(err.stack).split('\n').find((l) => /\.js/.test(l)) || '' : '').replace(/^.*\/(js\/[^?)]*).*$/, '$1');
  try { localStorage.setItem('cl-lasterror', JSON.stringify({ t: Date.now(), msg, where })); } catch (e) { /* egal */ }
  if (Date.now() - (reportError.last || 0) < 8000) return; // nicht im Sekundentakt melden
  reportError.last = Date.now();
  notify(`⚠️ Fehler: ${msg}${where ? ' (' + where + ')' : ''} – bitte Screenshot schicken`);
}
window.addEventListener('error', (e) => reportError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => reportError(e.reason));

// Kurze Hinweise oben im Bild (z. B. wenn ein Grafik-Effekt auf dem Gerät nicht geht)
function notify(msg) {
  const d = document.createElement('div');
  d.textContent = msg;
  d.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:50;background:rgba(10,16,30,.85);color:#cfe8ff;padding:8px 14px;border-radius:10px;font:13px system-ui,sans-serif;pointer-events:none;max-width:80vw;text-align:center';
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 6000);
}

const effects = createEffects(scene);
let arena;
// Alles merken, was beim Bauen einer Karte neu entsteht – damit wir sie beim Kartenwechsel wieder abbauen können
const SCENE_LISTS = ['meshes', 'transformNodes', 'materials', 'textures', 'lights', 'particleSystems'];
function buildArena() {
  const before = SCENE_LISTS.map((k) => new Set(scene[k]));
  const cv0 = CANVASES.length;
  let a;
  const tb = performance.now();
  crumb(`Karte ${ARENA.id} wird gebaut`);
  try {
    a = createArena(scene, engine, effects, notify);
  } catch (err) {
    // Sicherheitsnetz: Falls die neue Arena auf einem Gerät nicht startet, die alte nehmen
    console.error('Neue Arena fehlgeschlagen:', err);
    SCENE_LISTS.forEach((k, i) => scene[k].filter((o) => !before[i].has(o)).forEach((o) => { try { o.dispose(); } catch (e) { /* egal */ } }));
    if (ARENA.shape !== 'circle') setMap('arena');
    a = createClassicArena(scene, engine, effects);
    setTimeout(() => notify('Alte Arena aktiv – Fehler: ' + err.message), 500);
  }
  const owned = SCENE_LISTS.map((k, i) => scene[k].filter((o) => !before[i].has(o)));
  const ownedCanvases = CANVASES.splice(cv0); // Leinwände dieser Karte
  a.mapId = ARENA.id;
  crumb(`Karte ${ARENA.id} fertig (${Math.round(performance.now() - tb)} ms, ${scene.meshes.length} Teile, ${scene.textures.length} Bilder)`);
  a.disposeAll = () => {
    a.setGlow?.(false);
    a.stopTorches?.();
    // Erst Lichter (nimmt die Schatten mit), dann Partikel, Meshes, Materialien, Texturen
    for (const i of [4, 5, 0, 1, 2, 3]) for (const o of owned[i]) { try { o.dispose(); } catch (e) { /* schon weg */ } }
    // Leinwand-Speicher freigeben (wichtig fürs iPhone) – erst etwas später, wenn sicher nichts mehr darauf zugreift
    setTimeout(() => releaseCanvases(ownedCanvases), 4000);
  };
  return a;
}
// Beim Start gleich die zuletzt gespielte Karte bauen (meist Klassisch) – spart beim Match-Start
// das Abbauen und Neubauen einer ganzen Karte (das braucht auf dem iPhone kurz doppelt so viel Grafik-Speicher)
try { const lm = localStorage.getItem('cl-map') || 'rift'; if (lm !== ARENA.id) setMap(lm); } catch (e) { /* egal */ }
await Promise.all([preloadTrees(ARENA), preloadUnitBodies()]); // Baum-Modelle der Karte und glatte Türme/Minions vorher laden (max. 4–5 s)
arena = buildArena();
const camera = createCamera(scene, canvas);
let atmo = null;
try { atmo = createAtmosphere(scene, camera.cam, engine, effects, notify); atmo.setTheme?.(ARENA.theme); } catch (err) { console.error('Farbstimmung fehlgeschlagen:', err); }
const hudRoot = document.getElementById('hud');
const hud = createHud(hudRoot);

// ---------- Spiel ----------
let state, me, foe, ai, ais = [], worldView, difficulty = 0.6;
let shop = null; // Shop-Fenster (wird weiter unten erstellt)
let trainingUi = null; // Training-Leiste (oben)
const DT = 1 / CONFIG.tickRate;
let acc = 0;
let pendingEvents = [];
let fpsSamples = [], fpsUi = 0, autoChecked = false, runTime = 0;


let pick = { me: DEFAULT_PLAYER, foe: DEFAULT_ENEMY, lane: 'mid' };
let gameMode = 'arena';
let trainLevel = 1; // Training: gewähltes Level (1 / 4 / 9 / 15)
let stats = { kills: 0, deaths: 0 }, resultShown = false, matchDone = false;
// 08.12.: Hinweis, wenn man im Gebüsch steht (Gegner draußen sehen einen dann nicht)
let brushTag = null, brushOn = false;
function showBrushTag(on) {
  if (on === brushOn) return; brushOn = on;
  if (!brushTag) {
    brushTag = document.createElement('div'); brushTag.id = 'brush-tag'; brushTag.textContent = '🌿 Im Gebüsch – Gegner draußen sehen dich nicht';
    document.getElementById('hud').appendChild(brushTag);
  }
  brushTag.classList.toggle('on', on);
}
window.__cl = { get state() { return state; }, get me() { return me; } }; // nur zum Testen (Simulation am PC)
function newGame() {
  state = createState();
  const ranked = !!(MODES[gameMode]?.ranked && ARENA.rift);
  if (ARENA.royale) {
    // Battle Royale: alle Kreaturen zufällig, Teams rund um die Insel, kein Wiederbeleben
    const r = setupRoyale(state, pick, difficulty, createAI);
    me = r.me; ais = r.ais; ai = null;
    foe = r.all.find((e) => e.team !== me.team);
  } else if (ARENA.rift) {
    // Klassisch: du + KI-Mitspieler gegen KI-Gegner. Rangliste: KI-Stärke kommt aus deiner Liga
    const rk = ranked ? rankedAI() : null;
    const tut = !!MODES[gameMode]?.tutorial;
    const r = setupRift(state, pick, rk ? rk.difficulty : tut ? 0.25 : difficulty);
    if (tut) state.tutorial = true;
    me = r.me; foe = r.foe; ais = r.ais; ai = ais.find((a) => a.id === foe.id);
    if (rk) { state.ranked = true; for (const e of state.entities) if (e.kind === 'creature' && e.team === 'red') e.bonusMul = 1 + rk.bonus; }
  } else if (MODES[gameMode]?.training) {
    // Training: du gegen drei Übungspuppen (wählbare Kreatur), Level frei wählbar
    const r = setupTraining(state, pick, trainLevel);
    me = r.me; foe = r.foe; ai = null; ais = [];
  } else {
    if (ARENA.lane) setupLane(state);
    me = spawnEntity(state, pick.me, 'blue', 'player');
    foe = spawnEntity(state, pick.foe, 'red', 'ai');
    ai = createAI(foe.id, difficulty);
    ais = [ai];
  }
  me.variant = equippedVariant(me.creatureId); // Farbvariante aus dem Kristall-Shop
  // 5 gegen 5: viel mehr los → weniger Partikel (spart Speicher und Rechenzeit auf dem Handy)
  try { effects.particleScale = QUALITY[quality].particles * (state.teamSize === 5 || state.royale ? 0.65 : 1); } catch (e) { /* beim allerersten Start ist die Grafikstufe noch nicht gesetzt */ }
  stats = { kills: 0, deaths: 0, bigItems: 0, bossA: 0, chests: 0, minis: 0 };
  resultShown = false;
}
newGame();

const send = (cmd) => sendCommand(state, cmd);
worldView = createWorldView({ scene, engine, arena, effects, camera, hud, playerId: me.id });
camera.snap(me);

const touch = createTouchControls({ root: hudRoot, send, getMe: () => me, worldView });
touch.label(me);
const pc = createPcControls({ canvas, scene, ground: () => arena.ground, send, getMe: () => me, effects, getState: () => state });
touch.setPC(!isTouchDevice());

// ---------- Qualität ----------
let quality = defaultQuality();
// Absturz-Schutz: Ist das Spiel beim letzten Mal abgestürzt (iPhone hat den Speicher weggenommen),
// eine Grafikstufe niedriger starten. In den Einstellungen kann man sie wieder hochstellen.
let crashedBefore = false;
try {
  const alive = +localStorage.getItem('cl-alive') || 0;
  const last = JSON.parse(localStorage.getItem('cl-lasterror') || 'null');
  crashedBefore = alive > 0 || !!(last && /WebGL/.test(last.msg || ''));
  if (crashedBefore && quality !== 'low') quality = quality === 'high' ? 'mid' : 'low';
} catch (e) { /* egal */ }
const beat = () => { try { localStorage.setItem('cl-alive', String(Date.now())); } catch (e) { /* egal */ } };
beat(); setInterval(beat, 3000);
const bye = () => { try { localStorage.setItem('cl-alive', '0'); } catch (e) { /* egal */ } };
// Grafik-Speicher sofort freigeben (beim Schließen/Neuladen) – sonst hängt er beim nächsten Öffnen noch im iPhone fest
function freeGpu() {
  try { engine.stopRenderLoop(); } catch (e) { /* egal */ }
  try { engine.dispose(); } catch (e) { /* egal */ }
  try { const gl = canvas.getContext('webgl2') || canvas.getContext('webgl'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) { /* egal */ }
}
window.addEventListener('pagehide', (ev) => { bye(); if (!ev.persisted) freeGpu(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) bye(); else beat(); });
let showFps = false;
const PHONE = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let fpsCap = (() => { try { const v = +localStorage.getItem('cl-fpscap'); return v === 30 || v === 60 ? v : PHONE ? 30 : 60; } catch (e) { return PHONE ? 30 : 60; } })();
const world = { arena, effects, atmo };
applyQuality(engine, world, quality);
hud.setQuality(quality);
hud.setDifficulty(difficulty);
hud.setFpsToggle(showFps);
arena.startTorches();

// ---------- Einstellungen ----------
let paused = true; // bis „Los geht's“ gedrückt wird
let firstStart = true;
// Karte wechseln (Arena ↔ Lane): alte Karte abbauen, neue bauen
// Ablauf: alte Karte abbauen → Grafik-Speicher kurz frei werden lassen → neue Karte bauen → weiter (done)
let buildingMap = false;
function switchMap(id, done) {
  try { localStorage.setItem('cl-map', id); } catch (e) { /* egal */ }
  if (arena.mapId === id) { done(); return; }
  buildingMap = true;
  const ov = document.createElement('div');
  ov.textContent = 'Karte wird geladen …';
  ov.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:#0b1220;color:#cfe8ff;font:600 16px system-ui,sans-serif';
  document.body.appendChild(ov);
  crumb(`Kartenwechsel ${arena.mapId} → ${id}`);
  try { arena.disposeAll(); } catch (e) { console.error(e); }
  try { engine.wipeCaches(true); } catch (e) { /* egal */ }
  const treesP = preloadTrees(MAPS[id] || { theme: 'forest' });
  setTimeout(() => treesP.then(() => {
    try {
      setMap(id);
      arena = buildArena();
      world.arena = arena;
      worldView.setArena(arena);
      applyQuality(engine, world, quality);
      arena.startTorches();
      atmo?.setTheme?.(ARENA.theme);
    } catch (err) { reportError(err); }
    buildingMap = false;
    ov.remove();
    done();
  }), 150);
}
let matchClock = 0, matchFrames = 0;
// Zuschauen nach dem Tod (Wunsch 23.11.): wischen verschiebt die Kamera, Minikarte antippen springt dorthin
{
  const drag = new Map();
  const canLook = () => { try { return !!(me?.dead && (state?.rift || state?.royale) && !menu.open); } catch (e) { return false; } };
  addEventListener('pointerdown', (ev) => { if (canLook()) drag.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); });
  addEventListener('pointermove', (ev) => {
    const d = drag.get(ev.pointerId); if (!d) return;
    if (!canLook()) { drag.clear(); return; }
    camera.pan(ev.clientX - d.x, ev.clientY - d.y, Math.max(ARENA.hx, ARENA.hz));
    d.x = ev.clientX; d.y = ev.clientY;
  });
  const up = (ev) => drag.delete(ev.pointerId);
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  hud.onMinimapTap = (p) => { if (canLook()) camera.lookAt(p, Math.max(ARENA.hx, ARENA.hz)); };
}
function restart() {
  matchDone = false;
  matchClock = 0; matchFrames = 0;
  if (!MODES[gameMode]?.training) trainLevel = 1;
  hud.hideResult();
  shop?.close();
  newGame();
  worldView.reset(me.id);
  touch.label(me);
  camera.snap(me);
  touch.reset();
  pendingEvents = [];
  acc = 0;
  trainingUi?.bind(state, trainLevel);
}
let bookFromSettings = false;
const book = createBook(hudRoot, {
  onClose() {
    if (bookFromSettings) { bookFromSettings = false; document.getElementById('settings').hidden = false; }
    if (bookFromMenu) { bookFromMenu = false; menu.show(); }
  },
});
let bookFromMenu = false;
const select = createSelect(hudRoot, {
  onBook() { book.open(select.pick.me); },
  onBack() { menu.show(); },
  onStart(p) {
    pick = p;
    // Klassisch/Rangliste: Karte aus der Auswahl (oder Zufall)
    let mapId = MODES[gameMode].map || gameMode;
    if (MODES[gameMode].royale && p.brMap === 'island_big') mapId = 'island_big'; // Battle Royale: große Insel gewählt
    if (MODES[gameMode].lanes && !MODES[gameMode].random && !MODES[gameMode].tutorial && p.map) {
      mapId = p.map === 'random' ? CLASSIC_MAPS[Math.floor(Math.random() * CLASSIC_MAPS.length)].id : p.map;
      if (p.map === 'random') notify(`🎲 Karte: ${CLASSIC_MAPS.find((m) => m.id === mapId).name}`);
    }
    switchMap(mapId, () => {
      restart();
      paused = false;
      crumb(`Match startet: ${MODES[gameMode]?.name || gameMode} ${state.teamSize ? state.teamSize + 'v' + state.teamSize : ''} (${QUALITY[quality].label}, Ton ${soundLevel()} ${audioState()}, Musik ${musicLevel()})`);
      // 09.12.: Steuerungs-Hinweis nur in den ersten Matches (und kürzer); später über 🎮 im Menü
      if (firstStart && (save.matches || 0) < 3) hud.showHowto(4000);
      firstStart = false;
    });
  },
});
pick = select.pick;
restart();
const seasonMsg = checkSeason(); // neue Saison (Monat)? → Belohnung für die beste Liga
refreshQuests();
let settingsFromMenu = false;
const lab = createLabScreen(hudRoot, { onClose() { menu.show(); } });
const menu = createMenu(hudRoot, {
  onMode(m) {
    gameMode = m;
    if (MODES[m].tutorial) { startTutorial(); return; }
    tutorial.stop();
    if (MODES[m].royale) try { localStorage.setItem('cl-br-seen', '1'); } catch (e) { /* egal */ }
    select.open(MODES[m].name, { lanes: !!MODES[m].lanes, ranked: !!MODES[m].ranked, training: !!MODES[m].training, random: !!MODES[m].random, royale: !!MODES[m].royale });
  },
  onBook() { bookFromMenu = true; book.open(select.pick.me); },
  onSettings() { settingsFromMenu = true; document.getElementById('settings').hidden = false; },
  onHowto() { hud.showHowto(); },
  onLab() { lab.open(); },
});
// Online-Speicherstand laden (der weiter fortgeschrittene Stand gewinnt) und danach jede Änderung mitsichern
initCloud(() => save, (o) => { const ok = adoptSave(o); if (ok) crumb('Spielstand online geladen'); return ok; }, () => { try { if (menu.open) menu.refresh(); } catch (e) { /* egal */ } });
initOnline(() => save, (o) => { const ok = adoptSave(o); if (ok) crumb('Spielstand aus dem Online-Konto geladen'); return ok; }, () => { try { if (menu.open) menu.refresh(); } catch (e) { /* egal */ } });
// Ranglisten-Match vorzeitig verlassen = Niederlage (wie in LoL), sonst könnte man jede Niederlage abbrechen
function leaveRanked() {
  if (state?.ranked && !matchDone && state.time > 30 && !state.over) {
    matchDone = true;
    const r = rankResult(false);
    hud.banner(`Rangliste verlassen: ${r.text} (−${-r.delta} LP)`, 'bad');
  }
}
// Tutorial: sofort los mit einer Start-Kreatur auf Mid (3 gegen 3, leichte KI)
const tutorial = createTutorial(hudRoot, { onDone: (n) => hud.banner(`Tutorial geschafft: +${n} 💎`, 'good') });
function startTutorial() {
  pick = { me: save.unlocked.includes(1) ? 1 : save.unlocked[0], foe: 94, lane: 'mid', size: 3 };
  switchMap('rift', () => {
    restart();
    paused = false;
    crumb('Tutorial startet');
    tutorial.start(state, me);
  });
}
function toMenu() { tutorial.stop(); leaveRanked(); paused = true; settingsFromMenu = false; hud.hideResult(); document.getElementById('settings').hidden = true; menu.show(); }
hud.on('menu', toMenu);
hud.on('again', () => { if (MODES[gameMode]?.tutorial) { startTutorial(); return; } restart(); paused = false; });
hud.on('pick', () => { leaveRanked(); paused = true; select.open(MODES[gameMode].name, { lanes: !!MODES[gameMode].lanes, ranked: !!MODES[gameMode].ranked, random: !!MODES[gameMode].random, royale: !!MODES[gameMode].royale }); });
hud.on('book', () => { paused = true; bookFromSettings = true; book.open(me.creatureId); });
hud.on('pause', (p) => {
  // Einstellungen aus dem Hauptmenü geöffnet → beim Schließen zurück ins Menü statt ins Spiel
  if (!p && settingsFromMenu) { settingsFromMenu = false; menu.show(); return; }
  paused = p;
});
hud.setBodies(figureMode());
hud.on('bodies', (v) => {
  setFigureMode(v); hud.setBodies(v);
  worldView.creatures.forEach((cv) => { if (cv.constructor?.name === 'CreatureView' && cv.model && cv.stage >= 0) cv.build(cv.stage); }); // sofort umbauen
});
hud.on('quality', (q) => { quality = q; applyQuality(engine, world, q); hud.setQuality(q); autoChecked = true; });
hud.on('difficulty', (d) => { difficulty = d; if (!state.ranked) for (const a of ais) a.difficulty = d; hud.setDifficulty(d); if (state.ranked) hud.banner('In der Rangliste bestimmt deine Liga die KI-Stärke', 'info'); });
hud.on('recall', () => { if (!paused && me && !me.dead && !state.royale) send(Cmd.recall(me.id)); });
hud.on('fps', (on) => { showFps = on; hud.setFpsToggle(on); });
hud.setFpsCap?.(fpsCap);
hud.on('fpscap', (v) => { fpsCap = v; hud.setFpsCap(v); fpsSamples = []; try { localStorage.setItem('cl-fpscap', String(v)); } catch (e) { /* egal */ } });
hud.on('levelUp', () => { if (state.ranked) { hud.banner('In der Rangliste nicht erlaubt', 'bad'); return; } if (me.level < CONFIG.maxLevel) { levelUp(state, me); me.xp = 0; } });
hud.on('restart', () => { leaveRanked(); restart(); if (state.tutorial && tutorial.active) tutorial.start(state, me); });
// Shop: Kaufbefehle laufen wie alle Eingaben über die Spiellogik (das Spiel läuft weiter, wie in LoL)
trainingUi = createTrainingUi(hudRoot, {
  onLevel(l) { trainLevel = l; restart(); },
  onReset() { restart(); },
  onSwitch() { paused = true; select.open(MODES.training.name, { training: true }); },
});
trainingUi.bind(state, trainLevel);
shop = createShopUi(hudRoot, {
  onBuy(id) { send(Cmd.buy(me.id, id)); },
  onSell(slot) { send(Cmd.sell(me.id, slot)); },
});
window.addEventListener('keydown', (ev) => { if ((ev.key === 'b' || ev.key === 'B') && state.lane && !paused) (shop.isOpen ? shop.close() : shop.open()); });

// ---------- Spielschleife ----------
let labeledStage = -1;

let lastFrameT = 0;
function frame() {
  if (buildingMap) return; // Karte wird gerade getauscht
  // Akku-Modus (Standard am Handy, Wunsch 23.11. „Handy wird heiß“): nur 30 Bilder pro Sekunde zeichnen
  const now = performance.now();
  if (fpsCap === 30 && !menu.open && now - lastFrameT < 1000 / 30 - 4) return;
  const dt = Math.min(lastFrameT ? (now - lastFrameT) / 1000 : engine.getDeltaTime() / 1000, 0.1);
  lastFrameT = now;
  if (!paused) matchClock += dt;
  if (!paused) {
    acc += dt;
    runTime += dt;
    while (acc >= DT) {
      if (state.royale) for (const a of ais) updateRoyaleAI(state, a, DT);
      else if (state.rift) for (const a of ais) updateRiftAI(state, a, DT);
      else if (state.lane) updateLaneAI(state, ai, DT); else if (ai) updateAI(state, ai, DT);
      if (state.training) trainingTick(state, me, state.events);
      step(state, DT);
      for (const ev of state.events) {
        if (ev.type === 'chest' && ev.id === me.id) stats.chests++;
        if (ev.type === 'miniBoss' && ev.team && ev.team === me.team) stats.minis++;
        if (ev.type === 'death' && (state.rift || state.royale ? ev.by === me.id && ev.kind === 'creature' : ev.id === foe.id)) stats.kills++;
        if (ev.type === 'death' && ev.id === me.id) stats.deaths++;
        if (ev.type === 'buy' && ev.id === me.id && ITEMS[ev.item]?.tier === 2) stats.bigItems++;
        if (ev.type === 'bossSlain' && ev.which === 'A' && ev.team === me.team) stats.bossA++;
      }
      tutorial.onEvents(state, state.events);
      pendingEvents.push(...state.events);
      state.events.length = 0;
      acc -= DT;
    }
  }
  const alpha = paused ? 1 : acc / DT;
  try { onGameEvents(state, pendingEvents, me, camera.cam.target); } catch (err) { console.error(err); } // Töne
  // Musik: Menü-Stück im Hauptmenü, Match-Stück im Spiel (spannender, wenn Gegner nah sind), Stille auf dem Ergebnis-Bildschirm
  // 19.11. abends: Menü-Musik im Hauptmenü, im Match ein sehr ruhiges Klavierstück, Ergebnis-Bildschirm still
  const song = menu.open ? 'menu' : resultShown ? null : 'match';
  if (song !== frame.song) { frame.song = song; crumb(`Musik: ${song || 'aus'}`); }
  setMusic(song);
  if (!menu.open && me && !me.dead) {
    const near = state.entities.filter((o) => o.kind === 'creature' && !o.dead && o.team !== me.team && Math.hypot(o.x - me.x, o.z - me.z) < 14).length;
    setIntensity(near ? 0.45 + 0.25 * near : me.hp / me.maxHp < 0.35 ? 0.4 : 0.1);
  }
  worldView.update(state, pendingEvents, alpha, dt);
  arena.setActiveBrush?.(me.dead ? -1 : me.brush);
  showBrushTag(!me.dead && me.brush >= 0 && !paused);
  arena.update(dt);
  atmo?.setStorm?.(!!state?.storm?.on); // Kristallwüste: Sandsturm
  atmo?.setRain?.(!!state?.monsoon?.on); // Dschungeltempel: Monsun
  atmo?.setEmber?.(!!state?.lavaRain?.on); // Glutkrater: Lava-Regen
  atmo?.update(dt, camera.cam.target);
  pendingEvents = [];
  if (me.stage !== labeledStage) { labeledStage = me.stage; touch.label(me); } // neue Attacken-Namen nach der Entwicklung
  touch.update(dt, me, (e, ab, dir) => resolveAim(state, e, ab, dir));
  hud.update(state, me, foe);
  shop?.update(state, me);
  trainingUi?.update(state);
  if (!paused) tutorial.update(state, me);
  if (state.over && !resultShown) {
    resultShown = true;
    const win = state.over.winner === 'blue';
    setTimeout(() => {
      paused = true;
      if (state.royale) { // Battle Royale: Kristalle nach Platzierung
        const place = state.over.place || state.royale.teams.length, n = state.royale.teams.length;
        const parts = [['Teilnahme', 15], place === 1 ? ['Sieg', 40] : place <= Math.ceil(n / 3) ? ['Top ' + Math.ceil(n / 3), 20] : place <= Math.ceil(n / 2) ? ['Obere Hälfte', 10] : null,
          stats.kills ? ['Siege', Math.min(20, stats.kills * 4)] : null, stats.chests ? ['Truhen', Math.min(8, stats.chests)] : null].filter(Boolean);
        const reward = { parts, total: parts.reduce((a, p) => a + p[1], 0) };
        finishMatch({ win, kills: stats.kills, reward });
        const meta = finishMeta({ win, ranked: false, rift: false, mode: 'royale', map: ARENA.id, creatureId: me.creatureId, kills: stats.kills, assists: me.assists || 0, deaths: stats.deaths, towers: 0, bossA: 0, bigItems: 0, level: me.level, royale: { place, n, size: state.royale.size, chests: stats.chests, minis: stats.minis } });
        matchDone = true;
        const nx = nextUnlock();
        hud.showResult({ win, time: state.time, kills: stats.kills, deaths: stats.deaths, assists: me.assists || 0, level: me.level, royale: { place, n, chests: stats.chests, size: state.royale.size }, reward, crystals: save.crystals, next: nx ? { name: CREATURES[nx].name, price: priceOf(nx) } : null,
          meta: { ...meta, name: CREATURES[me.creatureId].name, mp: masteryProgress(me.creatureId) } });
        return;
      }
      const towers = state.entities.filter((e) => e.kind === 'tower' && e.team === 'red' && e.dead).length;
      // Kristalle verteilen und speichern (Klassisch voll, Lane-Training halb)
      const reward = matchReward({ win, mode: state.rift ? 'rift' : 'lane', kills: stats.kills, assists: me.assists || 0, towers, ranked: !!state.ranked });
      finishMatch({ win, kills: stats.kills, reward });
      // Rangliste, Meisterschaft, Aufgaben
      const meta = finishMeta({ win, ranked: !!state.ranked, rift: !!state.rift, mode: state.ranked ? 'ranked' : gameMode, map: ARENA.id, size: state.teamSize, deaths: stats.deaths, creatureId: me.creatureId, kills: stats.kills, assists: me.assists || 0, towers, bossA: stats.bossA, bigItems: stats.bigItems, level: me.level });
      matchDone = true;
      const n = nextUnlock();
      hud.showResult({ win, time: state.time, kills: stats.kills, deaths: stats.deaths, assists: me.assists || 0, level: me.level, towers, gold: me.goldTotal, reward, crystals: save.crystals, next: n ? { name: CREATURES[n].name, price: priceOf(n) } : null,
        meta: { ...meta, name: CREATURES[me.creatureId].name, mp: masteryProgress(me.creatureId) } });
    }, 2200);
  }
  if (!menu.open) {
    scene.render(); // im Hauptmenü wird die 3D-Welt nicht gezeichnet (eigener Hintergrund, spart Akku)
    if (!paused) {
      matchFrames++;
      if (matchFrames === 1) crumb('Erstes Bild im Match gezeichnet');
      else if (matchFrames % 30 === 0) { const au = audioStats(); trailStatus('Match läuft', `${Math.round(matchClock)} s, ${scene.meshes.length} Teile, ${scene.materials.length} Mat, ${scene.textures.length} Bild, ${scene.particleSystems.length} Partikel, Ton ${au.live}/${au.nodes}`); }
    }
  }

  // FPS messen; ruckelt es deutlich, eine Stufe herunterschalten (einmalig, nach dem Aufwärmen)
  if (dt > 0) fpsSamples.push(1 / dt);
  if (fpsSamples.length > 240) fpsSamples.shift();
  fpsUi += dt;
  if (fpsUi > 0.5) {
    fpsUi = 0;
    const avg = fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;
    hud.setFps(`${Math.round(avg)} FPS · ${QUALITY[quality].label}`, showFps);
    if (!autoChecked && runTime > 8) {
      autoChecked = true;
      if (avg < (fpsCap === 30 ? 25 : 42) && quality !== 'low') {
        quality = quality === 'high' ? 'mid' : 'low';
        applyQuality(engine, world, quality);
        hud.setQuality(quality);
        hud.floatText(me, `Grafik: ${QUALITY[quality].label}`, '#cfe8ff');
      }
    }
  }
}
// Ein Fehler in einem einzelnen Bild darf nicht das ganze Spiel anhalten: melden und weiterlaufen lassen
let errShown = 0;
engine.runRenderLoop(() => {
  try { frame(); } catch (err) {
    console.error(err);
    reportError(err);
  }
});

// Das iPhone kann der Grafik bei Speichermangel den Speicher wegnehmen („WebGL-Kontext verloren“).
// Danach fehlen Boden, Bäume und Schatten. Dann die Karte und die Effekt-Bilder neu aufbauen.
let ctxLost = false;
let lostTimes = [];
// Grafik-Zurücksetzen. Passiert es im Menü (meist kurz nach dem Öffnen – dann läuft danach alles normal),
// stellt die 3D-Engine still alles wieder her: kein Fenster, keine Absenkung der Grafikstufe.
let quietLoss = false;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); ctxLost = true; lostTimes.push(Date.now());
  quietLoss = menu.open && !lostTimes.slice(0, -1).some((t) => Date.now() - t < 60000);
  crumb(quietLoss ? 'WebGL verloren (im Menü – wird still wiederhergestellt)' : 'WebGL verloren!');
  if (quietLoss) return;
  setTimeout(() => showTrail('Grafik-Speicher wurde zurückgesetzt', currentTrail()), 50);
  try { localStorage.setItem('cl-lasterror', JSON.stringify({ t: Date.now(), msg: 'Grafik-Speicher vom Gerät zurückgesetzt (WebGL)', where: '' })); } catch (er) { /* egal */ }
}, false);
engine.onContextRestoredObservable.add(() => {
  if (!ctxLost) return;
  ctxLost = false;
  crumb('WebGL zurück');
  if (quietLoss) { quietLoss = false; try { effects.repaint?.(); } catch (e) { /* egal */ } hud.invalidateMinimap?.(); return; }
  // Nicht sofort die ganze Karte neu bauen – genau das hat auf dem iPhone den zweiten Absturz ausgelöst.
  // Stattdessen: Spiel anhalten, „Neu laden“ anbieten (frischer Start mit freigeräumtem Grafik-Speicher).
  paused = true;
  try { effects.repaint?.(); } catch (e) { /* egal */ }
  hud.invalidateMinimap?.();
  showTrail('Grafik-Speicher wurde zurückgesetzt – bitte „Neu laden“ tippen', currentTrail());
});
if (crashedBefore) setTimeout(() => notify(`Das Spiel war beim letzten Mal abgestürzt – Grafik steht jetzt auf „${QUALITY[quality].label}“ (Einstellungen → Grafik).`), 4000);
// Spur anzeigen (bitte Screenshot schicken). „Neu laden“ startet das Spiel frisch, antippen sonst schließt.
function showTrail(title, lines) {
  if (!lines || !lines.length) return;
  document.getElementById('trail-box')?.remove();
  const box = document.createElement('div');
  box.id = 'trail-box';
  box.innerHTML = `<b>🔎 ${title}</b> (bitte Screenshot schicken)<br>` + lines.slice(-10).map((l) => l.replace(/[<>&]/g, '')).join('<br>') +
    '<div style="margin-top:6px;display:flex;gap:8px"><button data-a="reload" style="font:600 12px system-ui;padding:5px 10px;border-radius:8px;border:0;background:#3a7ad8;color:#fff">🔄 Neu laden</button><button data-a="close" style="font:600 12px system-ui;padding:5px 10px;border-radius:8px;border:0;background:#33405a;color:#fff">Schließen</button></div>';
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:70;max-width:72vw;background:rgba(10,16,30,.94);color:#cfe8ff;padding:8px 10px;border-radius:10px;font:11px/1.35 ui-monospace,Menlo,monospace;border:1px solid #3a5a8a';
  box.addEventListener('click', (ev) => {
    const a = ev.target.dataset?.a;
    if (a === 'reload') { try { localStorage.setItem('cl-alive', '0'); } catch (e) { /* egal */ } freeGpu(); setTimeout(() => location.reload(), 400); }
    else if (a === 'close') box.remove();
  });
  document.body.appendChild(box);
}
// Nach einem Absturz: die letzten Schritte der vorigen Sitzung zeigen
if (crashedBefore && lastTrail && lastTrail.length > 2) showTrail('Letzte Schritte vor dem Absturz', lastTrail);
// Fehler aus der letzten Sitzung einmal anzeigen (z. B. nach einem Absturz)
try {
  const last = JSON.parse(localStorage.getItem('cl-lasterror') || 'null');
  if (last && Date.now() - last.t < 6 * 3600 * 1000) setTimeout(() => notify(`Letzter Fehler (${new Date(last.t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}): ${last.msg}${last.where ? ' (' + last.where + ')' : ''}`), 1500);
  localStorage.removeItem('cl-lasterror');
} catch (e) { /* egal */ }

// Ton: startet beim ersten Tippen (Vorgabe des Browsers); leiser Klick bei allen Knöpfen
unlockAudio();
document.addEventListener('click', (ev) => { if (ev.target.closest?.('button')) playSound('click', { vol: 0.6 }); }, true);

const onResize = () => { engine.resize(); camera.fit(); };
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 300));
document.addEventListener('visibilitychange', () => { if (document.hidden) { touch.reset(); } fpsSamples = []; });
document.addEventListener('gesturestart', (e) => e.preventDefault());

document.getElementById('boot').classList.add('hidden');
