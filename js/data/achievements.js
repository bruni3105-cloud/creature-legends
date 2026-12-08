// Erfolge (23.11.2026, Fahrplan Phase 6): bleibende Ziele über alle Matches hinweg, jedes mit Kristall-Belohnung.
// Fortschritt wird am Ende jedes Matches eingetragen; fertige Erfolge zahlen sofort aus (wie Aufgaben).
// Manche Erfolge lesen den Spielstand direkt (Kreaturen, Meisterschaft, Liga) und zählen auch rückwirkend.
import { save, persist } from './progress.js';
import { CREATURES, KADER_IDS } from './creatures.js';
import { masteryLevel } from './meta.js';

const ELEMENTS10 = ['F', 'W', 'P', 'L', 'G', 'S', 'E', 'D', 'I', 'K'];
const ROLES5 = ['T', 'S', 'A', 'K', 'U'];
const CLASSIC_MAPS = ['rift', 'volcano', 'temple', 'archipel', 'fjord', 'desert'];

// Zähler im Spielstand (save.ach.s). Mengen (Elemente, Karten …) als Listen.
const S = () => save.ach.s;
const n = (k) => S()[k] || 0;
const setLen = (k) => (S()[k] || []).length;
const masteryOf = (id) => masteryLevel(id);

// Kategorien in der Reihenfolge der Anzeige
export const ACH_CATS = [
  { id: 'start', name: 'Erste Schritte', icon: '🌱' },
  { id: 'fight', name: 'Kämpfer', icon: '⚔️' },
  { id: 'classic', name: 'Klassisch', icon: '🌿' },
  { id: 'royale', name: 'Battle Royale', icon: '🌀' },
  { id: 'more', name: 'Weitere Modi', icon: '🎯' },
  { id: 'collect', name: 'Sammler', icon: '📖' },
];

