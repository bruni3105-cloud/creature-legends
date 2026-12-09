// Kreaturen-Daten für Creature Legends.
// Namen, Rollen, Talente, Spezialattacken und deren Werte stammen aus der Insel-Arena (umgerechnet: 32 Pixel = 1 Meter).
// Was neu festgelegt wurde, ist mit „NEU“ markiert.
import { ROSTER } from './roster.js';
import { formsOf } from './evolutions.js';
import { buildStageKits } from './evolution-kits.js';
import { KITS_W1, LOOKS_W1, W1_IDS, RARITY_MUL } from './wave1.js';
import { KITS_W2, LOOKS_W2, W2_IDS } from './wave2.js';
import { KITS_W3, LOOKS_W3, W3_IDS } from './wave3.js';
import { PORTRAITS_W3 } from './portraits-w3.js';


// Rollen aus der Insel-Arena
export const ROLES = {
  // hp = Faktor für die Lebenspunkte (× 500), tough = Rüstung (teilt erlittenen Schaden).
  // Zusammen ergeben beide die frühere Härte aus der Insel-Arena (z. B. Tank 1,3 × 1,115 ≈ 1,45).
  T: { name: 'Tank', hp: 1.3, tough: 1.115, power: 0.9, speed: 0.88, statusTaken: 0.6, knockbackTaken: 0.4, desc: 'Zäh: sehr viele Lebenspunkte, wird schwer weggestoßen, ist aber langsamer.' },
  S: { name: 'Schütze', hp: 0.92, tough: 1, power: 1.15, speed: 1, projectileSpeed: 1.15, desc: 'Weitschuss: schnellere Geschosse und mehr Schaden, dafür weniger Lebenspunkte.' },
  A: { name: 'Assassine', hp: 0.96, tough: 0.917, power: 1.08, speed: 1.2, execute: { below: 0.4, bonus: 0.25 }, desc: 'Raubtier: sehr schnell und +25 % Schaden gegen Gegner unter 40 % Leben.' },
  K: { name: 'Kontrolle', hp: 1.12, tough: 0.893, power: 0.95, speed: 1, statusChance: 1.4, statusDuration: 1.3, desc: 'Fesseln: Statuseffekte treten viel häufiger auf und halten länger.' },
  // Für Lane-Einheiten (keine spielbaren Kreaturen)
  MINION: { name: 'Diener', tough: 1, power: 1, speed: 1, knockbackTaken: 0.6, desc: '' },
  STRUCT: { name: 'Bauwerk', tough: 1, power: 1, speed: 0, desc: '' },
  MONSTER: { name: 'Wilde Kreatur', tough: 1, power: 1, speed: 1, knockbackTaken: 0.5, statusTaken: 0.8, desc: '' },
  BOSS: { name: 'Boss', tough: 1, power: 1, speed: 1, knockbackTaken: 0, statusTaken: 0.35, desc: '' },
  U: { name: 'Unterstützer', hp: 1.08, tough: 0.926, power: 0.85, speed: 0.97, healOnKill: 0.2, desc: 'Aufblühen: Jeder besiegte Gegner heilt 20 % der Lebenspunkte.' },
};

// ---------- Attacken (NEU, Stand 18.11.2026) ----------
// Nach deiner „Attackenliste 40 Formen“ (Projekt: attackenliste-40-formen.md). Hier: die Grundformen.
// Die Varianten der Entwicklungsstufen folgen im nächsten Schritt; bis dahin werden die Attacken mit jeder Stufe stärker.
// Schadens- und Heilwerte sind auf 100 Leben ausgelegt (im Spiel × 5). Heilung/Schild = Anteil der maximalen Leben.
// ai = wie die KI die Fähigkeit nutzt: attack (Angriff), dodge (Ausweichen), guard (Selbstschutz), heal (Heilung).

// Fernkampf-Grundangriff (Geschoss)
const shot = (name, icon, fx, o = {}) => ({ name, icon, type: 'projectile', aim: 'auto', cd: 0.45, damage: 12, speed: 9.5, range: 10.5, radius: 0.35, statusChance: 0.25, fx, ...o,
  indicator: { shape: 'line', len: o.range || 10.5 } });