// id, Kategorie, Symbol, Name, Text, Ziel, Belohnung, Fortschritt (Zahl)
const A = (cat, id, icon, name, text, goal, reward, prog) => ({ cat, id, icon, name, text, goal, reward, prog });
export const ACHIEVEMENTS = [
  // Erste Schritte
  A('start', 'first_match', '🎮', 'Los geht’s', 'Spiele dein erstes Match', 1, 15, () => n('matches')),
  A('start', 'first_win', '🏆', 'Erster Sieg', 'Gewinne ein Match', 1, 25, () => n('wins')),
  A('start', 'tutorial', '🎓', 'Fleißig gelernt', 'Schließe das Tutorial ab', 1, 20, () => (save.tutorial ? 1 : 0)),
  A('start', 'evolve1', '✨', 'Verwandlung', 'Erreiche Level 4 – deine Kreatur entwickelt sich', 1, 15, () => (n('maxLevel') >= 4 ? 1 : 0)),
  A('start', 'evolve3', '🌟', 'Endform', 'Erreiche Level 15 – die letzte Entwicklung', 1, 40, () => (n('maxLevel') >= 15 ? 1 : 0)),
  A('start', 'lvl20', '💯', 'Ganz oben', 'Erreiche Level 20 in einem Match', 1, 60, () => (n('maxLevel') >= 20 ? 1 : 0)),
  // Kämpfer
  A('fight', 'kills25', '🗡️', 'Jäger', 'Besiege 25 gegnerische Kreaturen', 25, 30, () => n('kills')),
  A('fight', 'kills100', '⚔️', 'Krieger', 'Besiege 100 gegnerische Kreaturen', 100, 80, () => n('kills')),
  A('fight', 'kills500', '👹', 'Legende des Kampfes', 'Besiege 500 gegnerische Kreaturen', 500, 250, () => n('kills')),
  A('fight', 'wins10', '🥇', 'Siegertyp', 'Gewinne 10 Matches', 10, 50, () => n('wins')),
  A('fight', 'wins50', '🏅', 'Champion', 'Gewinne 50 Matches', 50, 150, () => n('wins')),
  A('fight', 'wins200', '👑', 'Unbesiegbar', 'Gewinne 200 Matches', 200, 400, () => n('wins')),
  A('fight', 'multi5', '🔥', 'Nicht zu stoppen', 'Besiege 5 Kreaturen in einem Match', 1, 40, () => (n('bestKills') >= 5 ? 1 : 0)),
  A('fight', 'multi10', '☄️', 'Wirbelsturm', 'Besiege 10 Kreaturen in einem Match', 1, 100, () => (n('bestKills') >= 10 ? 1 : 0)),
  A('fight', 'assists50', '🤝', 'Teamplayer', 'Hilf bei 50 Siegen deines Teams mit', 50, 50, () => n('assists')),
  // Klassisch
  A('classic', 'towers25', '🗼', 'Turmbrecher', 'Dein Team zerstört 25 Türme', 25, 40, () => n('towers')),
  A('classic', 'towers150', '🏚️', 'Abrissbirne', 'Dein Team zerstört 150 Türme', 150, 120, () => n('towers')),
  A('classic', 'bossA5', '🐉', 'Drachenbezwinger', 'Dein Team besiegt 5-mal Boss A', 5, 60, () => n('bossA')),
  A('classic', 'perfect', '🛡️', 'Makellos', 'Gewinne ein Klassisch-Match, ohne besiegt zu werden', 1, 60, () => n('perfect')),
  A('classic', 'items6', '🎒', 'Voll ausgerüstet', 'Kaufe 6 große Ausrüstungsteile in einem Match', 1, 40, () => (n('bestItems') >= 6 ? 1 : 0)),
  A('classic', 'big5v5', '👥', 'Großes Team', 'Gewinne ein Match 5 gegen 5', 1, 30, () => n('wins5v5')),
  A('classic', 'maps6', '🗺️', 'Weltenbummler', 'Gewinne auf allen 6 Klassisch-Karten', 6, 120, () => setLen('maps')),
  A('classic', 'gold', '🥇', 'Goldliga', 'Erreiche in der Rangliste die Liga Gold', 1, 80, () => ((save.rank.best || 0) >= 2 ? 1 : 0)),
  A('classic', 'diamond', '💎', 'Diamant', 'Erreiche in der Rangliste die Liga Diamant', 1, 200, () => ((save.rank.best || 0) >= 4 ? 1 : 0)),
  A('classic', 'legend', '👑', 'Lebende Legende', 'Erreiche in der Rangliste die Liga Legende', 1, 400, () => ((save.rank.best || 0) >= 5 ? 1 : 0)),
  // Battle Royale
  A('royale', 'br_first', '🌀', 'Ab auf die Insel', 'Spiele ein Battle Royale', 1, 15, () => n('brPlays')),
  A('royale', 'br_top3', '🥉', 'Fast ganz oben', 'Lande 10-mal unter den besten 3', 10, 80, () => n('brTop3')),
  A('royale', 'br_win', '🏝️', 'Herrscher der Insel', 'Gewinne ein Battle Royale', 1, 60, () => n('brWins')),
  A('royale', 'br_win10', '🌋', 'Inselkönig', 'Gewinne 10 Battle Royales', 10, 200, () => n('brWins')),
  A('royale', 'br_modes', '🎲', 'Allrounder', 'Gewinne Battle Royale Solo, Duo und Trio', 3, 150, () => setLen('brModes')),
  A('royale', 'br_kills5', '💀', 'Gefürchtet', 'Besiege 5 Kreaturen in einem Battle Royale', 1, 60, () => (n('brBestKills') >= 5 ? 1 : 0)),
  A('royale', 'br_boss', '👑', 'Bossjäger', 'Dein Team besiegt einen Mini-Boss', 1, 30, () => n('minis')),
  A('royale', 'br_boss10', '🐲', 'Monsterschreck', 'Dein Team besiegt 10 Mini-Bosse', 10, 100, () => n('minis')),
  A('royale', 'br_chests50', '🎁', 'Schatzsucher', 'Öffne 50 Truhen', 50, 40, () => n('chests')),
  A('royale', 'br_chests300', '💰', 'Schatzkönig', 'Öffne 300 Truhen', 300, 120, () => n('chests')),
  // Weitere Modi
  A('more', 'bridge_win', '🌉', 'Brückenwächter', 'Gewinne eine Brücken-Arena', 1, 30, () => n('bridgeWins')),
  A('more', 'bridge_win10', '🏰', 'Brückenherr', 'Gewinne 10 Brücken-Arenen', 10, 100, () => n('bridgeWins')),
  A('more', 'arena_win', '⚔️', 'Duellant', 'Gewinne ein Arena-Duell', 1, 20, () => n('arenaWins')),
  A('more', 'matches50', '📅', 'Stammgast', 'Spiele 50 Matches', 50, 80, () => n('matches')),
  A('more', 'matches250', '🗓️', 'Dauerbrenner', 'Spiele 250 Matches', 250, 250, () => n('matches')),
  // Sammler
  A('collect', 'unlock5', '🔓', 'Kleine Sammlung', 'Besitze 5 Kreaturen', 5, 30, () => save.unlocked.filter((id) => KADER_IDS.includes(id)).length),
  A('collect', 'unlock10', '📚', 'Wachsende Sammlung', 'Besitze 10 Kreaturen', 10, 80, () => save.unlocked.filter((id) => KADER_IDS.includes(id)).length),
  A('collect', 'unlockAll', '🏛️', 'Alle gesammelt', `Besitze alle ${KADER_IDS.length} Kreaturen`, KADER_IDS.length, 300, () => save.unlocked.filter((id) => KADER_IDS.includes(id)).length),
  A('collect', 'elements', '🌈', 'Elementmeister', 'Gewinne mit Kreaturen aller 10 Elemente', 10, 150, () => setLen('elWins')),
  A('collect', 'roles', '🎭', 'Alleskönner', 'Gewinne mit allen 5 Rollen', 5, 80, () => setLen('roleWins')),
  A('collect', 'fire10', '🔥', 'Feuerherz', 'Gewinne 10 Matches mit Feuer-Kreaturen', 10, 60, () => (S().elWinN?.F || 0)),
  A('collect', 'mastery4', '⭐', 'Lieblingskreatur', 'Erreiche Meisterschaft 4 mit einer Kreatur', 1, 50, () => (KADER_IDS.some((id) => masteryOf(id) >= 4) ? 1 : 0)),
  A('collect', 'mastery7', '🌠', 'Großmeister', 'Erreiche Meisterschaft 7 mit einer Kreatur', 1, 200, () => (KADER_IDS.some((id) => masteryOf(id) >= 7) ? 1 : 0)),
];
const BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

function ensure() {
  if (!save.ach || typeof save.ach !== 'object') save.ach = {};
  const a = save.ach;
  if (!a.s || typeof a.s !== 'object') {
    // Erster Start mit Erfolgen: vorhandene Gesamtzahlen übernehmen (Matches, Siege, Besiegte)
    a.s = { matches: save.matches || 0, wins: save.wins || 0, kills: save.kills || 0 };
  }
  if (!a.done || typeof a.done !== 'object') a.done = {};
  if (!Array.isArray(a.fresh)) a.fresh = [];
  return a;
}

export const achProgress = (a) => Math.min(a.goal, Math.max(0, Math.floor(+a.prog() || 0)));
export const achDone = (id) => !!ensure().done[id];
export const achCount = () => { ensure(); return { done: ACHIEVEMENTS.filter((a) => save.ach.done[a.id]).length, all: ACHIEVEMENTS.length }; };
export const achFresh = () => ensure().fresh.length; // neu geschafft, im Fenster noch nicht angesehen
export function achSeen() { ensure().fresh = []; persist(); }
export const achIsFresh = (id) => ensure().fresh.includes(id);

// Alle Erfolge prüfen, fertige auszahlen → Liste der neu geschafften
export function checkAchievements() {
  const a = ensure(), out = [];
  for (const x of ACHIEVEMENTS) {
    if (a.done[x.id]) continue;
    if (achProgress(x) >= x.goal) {
      a.done[x.id] = Date.now();
      a.fresh.push(x.id);
      save.crystals += x.reward;
      save.crystalsTotal = (save.crystalsTotal || 0) + x.reward;
      out.push({ id: x.id, icon: x.icon, name: x.name, reward: x.reward });
    }
  }
  if (out.length) persist();
  return out;
}

// Nach jedem Match: Zähler hochzählen.
// m: { win, mode, map, size (3/5 bei Klassisch), creatureId, kills, assists, deaths, towers, bossA, bigItems, level,
//      royale: { place, n, size, chests, minis } }
export function recordMatch(m) {
  if (m.mode === 'training' || m.mode === 'tutorial') return checkAchievements();
  const a = ensure(), s = a.s, c = CREATURES[m.creatureId] || {};
  const add = (k, v = 1) => { s[k] = (s[k] || 0) + (v || 0); };
  const max = (k, v) => { s[k] = Math.max(s[k] || 0, v || 0); };
  const put = (k, v) => { s[k] = Array.isArray(s[k]) ? s[k] : []; if (v != null && !s[k].includes(v)) s[k].push(v); };
  add('matches'); add('kills', m.kills); add('assists', m.assists);
  max('maxLevel', m.level); max('bestKills', m.kills);
  if (m.win) {
    add('wins');
    if (ELEMENTS10.includes(c.element)) { put('elWins', c.element); s.elWinN = s.elWinN || {}; s.elWinN[c.element] = (s.elWinN[c.element] || 0) + 1; }
    if (ROLES5.includes(c.role)) put('roleWins', c.role);
  }
  if (m.mode === 'rift' || m.mode === 'ranked') {
    add('towers', m.towers); add('bossA', m.bossA); max('bestItems', m.bigItems);
    if (m.win) { if (!m.deaths) add('perfect'); if (m.size === 5) add('wins5v5'); if (CLASSIC_MAPS.includes(m.map)) put('maps', m.map); }
  }
  if (m.mode === 'bridge' && m.win) add('bridgeWins');
  if (m.mode === 'arena' && m.win) add('arenaWins');
  if (m.mode === 'royale' && m.royale) {
    const r = m.royale;
    add('brPlays'); add('chests', r.chests); add('minis', r.minis); max('brBestKills', m.kills);
    if (r.place <= 3) add('brTop3');
    if (r.place === 1) { add('brWins'); put('brModes', r.size); }
  }
  persist();
  return checkAchievements();
}

export const achInfo = (id) => BY_ID[id];