// Nahkampf-Grundangriff (Schlag/Tritt direkt am Ziel)
const melee = (name, icon, fx, o = {}) => ({ name, icon, type: 'melee', aim: 'auto', cd: 0.6, damage: 14, range: 2.2, windup: 0.1, statusChance: 0.25, fx, ...o,
  indicator: { shape: 'line', len: o.range || 2.2, width: 1.2 } });
// Ausweichsprung (wie bisher „Ausweichen“: kurz unverwundbar)
const dodge = (name, icon, o = {}) => ({ name, icon, type: 'dash', aim: 'dir', ai: 'dodge', cd: 6, distance: 4.2, duration: 0.2, invuln: 0.2, ...o,
  indicator: { shape: 'line', len: o.distance || 4.2, width: 1.4 } });
const pat = (name, icon, aim, cd, steps, o = {}) => ({ name, icon, type: 'pattern', aim, cd, steps, ai: 'attack', ...o });

const KITS = {
  // Flammfuchs – mobiler Nahkampf-Assassine; brennt Ziele an, taucht kurz ein und zieht sich zurück
  1: {
    A: shot('Glut', '🔥', 'ember', { desc: 'Feuriges Geschoss auf das Ziel.' }),
    Q: pat('Feuernova', '☀️', 'point', 7, [{ k: 'area', at: 0.35, center: 'point', radius: 2.4, damage: 16, status: ['burn', 3], statusChance: 0.6, warn: true, fx: 'nova' }],
      { castRange: 7.5, indicator: { shape: 'point', range: 7.5, radius: 2.4 }, desc: 'Feuerexplosion an einem Bodenpunkt, setzt oft in Brand.' }),
    W: dodge('Ausweichen', '💨', { cd: 5, desc: 'Kurzer Sprint, weicht Geschossen in den ersten 0,2 s aus.' }),
    E: pat('Block', '🛡️', 'none', 9, [{ k: 'guard', at: 0, mul: 0.5, dur: 2 }], { ai: 'guard', desc: 'Halbiert 2 s lang den erlittenen Schaden.' }),
    R: pat('Flammenfächer', '🌋', 'dir', 11, [{ k: 'cone', at: 0.15, len: 7, half: 0.55, damage: 30, status: ['burn', 3], statusChance: 1, fx: 'firecone' }],
      { indicator: { shape: 'cone', len: 7, half: 0.55 }, desc: 'Breiter Feuerkegel mit hohem Schaden, setzt in Brand.' }),
  },
  // Kickfuchs – akrobatischer Duellant mit schnellen Nahkampfkombinationen
  94: {
    A: melee('Schnelltritt', '🦶', 'kick', { cd: 0.42, damage: 9, range: 2.1, third: { mul: 2, fx: 'doublekick' }, desc: 'Nahkampftritt; jeder dritte Treffer ist ein starker Doppelkick.' }),
    Q: pat('Wirbelkick', '🌀', 'none', 6, [{ k: 'area', at: 0.15, center: 'self', radius: 2.6, damage: 15, kb: 2, fx: 'kick' }],
      { indicator: { shape: 'circle', radius: 2.6 }, desc: 'Kreisender Tritt trifft alle Gegner ringsum.' }),
    W: pat('Sprungtritt', '🦘', 'dir', 8, [{ k: 'dash', at: 0, dist: 5, dur: 0.25, damage: 14, width: 1.2, stopOnHit: true }],
      { indicator: { shape: 'line', len: 5, width: 1.2 }, desc: 'Sprung nach vorn, trifft den ersten Gegner auf der Bahn.' }),
    E: pat('Konterhaltung', '🥋', 'none', 9, [{ k: 'counter', at: 0, dur: 1, mul: 0.4, damage: 16, radius: 3.2 }], { ai: 'guard', desc: '1 s Abwehr: der nächste Treffer macht weniger Schaden, du trittst zurück.' }),
    R: pat('Kometentritt', '☄️', 'dir', 12, [{ k: 'dash', at: 0.1, dist: 8, dur: 0.35, damage: 36, width: 1.4, stopOnHit: true, kb: 5 }],
      { indicator: { shape: 'line', len: 8, width: 1.4 }, desc: 'Geradliniger Durchbruch mit hohem Schaden am ersten Gegner.' }),
  },
  // Korallisk – heilt und schützt Verbündete, lenkt Gegner mit Strömungen ab
  12: {
    A: shot('Spritzgeschoss', '💧', 'water', { damage: 9, desc: 'Wassergeschoss mit geringem Schaden.' }),
    Q: pat('Heilwelle', '💚', 'point', 8, [{ k: 'heal', at: 0.25, center: 'point', radius: 2.4, amount: 0.12 }],
      { ai: 'heal', ally: true, castRange: 7, indicator: { shape: 'point', range: 7, radius: 2.4 }, desc: 'Heilt dich und Verbündete im Kreis.' }),
    W: pat('Strömungssog', '🌊', 'point', 9, [{ k: 'zone', at: 0, center: 'point', radius: 2.4, dur: 0.8, pullSpeed: 3, status: ['slow', 1], fx: 'current' }],
      { castRange: 7, indicator: { shape: 'point', range: 7, radius: 2.4 }, desc: 'Zieht Gegner im Kreis zur Mitte und verlangsamt sie.' }),
    E: pat('Korallenschild', '🪸', 'none', 10, [{ k: 'shield', at: 0, amount: 0.12, dur: 2, ally: true }], { ai: 'guard', desc: 'Schild für dich und den nächsten verletzten Verbündeten.' }),
    R: pat('Riffsegen', '🐚', 'point', 17, [{ k: 'heal', at: 0.3, center: 'point', radius: 4, amount: 0.22, guard: { mul: 0.75, dur: 2 } }],
      { ai: 'heal', ally: true, castRange: 8, indicator: { shape: 'point', range: 8, radius: 4 }, desc: 'Große Teamheilung und 2 s weniger erlittener Schaden.' }),
  },
  // Wurzelgolem – Frontlinien-Tank; fängt Schaden ab und bindet Gegner
  24: {
    A: melee('Holzfaust', '👊', 'punch', { cd: 0.85, damage: 17, range: 2.4, windup: 0.14, desc: 'Schwerer Nahkampfschlag.' }),
    Q: pat('Wurzelschlag', '🌱', 'point', 8, [{ k: 'area', at: 0.45, center: 'point', radius: 1.8, damage: 15, status: ['root', 0.7], statusChance: 1, warn: true, fx: 'rootfist' }],
      { castRange: 7, indicator: { shape: 'point', range: 7, radius: 1.8 }, desc: 'Wurzel schlägt aus dem Boden und hält 0,7 s fest.' }),
    W: pat('Rankenweg', '🌿', 'dir', 9, [{ k: 'dash', at: 0, dist: 4.5, dur: 0.3, damage: 10, width: 1.6, kb: 4 }],
      { indicator: { shape: 'line', len: 4.5, width: 1.6 }, desc: 'Vorstoß, der getroffene Gegner zur Seite schiebt.' }),
    E: pat('Rindenhaut', '🪵', 'none', 11, [{ k: 'guard', at: 0, mul: 0.6, dur: 3 }], { ai: 'guard', desc: '3 s lang 40 % weniger Schaden.' }),
    R: pat('Waldgriff', '🌳', 'point', 15, [
      { k: 'zone', at: 0, center: 'point', radius: 3.6, dur: 0.8, pullSpeed: 3.5, fx: 'roots' },
      { k: 'area', at: 0.8, center: 'point', radius: 2.2, damage: 14, status: ['root', 1.2], statusChance: 1, fx: 'rootgrab' },
    ], { castRange: 7, indicator: { shape: 'point', range: 7, radius: 3.6 }, desc: 'Wurzeln ziehen Gegner im großen Kreis zusammen und halten sie fest.' }),
  },
  // Sturmfalke – Fernkämpfer mit Federprojektilen und starken Richtungsangriffen
  31: {
    A: shot('Federpfeil', '🪶', 'feather', { cd: 0.42, damage: 11, speed: 13, range: 11, desc: 'Schnelles Federgeschoss.' }),
    Q: pat('Böensalve', '🌬️', 'dir', 7, [{ k: 'proj', at: 0.1, n: 3, spread: 0.22, damage: 13, speed: 12, range: 10, radius: 0.35, fx: 'feather' }],
      { indicator: { shape: 'fan', n: 3, spread: 0.22, len: 10 }, desc: 'Drei fächerförmige Federn.' }),
    W: dodge('Luftsprung', '🪽', { cd: 7, distance: 4.5, invuln: 0.15, desc: 'Kurzer Sprung, um Abstand zu gewinnen.' }),
    E: pat('Gegenwind', '🍃', 'dir', 10, [{ k: 'rect', at: 0.15, len: 5, width: 3, damage: 6, status: ['slow', 2], statusChance: 1, fx: 'windfront' }],
      { indicator: { shape: 'rect', len: 5, width: 3 }, desc: 'Windfront vor dir verlangsamt Gegner.' }),
    R: pat('Sturmschuss', '🦅', 'dir', 12, [{ k: 'proj', at: 0.35, n: 1, spread: 0, damage: 34, speed: 22, range: 18, radius: 0.55, pierce: true, fx: 'windlance' }],
      { indicator: { shape: 'line', len: 18, width: 1.1 }, desc: 'Sehr weiter Windpfeil, durchschlägt alles auf der Linie.' }),
  },
  // Sandmaul – kontrolliert Räume mit Sandfallen, Sichtbehinderung und Bodenbewegung
  42: {
    A: shot('Sandspucke', '🟤', 'sand', { desc: 'Scharfes Sandgeschoss.' }),
    Q: pat('Sandfeld', '🏜️', 'point', 8, [{ k: 'zone', at: 0.2, center: 'point', radius: 2.6, dur: 2.5, dps: 3, status: ['slow', 0.5], fx: 'sandfield' }],
      { castRange: 8, indicator: { shape: 'point', range: 8, radius: 2.6 }, desc: 'Sandfeld macht Gegner darin langsamer.' }),
    W: dodge('Tunnelstoß', '🕳️', { cd: 8, distance: 5, duration: 0.4, invuln: 0.45, burrow: true, desc: 'Taucht unter, gräbt in Ziehrichtung und taucht wieder auf.' }),
    E: pat('Staubwolke', '🌫️', 'point', 11, [{ k: 'zone', at: 0.1, center: 'point', radius: 2.4, dur: 2.5, status: ['blind', 0.6], fx: 'dust' }],
      { castRange: 7, indicator: { shape: 'point', range: 7, radius: 2.4 }, desc: 'Gegner in der Wolke sehen nur noch ganz nah.' }),
    R: pat('Dünengrab', '🕳️', 'point', 15, [
      { k: 'zone', at: 0, center: 'point', radius: 3.6, dur: 1, pullSpeed: 3.5, fx: 'sinkhole', loose: true },
      { k: 'area', at: 1, center: 'point', radius: 2.2, damage: 20, status: ['root', 0.8], statusChance: 1, fx: 'geyser' },
    ], { castRange: 8, indicator: { shape: 'point', range: 8, radius: 3.6 }, desc: 'Sandkrater zieht Gegner zusammen und hält sie fest.' }),
  },
  // Nebelgeist – Täuschung, Verlangsamung und kurze Kontrollfenster aus dem Nebel
  51: {
    A: shot('Seelenfunke', '💜', 'soul', { desc: 'Geisterflamme mit magischem Schaden.' }),
    Q: pat('Dunstkreis', '🌁', 'point', 8, [{ k: 'area', at: 0.35, center: 'point', radius: 2.4, damage: 15, status: ['slow', 2], statusChance: 1, warn: true, fx: 'mist' }],
      { castRange: 8, indicator: { shape: 'point', range: 8, radius: 2.4 }, desc: 'Nebelkreis: Schaden und 2 s Verlangsamung.' }),
    W: dodge('Phasenschritt', '👻', { cd: 7, distance: 4.5, invuln: 0.15, phase: true, desc: 'Geisterschritt durch Einheiten hindurch.' }),
    E: pat('Spukfessel', '⛓️', 'dir', 11, [{ k: 'proj', at: 0.15, n: 1, spread: 0, damage: 10, speed: 13, range: 9, radius: 0.45, status: ['root', 0.7], statusChance: 1, fx: 'chain' }],
      { indicator: { shape: 'line', len: 9, width: 0.9 }, desc: 'Geisterkette hält den ersten getroffenen Gegner fest.' }),
    R: pat('Nachtkreis', '🌑', 'point', 15, [{ k: 'zone', at: 0.2, center: 'point', radius: 4, dur: 3, dps: 4, status: ['mire', 0.4], reveal: true, fx: 'night' }],
      { castRange: 8, indicator: { shape: 'point', range: 8, radius: 4 }, desc: 'Großes Feld: Gegner sind stark verlangsamt und sichtbar.' }),
  },
  // Donnerschnecke – langsamer Elektrotank, der Nähe bestraft
  64: {
    A: melee('Funkenstoß', '⚡', 'zap', { cd: 0.7, damage: 14, range: 3.2, desc: 'Kurzer elektrischer Stoß auf nahe Gegner.' }),
    Q: pat('Ladeimpuls', '🔋', 'none', 7, [{ k: 'area', at: 0.2, center: 'self', radius: 3, damage: 14, status: ['slow', 1], statusChance: 1, fx: 'spark' }],
      { indicator: { shape: 'circle', radius: 3 }, desc: 'Elektrostoß um dich, verlangsamt leicht.' }),
    W: pat('Stromspur', '〰️', 'dir', 9, [{ k: 'dash', at: 0, dist: 4.5, dur: 0.35, damage: 0, width: 0, trail: { dur: 2, dps: 6, r: 0.9, fx: 'sparktrail' } }],
      { indicator: { shape: 'line', len: 4.5, width: 1.8 }, desc: 'Vorstoß; ein elektrischer Streifen bleibt 2 s liegen.' }),
    E: pat('Isolierpanzer', '🛡️', 'none', 12, [{ k: 'shield', at: 0, amount: 0.25, dur: 3, selfSlow: 0.75 }], { ai: 'guard', desc: 'Großer Schild für 3 s, dafür etwas langsamer.' }),
    R: pat('Gewitterkuppel', '⛈️', 'none', 15, [0.5, 1.5, 2.5].map((at) => ({ k: 'area', at, center: 'self', radius: 4.2, damage: 14, statusChance: 0.3, fx: 'dome' })),
      { indicator: { shape: 'circle', radius: 4.2 }, desc: 'Drei Blitzpulse in einem großen Kreis um dich.' }),
  },
  // Glimmerdrache – Kristall-Drachenschütze mit präzisen Linien und Splittereffekten
  71: {
    A: shot('Kristallsplitter', '💎', 'crystal', { desc: 'Präzises Kristallgeschoss.' }),
    Q: pat('Splitterfächer', '🔷', 'dir', 7, [{ k: 'proj', at: 0.1, n: 3, spread: 0.25, damage: 13, speed: 11, range: 9.5, radius: 0.35, fx: 'crystal' }],
      { indicator: { shape: 'fan', n: 3, spread: 0.25, len: 9.5 }, desc: 'Drei Kristallsplitter im Kegel.' }),
    W: dodge('Flügelschub', '🪽', { cd: 7, invuln: 0.15, desc: 'Kurzer Flügelsprung, um Distanz zu schaffen.' }),
    E: pat('Prismenhaut', '🔮', 'none', 10, [{ k: 'shield', at: 0, amount: 0.14, dur: 2.5 }], { ai: 'guard', desc: 'Kleiner Schutzschild für 2,5 s.' }),
    R: pat('Juwelenstrahl', '🌈', 'dir', 12, [{ k: 'rect', at: 0.45, len: 14, width: 1.1, damage: 32, fx: 'beam', warnLine: true }],
      { indicator: { shape: 'rect', len: 14, width: 1.1 }, desc: 'Langer Kristallstrahl, durchdringt alle Gegner.' }),
  },
  // Reifhirsch – defensiver Eis-Unterstützer: sichert Fluchtwege und schützt das Team
  83: {
    A: shot('Frosthauch', '❄️', 'frost', { damage: 10, range: 9, desc: 'Frostiges Geschoss.' }),
    Q: pat('Reifkreis', '🧊', 'point', 8, [{ k: 'zone', at: 0.15, center: 'point', radius: 2.6, dur: 2.5, dps: 2, status: ['slow', 0.5], fx: 'frostfield' }],
      { castRange: 8, indicator: { shape: 'point', range: 8, radius: 2.6 }, desc: 'Frostkreis verlangsamt Gegner darin.' }),
    W: dodge('Schneesprung', '🦌', { cd: 7, invuln: 0.15, allySpeed: { mul: 1.3, dur: 2, r: 4 }, desc: 'Sprung; nahe Verbündete werden kurz schneller.' }),
    E: pat('Eisgeweih', '🛡️', 'none', 10, [{ k: 'shield', at: 0, amount: 0.12, dur: 2.5, ally: true }], { ai: 'guard', desc: 'Schild für dich und den nächsten verletzten Verbündeten.' }),
    R: pat('Wintersegen', '🌨️', 'point', 17, [{ k: 'heal', at: 0.3, center: 'point', radius: 4, amount: 0.22, frostres: 2 }],
      { ai: 'heal', ally: true, castRange: 8, indicator: { shape: 'point', range: 8, radius: 4 }, desc: 'Große Teamheilung und kurz immun gegen Verlangsamung.' }),
  },
};

Object.assign(KITS, KITS_W1); // Welle 1 (19.11.2026)
Object.assign(KITS, KITS_W2); // Welle 2 (08.12.2026)
Object.assign(KITS, KITS_W3); // Welle 3 (09.12.2026)

// Aussehen der PLATZHALTER-Figuren (Grundform + Farben, nach deinen Zeichnungen)
export const LOOKS = {
  1: { plan: 'quad', variant: 'fox', body: '#ff7a2f', belly: '#ffe7cf', dark: '#4a1e0e', accent: '#ffd23f', eye: '#2a1206', iris: '#f5a623', tails: [2, 4], flames: true, glow: '#ff8a2a' },
  94: { plan: 'quad', variant: 'fox', body: '#b9542c', belly: '#f6ecdc', dark: '#3a241a', accent: '#d8332a', fur: '#b9542c', eye: '#1c120c', iris: '#f2b42a', tails: [1, 1], headband: true },
  12: { plan: 'quad', variant: 'lizard', body: '#3fc6c9', belly: '#bff3e6', dark: '#1e6f86', accent: '#ff6f78', extra: '#9a7bff', eye: '#141a2a', iris: '#2a7ad8' },
  24: { plan: 'golem', body: '#8a5a34', belly: '#a8794c', dark: '#4e3018', accent: '#5fd16a', extra: '#79b84a', eye: '#2a1a0c', iris: '#f0a020', glow: '#9fe060' },
  31: { plan: 'bird', body: '#4f7fd8', belly: '#f2f5ff', dark: '#2a3f7a', accent: '#ffc23a', extra: '#9fc2ff', eye: '#1a1408', iris: '#3a7ad8' },
  42: { plan: 'quad', variant: 'pangolin', body: '#b98b4f', belly: '#e2c48e', dark: '#6b4a24', accent: '#f0d9a8', eye: '#1c1208', iris: '#4a2a10' },
  51: { plan: 'ghost', body: '#8fd8ff', belly: '#e4f6ff', dark: '#3a7ab8', accent: '#b57bff', eye: '#5a2ab8', iris: '#9a4aff' },
  64: { plan: 'snail', body: '#c8d84a', belly: '#e8f08a', dark: '#5c6a1a', accent: '#ffe34d', extra: '#5f7a2a', eye: '#1c1c08', iris: '#2a2208', glow: '#ffe34d' },
  71: { plan: 'quad', variant: 'dragon', body: '#3f5fd8', belly: '#a8c0ff', dark: '#1f2a6a', accent: '#c9a4ff', extra: '#7fe8ff', eye: '#ffd23a', iris: '#4aa8ff' },
  83: { plan: 'quad', variant: 'deer', body: '#e9eef5', belly: '#ffffff', dark: '#8a9bb0', accent: '#8fdcff', eye: '#16202c', iris: '#3a9aff' },
};

// Entwicklungsstufen: Werte NEU festgelegt. Namen und Bilder stammen aus deinem Paket „360 Entwicklungen“.
// Entwicklung 1/2/3 auf Level 4/9/15 (entschieden am 18.11.2026).
const STAGES = [
  { scale: 1, power: 1, tough: 1, speed: 1, ability: 1, area: 1, finisher: 1 },
  { scale: 1.25, power: 1.2, tough: 1.15, speed: 1.04, ability: 1.15, area: 1.12, finisher: 1.5 },
  { scale: 1.45, power: 1.35, tough: 1.28, speed: 1.06, ability: 1.28, area: 1.22, finisher: 1.7 },
  { scale: 1.6, power: 1.5, tough: 1.4, speed: 1.08, ability: 1.4, area: 1.3, finisher: 1.9 },
];

Object.assign(LOOKS, LOOKS_W1);
Object.assign(LOOKS, LOOKS_W2);
Object.assign(LOOKS, LOOKS_W3);

export const KADER_IDS = [1, 94, 12, 24, 31, 42, 51, 64, 71, 83, ...W1_IDS, ...W2_IDS, ...W3_IDS];

// Balancing-Feinwerte je Kreatur (NEU): power = Schaden, tough = Lebenspunkte, evo = [Entwicklung 1, 2, 3] (Schaden und Leben).
// Ermittelt mit dem Balance-Labor (Tausende KI-gegen-KI-Duelle auf Level 1, 4, 9 und 15) mit allen Attacken-Varianten der Entwicklungen, Elementvorteil 50 %.
// Ausgeglichen vor allem über den Schaden, damit die Lebenspunkte zur Rolle passen. 1 = unverändert. Stand 18.11.2026.
export const BALANCE = {
  1: { power: 1.039, tough: 1.013, evo: [0.98, 0.858, 0.799] }, // Flammfuchs
  94: { power: 1.076, tough: 1.025, evo: [0.958, 0.984, 1.104] }, // Kickfuchs
  12: { power: 1.446, tough: 1.132, evo: [1.017, 1.161, 1.335] }, // Korallisk
  24: { power: 1.191, tough: 1.06, evo: [1.056, 1.145, 1.038] }, // Wurzelgolem
  31: { power: 0.65, tough: 0.867, evo: [1.046, 1.165, 1.161] }, // Sturmfalke
  42: { power: 0.902, tough: 0.967, evo: [0.937, 0.858, 0.756] }, // Sandmaul
  51: { power: 0.969, tough: 0.99, evo: [1.068, 1.123, 1.216] }, // Nebelgeist
  64: { power: 1.133, tough: 1.043, evo: [0.961, 0.969, 1.028] }, // Donnerschnecke
  71: { power: 0.846, tough: 0.946, evo: [0.901, 0.857, 0.841] }, // Glimmerdrache
  83: { power: 1.832, tough: 1.225, evo: [1.056, 0.95, 1.006] }, // Reifhirsch
  // Welle 1 (19.11.2026, Balance-Labor ohne Seltenheits-Bonus gemessen – der kommt obendrauf)
  2: { power: 1.111, tough: 1.036, evo: [1.089, 1.157, 1.149] }, // Magmolch
  11: { power: 1.348, tough: 1.105, evo: [1.119, 1.377, 1.6] }, // Wellenotter
  23: { power: 1.31, tough: 1.092, evo: [1.152, 1.127, 1.282] }, // Blütenmotte
  35: { power: 1.911, tough: 1.219, evo: [1.127, 1.231, 1.371] }, // Himmelsqualle
  41: { power: 0.971, tough: 0.99, evo: [1.214, 1.41, 1.6] }, // Kiesboxer
  58: { power: 1.1, tough: 1.05, evo: [1.12, 1.23, 1.37] }, // Phantomritter (08.12.: mit 30 Kreaturen etwas zu stark → leicht abgeschwächt)
  65: { power: 0.979, tough: 0.993, evo: [1.001, 0.922, 0.898] }, // Stromreiher
  76: { power: 1.432, tough: 1.083, evo: [1.161, 1.299, 1.401] }, // Korallendrache
  85: { power: 0.818, tough: 0.935, evo: [1.197, 1.358, 1.323] }, // Schneeeule
  93: { power: 1.54, tough: 1.11, evo: [1.185, 1.308, 1.6] }, // Ringermuffel
  // Welle 2 (08.12.2026, Balance-Labor mit allen 30 Kreaturen, ohne Seltenheits-Bonus gemessen)
  7: { power: 2.129, tough: 1.25, evo: [1.107, 1.203, 1.452] }, // Fackelhirsch
  14: { power: 1.5, tough: 1.145, evo: [1.301, 1.39, 1.553] }, // Tidenkrake
  27: { power: 1.391, tough: 1.116, evo: [0.872, 0.95, 0.945] }, // Kaktusklaue
  38: { power: 1.213, tough: 1.068, evo: [1.215, 1.267, 1.148] }, // Wolkenbär
  46: { power: 1.104, tough: 1.035, evo: [1.213, 1.032, 1.061] }, // Obsidianbock
  54: { power: 1.611, tough: 1.173, evo: [1.157, 1.284, 1.517] }, // Grabglöckchen
  61: { power: 1.304, tough: 1.093, evo: [1.154, 1.2, 1.308] }, // Blitzhörnchen
  77: { power: 2.003, tough: 1.213, evo: [1.213, 1.334, 1.357] }, // Rauchlindwurm
  82: { power: 1.091, tough: 1.028, evo: [1.104, 1.205, 1.379] }, // Gletscherbär
  92: { power: 1.059, tough: 1.02, evo: [1.032, 0.933, 0.85] }, // Klingenkranich
  // Welle 3 (09.12.2026, Balance-Labor gegen alle 40 Kreaturen, ohne Seltenheits-Bonus gemessen)
  6: { power: 1.178, tough: 1.046, evo: [1.227, 1.293, 1.361] }, // Vulkorn
  16: { power: 0.785, tough: 0.913, evo: [1.223, 1.298, 1.42] }, // Tauchling
  21: { power: 2.126, tough: 1.143, evo: [1.218, 1.343, 1.51] }, // Mooshase
  34: { power: 1.688, tough: 1.18, evo: [1.243, 1.457, 1.348] }, // Wirbelwicht
  45: { power: 1.213, tough: 1.054, evo: [1.183, 1.213, 1.42] }, // Schieferkäfer
  53: { power: 1.255, tough: 1.067, evo: [1.234, 1.378, 1.498] }, // Schattenmaske
  69: { power: 2.269, tough: 1.167, evo: [1.232, 1.39, 1.5] }, // Akkuhamster
  74: { power: 1.228, tough: 1.061, evo: [1.286, 1.405, 1.609] }, // Stachelwyvern
  84: { power: 1.305, tough: 1.081, evo: [1.123, 1.312, 1.316] }, // Eisrobbe
  97: { power: 0.922, tough: 0.962, evo: [1.192, 1.223, 1.125] }, // Stoßgürtler
};

function makeCreature(id) {
  const r = ROSTER.find((x) => x.id === id);
  const forms = formsOf(id);
  const castLock = (steps) => Math.min(0.6, Math.max(0.2, ...steps.map((s) => s.at || 0)) + 0.1);
  // Vier Attacken-Sätze: Grundform + Entwicklung 1–3 (siehe evolution-kits.js)
  const kits = buildStageKits(id, KITS[id]);
  for (const k of kits) for (const ab of Object.values(k)) if (ab.type === 'pattern') ab.castLock = castLock(ab.steps);
  const kit = kits[0];
  return {
    id,
    key: 'c' + id,
    name: r.name,
    element: r.element,
    role: r.role,
    rarity: r.rarity,
    movement: r.movement,
    portrait: PORTRAITS_W3[id] || `img/creatures/${id}.webp`,
    talent: { id: 't' + id, name: r.talent, desc: r.talentText },
    kit,
    kits,
    model: null, // später z. B. 'models/c1.glb' – dann wird statt des Platzhalters das echte Modell geladen
    forms,
    stages: STAGES.map((st, i) => ({ ...st, label: forms[i].name, img: forms[i].img })),
    look: LOOKS[id],
    bodyId: LOOKS[id]?.bodyId,
    bal: BALANCE[id] || { power: 1, tough: 1, evo: [1, 1, 1] },
    rarityMul: RARITY_MUL[r.rarity] || 1, // Seltenheit = etwas bessere Werte (Selten +3 %, Episch +6 %)
  };
}

export const CREATURES = Object.fromEntries(KADER_IDS.map((id) => [id, makeCreature(id)]));

export const DEFAULT_PLAYER = 1;   // Flammfuchs
export const DEFAULT_ENEMY = 94;   // Kickfuchs
