// Welle 2 (freigegeben am 08.12.2026): 10 neue Kreaturen.
// Attacken und Entwicklungen aus deiner Attackenbibliothek (Projekt: welle2-attacken.md).
// Schaden auf 100 Leben ausgelegt (im Spiel × 5); 100 % Fähigkeitsschaden ≈ 15.

const shot = (name, icon, fx, o = {}) => ({ name, icon, type: 'projectile', aim: 'auto', cd: 0.45, damage: 12, speed: 9.5, range: 10.5, radius: 0.35, statusChance: 0.25, fx, ...o,
  indicator: { shape: 'line', len: o.range || 10.5 } });
const melee = (name, icon, fx, o = {}) => ({ name, icon, type: 'melee', aim: 'auto', cd: 0.6, damage: 14, range: 2.2, windup: 0.1, statusChance: 0.25, fx, ...o,
  indicator: { shape: 'line', len: o.range || 2.2, width: 1.2 } });
const dodge = (name, icon, o = {}) => ({ name, icon, type: 'dash', aim: 'dir', ai: 'dodge', cd: 6, distance: 4.2, duration: 0.2, invuln: 0.2, ...o,
  indicator: { shape: 'line', len: o.distance || 4.2, width: 1.4 } });
const pat = (name, icon, aim, cd, steps, o = {}) => ({ name, icon, type: 'pattern', aim, cd, steps, ai: 'attack', ...o });
const line = (len, width = 1.2) => ({ shape: 'line', len, width });
const pt = (range, radius) => ({ shape: 'point', range, radius });
const circ = (radius) => ({ shape: 'circle', radius });

// Kaktuskarussell: Dornenringe um dich
const rings = (n, o = {}) => Array.from({ length: n }, (_, i) => ({ k: 'area', at: 0.3 + i * 0.2, center: 'self', radius: 1.6 + i, band: 1, damage: 3.75, status: ['gust', 1], statusChance: 1, fx: 'thorn', ...o }));
// Zickzack-Donner: Sprünge von Gegner zu Gegner, jeder markiert
const zig = (n, mark) => Array.from({ length: n }, (_, i) => ({ k: 'dash', at: i * 0.32, to: 'next', range: 6, dist: 6, maxDist: 6.5, dur: 0.16, damage: 9, width: 1.5, through: true, execMark: mark }));
// Totenglocke: drei Glockenschläge
const bells = (r, amt) => [0, 0.5, 1].map((at) => ({ k: 'heal', at, center: 'self', radius: r, amount: amt, cleanse: true }));

export const KITS_W2 = {
  // Fackelhirsch – Unterstützer: stärkt sein Team und hält es hinter einem Feuerwall
  7: {
    A: shot('Glutgeweih', '🔥', 'ember', { damage: 10, range: 9, each: { bleed: { frac: 0.12, dur: 3 }, debuff: { kind: 'out', mul: 0.95, dur: 1 } }, desc: 'Glutschuss, der 3 s nachbrennt; das Ziel macht kurz 5 % weniger Schaden.' }),
    Q: pat('Glutsegen', '✨', 'none', 9, [{ k: 'empower', at: 0.05, range: 7, n: 3, mul: 1.12, status: ['burn', 1], targets: 1 }],
      { castRange: 6, desc: 'Ein Verbündeter (sonst du) macht mit den nächsten drei Treffern 12 % mehr Schaden und setzt in Brand.' }),
    W: pat('Hirschsprung', '🦌', 'dir', 9, [{ k: 'dash', at: 0.4, dist: 5, dur: 0.3, trail: { r: 0.9, dur: 3, allySpeed: { mul: 1.2, dur: 0.4 }, fx: 'emberpath' } }],
      { ai: 'dodge', indicator: line(5, 1.4), desc: 'Lädt kurz auf und springt 5 m; dahinter bleibt eine Glutbahn, auf der Verbündete schneller laufen.' }),
    E: pat('Flammenschild', '🛡️', 'none', 10, [{ k: 'allyBuff', at: 0.05, r: 4, self: true, max: 3, split: 0.18, shieldDur: 3, shieldFx: { burn: 1 } }],
      { ai: 'guard', indicator: circ(4), desc: 'Ein Schild (zusammen 18 % deiner Leben) für dich und bis zu zwei Verbündete; Nahkämpfer, die sie treffen, verbrennen.' }),
    R: pat('Waldbrandbogen', '🔥', 'dir', 16, [{ k: 'zone', at: 0.1, center: 'self', radius: 5, dur: 2, allyGuard: 0.8, fx: 'firewall',
      store: { frac: 0.5, min: 15, cap: 45, len: 7, width: 4.5, status: ['burn', 2] } }],
      { indicator: line(7, 4.5), desc: 'Feuerwall: 2 s lang nimmt dein Team 20 % weniger Schaden; dann rollt er als Feuerwelle nach vorn (stärker, je mehr er abgefangen hat).' }),
  },
  // Tidenkrake – Kontrolle: hält mit Tentakeln fest, zieht zusammen, schleudert auseinander
  14: {
    A: melee('Tentakelpeitsche', '🐙', 'water', { cd: 0.6, damage: 13, range: 2.6, proc: { every: 1, bounce: { n: 1, r: 3, mul: 0.4 } }, desc: 'Peitschenhieb, der auch einen zweiten nahen Gegner trifft (40 %).' }),
    Q: pat('Saugnapfgriff', '🦑', 'dir', 7, [{ k: 'strike', at: 0.1, range: 3.4, damage: 15, status: ['slow', 1.5], statusChance: 1, rehit: { window: 3, root: 0.5 }, fx: 'water' }],
      { indicator: line(3.4), desc: 'Verlangsamt; triffst du das Ziel innerhalb von 3 s erneut, wird es festgehalten.' }),
    W: dodge('Tintenrolle', '💧', { cd: 7, distance: 2.5, cleanse: true, desc: 'Rollt 2,5 m und wird dabei eine Verlangsamung los.' }),
    E: pat('Wassersog', '🌀', 'point', 9, [{ k: 'zone', at: 0.15, center: 'point', radius: 3, dur: 0.45, pullSpeed: 2.8, fx: 'current' }, { k: 'area', at: 0.15, center: 'point', radius: 3, damage: 6 }],
      { castRange: 6.5, indicator: pt(6.5, 3), desc: 'Zieht alle Gegner im Kreis ein Stück zur Mitte.' }),
    R: pat('Krakenflut', '🌊', 'point', 15, [{ k: 'area', at: 1.2, center: 'point', radius: 4, damage: 36, kb: 12, warn: true, fx: 'geyser' }, { k: 'area', at: 1.2, center: 'point', radius: 1.5, damage: 9 }],
      { castRange: 7, indicator: pt(7, 4), desc: 'Acht Wasserarme brechen aus dem Boden und schleudern alle Gegner nach außen; in der Mitte mehr Schaden.' }),
  },
  // Kaktusklaue – Assassine: springt an, spickt mit Dornen, sticht aus der Nähe
  27: {
    A: melee('Dornenkralle', '🌵', 'kick', { cd: 0.55, damage: 12, range: 2.2, each: { moved: { d: 3, mul: 1.16 }, bleed: { frac: 0.1, dur: 2 } }, desc: 'Nach 3 m Laufen oder einem Sprung 16 % stärker; Dornen bleiben stecken.' }),
    Q: pat('Stachelsalve', '🌵', 'dir', 7, [{ k: 'proj', at: 0.1, n: 1, spread: 0, speed: 13, range: 7.5, radius: 0.38, damage: 15, fx: 'thorn', proc: { split: { n: 2, mul: 0.3, spread: 0.6, speed: 12, range: 4, status: ['gust', 1] } } }],
      { indicator: line(7.5), desc: 'Ein Stachel; beim Treffer fliegen zwei Seitenstacheln weiter, die verlangsamen.' }),
    W: pat('Stachelhatz', '💨', 'dir', 8, [{ k: 'dash', at: 0, dist: 2, dur: 0.15, damage: 4.5, width: 1.3, through: true }],
      { recast: { window: 4 }, recastSteps: [{ k: 'dash', at: 0, dist: 2, dur: 0.15, damage: 4.5, width: 1.3, through: true }], indicator: line(2, 1.3), desc: 'Zwei kurze Sprints innerhalb von 4 s; durchquerte Gegner nehmen Schaden.' }),
    E: pat('Nahstich', '🗡️', 'dir', 7, [{ k: 'strike', at: 0.1, range: 2.6, damage: 15, nearMul: { r: 2, mul: 1.35 }, debuff: { kind: 'in', mul: 1.08, dur: 2 }, fx: 'kick' }],
      { indicator: line(2.6), desc: 'Stich; aus der Nähe 35 % mehr Schaden, das Ziel nimmt danach 2 s lang 8 % mehr Schaden.' }),
    R: pat('Kaktuskarussell', '🌵', 'dir', 14, [{ k: 'dash', at: 0, to: 'behind', range: 7, dist: 7, dur: 0.25, then: [{ k: 'strike', range: 2.8, damage: 28.5, fx: 'kick' }, ...rings(3)] }],
      { indicator: line(7), desc: 'Springt hinter einen Gegner und schlägt zu; danach drei Dornenringe, die verlangsamen.' }),
  },
  // Wolkenbär – Kombo-Tank: fängt weich ab, kontert, hält unter seiner Wolke fest
  38: {
    A: melee('Polsterpranke', '🐾', 'punch', { cd: 0.75, damage: 15, range: 2.3, windup: 0.14, each: { onHurt: { mul: 1.22, dur: 1, depot: true } }, desc: 'Direkt nach einem erlittenen Treffer 22 % stärker – während Kumuluspolster immer.' }),
    Q: pat('Donnerstoß', '⚡', 'none', 8, [{ k: 'area', at: 0.15, center: 'self', radius: 2.6, damage: 15, kb: 5, fx: 'gale', zoneTag: 'cloud', zoneStatus: ['stun', 0.6] }],
      { indicator: circ(2.6), desc: 'Stößt Gegner um dich weg; unter deiner Gewitterwolke werden sie stattdessen betäubt.' }),
    W: pat('Wolkenritt', '☁️', 'dir', 9, [{ k: 'shield', at: 0, amount: 0.06, dur: 2 }, { k: 'dash', at: 0, dist: 3.5, dur: 0.3, then: [{ k: 'area', center: 'self', radius: 1.8, damage: 7.5, kb: 3, fx: 'gale' }] }],
      { indicator: line(3.5, 1.4), desc: 'Sprint mit kleinem Schild; am Ende grollt ein kleiner Donnerstoß.' }),
    E: pat('Kumuluspolster', '☁️', 'none', 11, [{ k: 'depot', at: 0, dur: 3, frac: 0.2, spread: 3, shave: 0.05 }],
      { ai: 'guard', desc: '3 s lang wird ein Fünftel des Schadens abgefedert und erst langsam abgezogen; deine Treffer bauen den Rest ab.' }),
    R: pat('Gewitterwolke', '🌩️', 'dir', 15, [{ k: 'zone', at: 0.2, center: 'front', dist: 1.5, radius: 2.2, dur: 5, drift: 3, driftT: 2, tag: 'cloud', fx: 'stormcloud', pulse: { every: 0.7, n: 4, damage: 6.75, status: ['grounded', 2] } }],
      { indicator: line(7.5, 4.4), desc: 'Ein Wolkenband zieht 6 m nach vorn und blitzt viermal; Getroffene können 2 s nicht sprinten. Die Wolke bleibt danach stehen.' }),
  },
  // Obsidianbock – Schütze: Glashorn durchbohrt Reihen von Gegnern
  46: {
    A: shot('Obsidiansplitter', '🪨', 'glass', { damage: 12, each: { pen: 0.12 }, proc: { every: 3, behind: { len: 3, width: 1.2, mul: 0.3 } }, desc: 'Durchschlägt 12 % der Abwehr; jeder 3. Treffer splittert auf einen Gegner dahinter.' }),
    Q: pat('Glaslanze', '🗡️', 'dir', 7, [{ k: 'rect', at: 0.2, len: 8, width: 1, damage: 15, falloff: 0.15, bleed: { dmg: 3, dur: 2 }, fx: 'beam' }],
      { indicator: line(8, 1), desc: 'Durchbohrt alle Gegner in einer Linie (jeder weitere etwas weniger); Getroffene bluten.' }),
    W: pat('Glasrückzug', '💨', 'dir', 8, [{ k: 'zone', at: 0, center: 'self', radius: 1.3, dur: 2, status: ['gust', 0.3], fx: 'glass' }, { k: 'dash', at: 0, to: 'away', dist: 3, dur: 0.12, invuln: true }],
      { ai: 'dodge', indicator: line(3), desc: 'Springt 3 m weg vom letzten Angreifer; am Startpunkt bleiben Glasscherben, die verlangsamen.' }),
    E: pat('Splittermine', '💥', 'point', 8, [{ k: 'area', at: 0.6, center: 'point', radius: 2.2, damage: 9, warn: true, fx: 'crystalburst' }, { k: 'area', at: 0.6, center: 'point', radius: 1, damage: 18, status: ['gust', 1], statusChance: 1 }],
      { castRange: 7.5, indicator: pt(7.5, 2.2), desc: 'Explodiert nach kurzer Zeit: in der Mitte stark und verlangsamend, am Rand schwächer.' }),
    R: pat('Obsidianspeer', '🗡️', 'dir', 15, [{ k: 'proj', at: 1.5, n: 1, spread: 0, speed: 22, range: 13, radius: 0.55, damage: 45, fx: 'glass', warnLine: true, len: 13, width: 1.1,
      proc: { split: { n: 5, mul: 0.4, spread: 0.3, speed: 14, range: 5, fx: 'glass', cap: 2 } } }],
      { indicator: line(13, 1.1), desc: '1,5 s Aufladen, dann ein riesiger Glasspeer gegen das erste Ziel; er zerspringt in fünf Splitter.' }),
  },
  // Grabglöckchen – Unterstützer: Klang schwächt Gegner und heilt Verbündete
  54: {
    A: shot('Grabklang', '🔔', 'soul', { damage: 10, range: 9, each: { duel: { dur: 4, heal: 0.03 } }, desc: 'Der erste Treffer markiert; der zweite auf dasselbe Ziel heilt dich um 3 %.' }),
    Q: pat('Schwächeläuten', '🔔', 'dir', 7, [{ k: 'strike', at: 0.1, range: 7, damage: 6, debuff: { kind: 'out', mul: 0.88, dur: 3 }, fx: 'soul' }],
      { indicator: line(7), desc: 'Ein Gegner macht 3 s lang 12 % weniger Schaden.' }),
    W: pat('Geisterpendel', '👻', 'point', 9, [{ k: 'dash', at: 0, to: 'point', dist: 4, maxDist: 4, dur: 0.25, returnAfter: 3 }],
      { ai: 'dodge', castRange: 4, indicator: pt(4, 0.8), desc: 'Schwebt 4 m weit und nach 3 s von selbst zurück.' }),
    E: pat('Heilklang', '💚', 'point', 10, [{ k: 'heal', at: 0.1, center: 'point', radius: 2.5, amount: 0.07 }],
      { ai: 'heal', ally: true, castRange: 7, indicator: pt(7, 2.5), desc: 'Heilt alle Verbündeten im Kreis um 7 % ihrer Leben.' }),
    R: pat('Totenglocke', '🔔', 'none', 16, bells(6, 0.067),
      { ai: 'heal', ally: true, indicator: circ(6), desc: 'Drei Glockenschläge heilen Verbündete in 6 m um zusammen 20 % und lösen Verlangsamungen.' }),
  },
  // Blitzhörnchen – Assassine: wird immer schneller, springt im Zickzack
  61: {
    A: melee('Blitzschweif', '⚡', 'kick', { cd: 0.5, damage: 11, range: 2.1, each: { speedSelf: { mul: 1.02, dur: 2, stack: true, cap: 1.1 } }, desc: 'Jeder Treffer macht dich 2 % schneller (bis 10 %).' }),
    Q: pat('Funkenbiss', '🦷', 'dir', 6, [{ k: 'strike', at: 0.1, range: 2.8, damage: 16.5, afterDash: { window: 1.2, mul: 1.2 }, fx: 'zap' }],
      { indicator: line(2.8), desc: 'Biss; direkt nach einem Sprint 20 % stärker.' }),
    W: pat('Stromflitzer', '💨', 'none', 9, [{ k: 'buff', at: 0, dur: 3, speed: 1.35, endOnA: 1 }],
      { ai: 'dodge', desc: '3 s lang 35 % schneller; endet beim nächsten Grundangriff.' }),
    E: pat('Doppelschock', '⚡', 'dir', 8, [{ k: 'strike', at: 0.05, range: 3, damage: 15, fx: 'zap' }],
      { recast: { window: 3 }, recastSteps: [{ k: 'strike', at: 0.05, range: 3, damage: 8.25, fx: 'zap' }], indicator: line(3), desc: 'Schock; innerhalb von 3 s nochmal drücken für einen Folgeschlag.' }),
    R: pat('Zickzack-Donner', '⚡', 'dir', 14, zig(4, { dur: 5, below: 0.18, frac: 0.15 }),
      { indicator: line(6, 1.5), desc: 'Springt zwischen bis zu vier Gegnern hin und her und markiert sie; wer unter 18 % Leben fällt, wird vom Blitz getroffen.' }),
  },
  // Rauchlindwurm – Kontrolle: glühender Rauch, Fesseln, Rauchmauer
  77: {
    A: shot('Rauchbiss', '💨', 'smoke', { damage: 11, range: 8, each: { stackStatus: { n: 3, status: ['gust', 1], debuff: { kind: 'in', mul: 1.06, dur: 3, own: true } } }, desc: 'Drei Treffer auf dasselbe Ziel: es nimmt 3 s lang 6 % mehr Schaden von dir und wird kurz langsamer.' }),
    Q: pat('Rauchschwade', '💨', 'dir', 8, [{ k: 'cone', at: 0.15, len: 4.5, half: 0.5, damage: 9, status: ['lag', 2.5], statusChance: 1, fx: 'smoke' }],
      { indicator: { shape: 'cone', len: 4.5, half: 0.5 }, desc: 'Glühender Rauchkegel: Getroffene greifen 2,5 s lang 25 % langsamer an.' }),
    W: pat('Nebelversatz', '🌫️', 'point', 9, [{ k: 'zone', at: 0, center: 'self', radius: 1.3, dur: 2, status: ['gust', 0.3], fx: 'smoke' }, { k: 'dash', at: 0.5, to: 'point', dist: 4, maxDist: 4, dur: 0.08 }],
      { ai: 'dodge', castRange: 4, indicator: pt(4, 0.8), desc: 'Nach 0,5 s versetzt du dich 4 m weit; am Startpunkt bleibt eine Rauchwolke.' }),
    E: pat('Rauchfessel', '⛓️', 'dir', 10, [{ k: 'tether', at: 0.1, range: 7, r: 4, n: 2, dur: 2, snapR: 4, root: 0.5, dps: 1.5 }],
      { indicator: line(7), desc: 'Bindet zwei nahe Gegner 2 s aneinander; reißen sie sich auseinander, werden beide festgehalten.' }),
    R: pat('Lindwurmnebel', '🌫️', 'dir', 16, [{ k: 'barrier', at: 0.2, dist: 3.5, width: 6, dur: 4, solid: true, solidR: 0.6, r: 1.2, dps: 3.75, status: ['slow', 0.3], fx: 'smoke', wallFx: 'smokewall' }],
      { indicator: line(3.5, 6), desc: 'Eine 6 m lange Rauchmauer für 4 s, um die Gegner herumlaufen müssen; direkt daran nehmen sie Schaden und sind langsamer.' }),
  },
  // Gletscherbär – Tank: einfach, robust, holt sich Leben zurück
  82: {
    A: melee('Eispranke', '🐾', 'punch', { cd: 0.75, damage: 15, range: 2.3, windup: 0.14, proc: { every: 3, healMissing: { below: 0.3, frac: 0.05 } }, desc: 'Unter 30 % Leben heilt jeder 3. Treffer 5 % deiner fehlenden Leben.' }),
    Q: pat('Frostprankenhieb', '❄️', 'dir', 7, [{ k: 'cone', at: 0.15, len: 3.2, half: 0.75, damage: 16.5, edgeMul: 0.64, fx: 'frost' }],
      { indicator: { shape: 'cone', len: 3.2, half: 0.75 }, desc: 'Breiter Prankenhieb: nah stark, am Rand schwächer.' }),
    W: pat('Bärenansturm', '💨', 'none', 9, [{ k: 'buff', at: 0, dur: 1.5, speed: 1.5, noAttack: true }], { ai: 'dodge', desc: '1,5 s lang 50 % schneller, solange kein Angriff.' }),
    E: pat('Gletscherhaut', '🛡️', 'none', 10, [{ k: 'shield', at: 0, amount: 0.12, dur: 3 }], { ai: 'guard', desc: '3 s lang ein Schild von 12 % deiner Leben.' }),
    R: pat('Gletscherwalze', '❄️', 'dir', 14, [{ k: 'rewind', at: 0, window: 4, frac: 0.35, cap: 0.25 }, { k: 'dash', at: 0.05, dist: 5, dur: 0.4, damage: 15, width: 1.8, kb: 4 }],
      { indicator: line(5, 1.8), desc: 'Pflügt 5 m nach vorn und holt sich 35 % des Lebens zurück, das er in den letzten 4 s verloren hat.' }),
  },
  // Klingenkranich – Schütze: Wurffedern, hohe Tritte, schmaler Tornado
  92: {
    A: shot('Federklinge', '🪶', 'feather', { damage: 12, proc: { every: 3, mul: 1.3 }, desc: 'Jeder 3. Treffer macht 30 % mehr Schaden.' }),
    Q: pat('Bumerangfeder', '🪃', 'dir', 7, [{ k: 'proj', at: 0.1, n: 1, spread: 0, speed: 13, range: 8.5, radius: 0.45, damage: 11.25, ret: true, pierce: true, fx: 'feather' }],
      { indicator: line(8.5), desc: 'Eine Klingenfeder fliegt hinaus und zurück und trifft auf beiden Wegen.' }),
    W: dodge('Kranichsatz', '🕊️', { cd: 7, distance: 3, desc: 'Springt 3 m in eine Richtung.' }),
    E: pat('Trittwirbel', '🦶', 'dir', 8, [{ k: 'cone', at: 0.15, len: 3, half: 1.57, damage: 17.25, fx: 'gale' }],
      { indicator: { shape: 'cone', len: 3, half: 1.57 }, desc: 'Hoher Tritt im Halbkreis.' }),
    R: pat('Kranichtornado', '🌪️', 'dir', 15, [{ k: 'rect', at: 0.2, len: 7, width: 1.4, damage: 22.5, fx: 'gale' }, { k: 'oath', at: 0.2, dur: 6, mul: 1.35, cost: 0.15 }],
      { indicator: line(7, 1.4), desc: 'Schmaler Tornado nach vorn; danach 6 s lang 35 % mehr Schaden – kostet 15 % deiner aktuellen Leben.' }),
  },
};

// ---------- Entwicklungen (Stufe 1–3) ----------
const clone = (o) => JSON.parse(JSON.stringify(o));
const set = (ab, name, desc, extra = {}) => ({ ...clone(ab), name, desc, ...extra });
const step = (ab, i, patch) => { const s = clone(ab.steps); s[i] = { ...s[i], ...patch }; return s; };
const each = (ab, patch) => ({ each: { ...(ab.each || {}), ...patch } });
const proc = (ab, patch) => ({ proc: { ...(ab.proc || {}), ...patch } });
const ren = (ab, name) => set(ab, name, ab.desc);
const renAll = (n) => ({ A: (a) => ren(a, n[0]), Q: (a) => ren(a, n[1]), W: (a) => ren(a, n[2]), E: (a) => ren(a, n[3]), R: (a) => ren(a, n[4]) });

export const EVO_W2 = {
  // Fackelhirsch → Gluthorn → Feuerhirsch → Sonnenhirsch
  7: [
    renAll(['Hornglut', 'Hornsegen', 'Hornsprung', 'Hornschild', 'Glutbogen']),
    {
      A: (a) => set(a, 'Feuergeweih', 'Brennt stärker nach (18 %).', each(a, { bleed: { frac: 0.18, dur: 3 } })),
      Q: (a) => set(a, 'Feuersegen', 'Vier verstärkte Treffer.', { steps: step(a, 0, { n: 4 }) }),
      W: (a) => set(a, 'Feuersprung', 'Die Landung stößt nahe Gegner weg.', { steps: step(a, 0, { then: [{ k: 'area', center: 'self', radius: 1.5, damage: 4, kb: 5, fx: 'gale' }] }) }),
      E: (a) => set(a, 'Feuerschild', 'Schild hält 1 s länger.', { steps: step(a, 0, { shieldDur: 4 }) }),
      R: (a) => set(a, 'Feuerbogen', 'Der Wall steht 2,5 s.', { steps: step(a, 0, { dur: 2.5 }) }),
    },
    {
      A: (a) => set(a, 'Sonnengeweih', 'Jeder 4. Treffer heilt den nächsten verletzten Verbündeten um 3 %.', proc(a, { every: 4, healAlly: 0.03 })),
      Q: (a) => set(a, 'Sonnensegen', 'Stärkt zwei Verbündete, beide werden kurz schneller.', { steps: step(a, 0, { targets: 2, speed: { mul: 1.15, dur: 1.5 } }) }),
      W: (a) => set(a, 'Sonnensprung', 'Die Glutbahn verbrennt Gegner.', { steps: step(a, 0, { trail: { ...a.steps[0].trail, dps: 1.5, status: ['burn', 1], fx: 'firetrail' } }) }),
      E: (a) => set(a, 'Sonnenschild', 'Zerbricht ein Schild, wird der Träger kurz schneller.', { steps: step(a, 0, { shieldFx: { burn: 1, breakSpeed: { mul: 1.2, dur: 1 } } }) }),
      R: (a) => set(a, 'Sonnenbogen', '30 % weniger Schaden; die Feuerwelle hinterlässt brennenden Boden.', { steps: step(a, 0, { allyGuard: 0.7, store: { ...a.steps[0].store, leave: { dur: 3, dps: 3 } } }) }),
    },
  ],
  // Tidenkrake → Strudelkrake → Tiefengreifer → Ozeankraken
  14: [
    renAll(['Strudelpeitsche', 'Strudelgriff', 'Strudelrolle', 'Strudelsog', 'Strudelflut']),
    {
      A: (a) => set(a, 'Tiefenpeitsche', 'Nebenziel 55 %.', proc(a, { bounce: { n: 1, r: 3, mul: 0.55 } })),
      Q: (a) => set(a, 'Tiefengriff', 'Festgehalten 0,8 s.', { steps: step(a, 0, { rehit: { window: 3, root: 0.8 } }) }),
      W: (a) => set(a, 'Tiefenrolle', 'Rollt 3,5 m.', { distance: 3.5, indicator: line(3.5, 1.4) }),
      E: (a) => set(a, 'Tiefensog', 'Größerer Kreis.', { steps: [{ ...a.steps[0], radius: 4 }, { ...a.steps[1], radius: 4 }], indicator: pt(6.5, 4) }),
      R: (a) => set(a, 'Tiefenflut', 'Schleudert weiter.', { steps: step(a, 0, { kb: 18 }) }),
    },
    {
      A: (a) => set(a, 'Ozeanpeitsche', 'Treffer verlangsamen kurz.', proc(a, { status: ['gust', 1] })),
      Q: (a) => set(a, 'Ozeangriff', 'Der Tentakel trifft alle Gegner in einer Linie.', { steps: [{ k: 'rect', at: 0.1, len: 4.5, width: 1.2, damage: 15, status: ['slow', 1.5], statusChance: 1, rehit: { window: 3, root: 0.8 }, fx: 'water' }], indicator: line(4.5) }),
      W: (a) => set(a, 'Ozeanrolle', 'Hinterlässt eine Pfütze, die verlangsamt.', { leave: { r: 1.3, dur: 2, status: ['gust', 0.3], fx: 'current' } }),
      E: (a) => set(a, 'Ozeansog', 'Gegner in der Mitte werden festgehalten.', { steps: [...a.steps, { k: 'area', at: 0.6, center: 'point', radius: 1.2, damage: 0, status: ['root', 0.5] }] }),
      R: (a) => set(a, 'Ozeankraken', 'Danach ziehen die Arme alle wieder zur Mitte.', { steps: [...a.steps, { k: 'zone', at: 2.2, center: 'point', radius: 5.5, dur: 0.6, pullSpeed: 4, fx: 'current' }, { k: 'area', at: 2.8, center: 'point', radius: 2, damage: 9 }] }),
    },
  ],
  // Kaktusklaue → Stachelgecko → Dornenschläger → Kaktusdrache
  27: [
    renAll(['Geckokralle', 'Geckosalve', 'Geckohatz', 'Geckostich', 'Geckokarussell']),
    {
      A: (a) => set(a, 'Schlägerkralle', 'Bonus nach Bewegung 22 %.', each(a, { moved: { d: 3, mul: 1.22 } })),
      Q: (a) => set(a, 'Schlägersalve', 'Vier Seitenstacheln.', { steps: step(a, 0, { proc: { split: { ...a.steps[0].proc.split, n: 4, spread: 0.45 } } }) }),
      W: (a) => set(a, 'Schlägerhatz', 'Sprints 2,8 m weit.', { steps: step(a, 0, { dist: 2.8 }), recastSteps: [{ ...a.recastSteps[0], dist: 2.8 }], indicator: line(2.8, 1.3) }),
      E: (a) => set(a, 'Schlägerstich', 'Aus der Nähe 45 % mehr.', { steps: step(a, 0, { nearMul: { r: 2, mul: 1.45 } }) }),
      R: (a) => set(a, 'Schlägerkarussell', 'Vier Dornenringe.', { steps: step(a, 0, { then: [a.steps[0].then[0], ...rings(4)] }) }),
    },
    {
      A: (a) => set(a, 'Drachenkralle', 'Dornen stapeln bis zu dreimal.', each(a, { bleed: { frac: 0.1, dur: 2, stack: 3 } })),
      Q: (a) => set(a, 'Drachensalve', 'Seitenstacheln durchbohren Gegner.', { steps: step(a, 0, { proc: { split: { ...a.steps[0].proc.split, pierce: true } } }) }),
      W: (a) => set(a, 'Drachenhatz', 'Der zweite Sprint gibt 1 s lang 25 % weniger Schaden.', { recastSteps: [{ ...a.recastSteps[0], afterGuard: { mul: 0.75, dur: 1 } }] }),
      E: (a) => set(a, 'Drachenstich', 'Erledigt er ein Ziel, ist er sofort wieder bereit.', { steps: step(a, 0, { resetWindow: 0.6 }) }),
      R: (a) => set(a, 'Drachenkarussell', 'Stärkerer Schlag; die Ringe ziehen Gegner zu dir.', { steps: step(a, 0, { then: [{ ...a.steps[0].then[0], damage: 36 }, ...rings(4, { pull: 4 })] }) }),
    },
  ],
  // Wolkenbär → Wolkenbrummer → Wetterbär → Gewitterkoloss
  38: [
    renAll(['Brummpranke', 'Brummstoß', 'Brummritt', 'Brummpolster', 'Brummwolke']),
    {
      A: (a) => set(a, 'Wetterpranke', 'Konter-Bonus 28 %.', each(a, { onHurt: { mul: 1.28, dur: 1, depot: true } })),
      Q: (a) => set(a, 'Wetterstoß', 'Größerer Radius.', { steps: step(a, 0, { radius: 3.1 }), indicator: circ(3.1) }),
      W: (a) => set(a, 'Wetterritt', 'Schild 9 %.', { steps: step(a, 0, { amount: 0.09 }) }),
      E: (a) => set(a, 'Wetterpolster', 'Ein Viertel des Schadens wird abgefedert.', { steps: step(a, 0, { frac: 0.25 }) }),
      R: (a) => set(a, 'Wetterwolke', 'Fünf Blitze.', { steps: step(a, 0, { pulse: { ...a.steps[0].pulse, n: 5 } }) }),
    },
    {
      A: (a) => set(a, 'Kolosspranke', 'Konter-Treffer stoßen zurück.', each(a, { onHurt: { mul: 1.28, dur: 1, depot: true, kb: true } })),
      Q: (a) => set(a, 'Kolossstoß', 'Unter der Wolke 1 s betäubt und 50 % mehr Schaden.', { steps: step(a, 0, { zoneStatus: ['stun', 1], zoneMul: 1.5 }) }),
      W: (a) => set(a, 'Kolossritt', 'Zweimal einsetzbar.', { recast: { window: 3 } }),
      E: (a) => set(a, 'Kolosspolster', 'Am Ende ein Schild von 10 % deiner Leben.', { steps: step(a, 0, { endShield: 0.1 }) }),
      R: (a) => set(a, 'Gewitterkoloss', 'Die Wolke folgt dir 4 s; Sprint-Sperre 3 s.', { steps: step(a, 0, { center: 'self', follow: true, drift: 0, driftT: 0, dur: 4, radius: 2.6, pulse: { ...a.steps[0].pulse, status: ['grounded', 3] } }), indicator: circ(2.6) }),
    },
  ],
  // Obsidianbock → Obsidhorn → Klingenbock → Obsidianfürst
  46: [
    renAll(['Hornsplitter', 'Hornlanze', 'Hornrückzug', 'Hornmine', 'Hornspeer']),
    {
      A: (a) => set(a, 'Klingensplitter', 'Durchschlägt 18 %.', each(a, { pen: 0.18 })),
      Q: (a) => set(a, 'Klingenlanze', '10 m lang.', { steps: step(a, 0, { len: 10 }), indicator: line(10, 1) }),
      W: (a) => set(a, 'Klingenrückzug', 'Springt 4 m.', { steps: step(a, 1, { dist: 4 }), indicator: line(4) }),
      E: (a) => set(a, 'Klingenmine', 'Zwei Minen nacheinander.', { steps: [...a.steps, { ...a.steps[0], at: 1.2, offset: 1.6 }, { ...a.steps[1], at: 1.2, offset: 1.6 }] }),
      R: (a) => set(a, 'Klingenspeer', 'Lädt schneller auf (1,2 s).', { steps: step(a, 0, { at: 1.2 }) }),
    },
    {
      A: (a) => set(a, 'Fürstensplitter', 'Splitter schon jeden 2. Treffer.', proc(a, { every: 2 })),
      Q: (a) => set(a, 'Fürstenlanze', 'Am Ende bleibt 2 s eine Glaswand, die Geschosse blockt.', { steps: step(a, 0, { endWall: { dur: 2, width: 3 } }) }),
      W: (a) => set(a, 'Fürstenrückzug', 'Der nächste Treffer danach macht 40 % mehr Schaden.', { steps: step(a, 1, { nextHit: 1.4 }) }),
      E: (a) => set(a, 'Fürstenmine', 'Die Mitte hält fest.', { steps: a.steps.map((s, i) => (i % 2 ? { ...s, status: ['root', 0.5] } : s)) }),
      R: (a) => set(a, 'Fürstenspeer', 'Durchbohrt bis zu drei Gegner; die Splitter verlangsamen.', { steps: step(a, 0, { pierceN: 2, proc: { split: { ...a.steps[0].proc.split, status: ['slow', 1] } } }) }),
    },
  ],
  // Grabglöckchen → Grabklang → Geisterglocke → Seelengeläut
  54: [
    renAll(['Hallklang', 'Hallläuten', 'Hallpendel', 'Hallheilung', 'Hallglocke']),
    {
      A: (a) => set(a, 'Geisterklang', 'Heilt 4 %.', each(a, { duel: { dur: 4, heal: 0.04 } })),
      Q: (a) => set(a, 'Geisterläuten', '15 % weniger Schaden.', { steps: step(a, 0, { debuff: { kind: 'out', mul: 0.85, dur: 3 } }) }),
      W: (a) => set(a, 'Geisterschaukel', 'Bei der Rückkehr heilst du dich um 3 %.', { steps: step(a, 0, { retHeal: 0.03 }) }),
      E: (a) => set(a, 'Geisterheilung', 'Größerer Kreis.', { steps: step(a, 0, { radius: 3.5 }), indicator: pt(7, 3.5) }),
      R: (a) => set(a, 'Geisterglocke', 'Reicht 7 m weit.', { steps: bells(7, 0.067), indicator: circ(7) }),
    },
    {
      A: (a) => set(a, 'Seelenklang', 'Der zweite Treffer heilt auch den nächsten Verbündeten.', each(a, { duel: { dur: 4, heal: 0.04, ally: true } })),
      Q: (a) => set(a, 'Seelenläuten', 'Schwächt auch Gegner um das Ziel.', { steps: step(a, 0, { debuffSplash: 3 }) }),
      W: (a) => set(a, 'Seelenpendel', 'Gegner auf der Strecke werden verlangsamt.', { steps: step(a, 0, { trail: { r: 0.9, dur: 1.5, status: ['gust', 1], fx: 'mistzone' } }) }),
      E: (a) => set(a, 'Seelenheilung', 'Stark verletzte Verbündete bekommen das Doppelte.', { steps: [...a.steps, { k: 'heal', at: 0.1, center: 'point', radius: a.steps[0].radius, amount: 0.07, below: 0.3 }] }),
      R: (a) => set(a, 'Seelengeläut', 'Der letzte Ring betäubt Gegner am Außenrand.', { steps: [...a.steps, { k: 'area', at: 1, center: 'self', radius: 7, band: 1.4, damage: 0, status: ['stun', 0.8], fx: 'soulpull' }] }),
    },
  ],
  // Blitzhörnchen → Funkenhörnchen → Voltgleiter → Blitzsäbler
  61: [
    renAll(['Funkenschweif', 'Funkenschnapp', 'Funkenflitzer', 'Funkenschock', 'Funkendonner']),
    {
      A: (a) => set(a, 'Voltschweif', 'Bis 14 % schneller.', each(a, { speedSelf: { mul: 1.02, dur: 2, stack: true, cap: 1.14 } })),
      Q: (a) => set(a, 'Voltbiss', 'Nach einem Sprint 30 % stärker.', { steps: step(a, 0, { afterDash: { window: 1.2, mul: 1.3 } }) }),
      W: (a) => set(a, 'Voltgleiten', 'Endet erst beim zweiten Grundangriff.', { steps: step(a, 0, { endOnA: 2 }) }),
      E: (a) => set(a, 'Voltschock', 'Stärkerer Folgeschlag (70 %).', { recastSteps: [{ ...a.recastSteps[0], damage: 10.5 }] }),
      R: (a) => set(a, 'Voltdonner', 'Fünf Sprünge.', { steps: zig(5, a.steps[0].execMark) }),
    },
    {
      A: (a) => set(a, 'Säbelschweif', 'Bei vollem Tempo springt jeder Treffer auf einen zweiten Gegner.', each(a, { capBounce: { r: 3.5, mul: 0.3 } })),
      Q: (a) => set(a, 'Säbelbiss', 'Beißt zweimal und verlangsamt.', { steps: step(a, 0, { hits: 2, gap: 0.25, muls: [1, 0.5], also: ['slow', 1] }) }),
      W: (a) => set(a, 'Säbelflitzer', 'Hinterlässt eine Funkenspur.', { steps: step(a, 0, { sparkTrail: 3 }) }),
      E: (a) => set(a, 'Säbelschock', 'Der Folgeschlag betäubt kurz.', { recastSteps: [{ ...a.recastSteps[0], status: ['stun', 0.4], statusChance: 1 }] }),
      R: (a) => set(a, 'Blitzsäbler', 'Blitz schon unter 25 %; trifft er, ist die Ultimate 3 s schneller bereit.', { steps: zig(5, { dur: 5, below: 0.25, frac: 0.15, cdr: 3 }) }),
    },
  ],
  // Rauchlindwurm → Aschenlindwurm → Nebellindwurm → Rauchkaiser
  77: [
    renAll(['Aschebiss', 'Ascheschwade', 'Ascheversatz', 'Aschefessel', 'Aschenebel']),
    {
      A: (a) => set(a, 'Nebelbiss', 'Wirkt schon nach zwei Treffern.', each(a, { stackStatus: { ...a.each.stackStatus, n: 2 } })),
      Q: (a) => set(a, 'Nebelschwade', 'Breiterer Kegel.', { steps: step(a, 0, { half: 0.7 }), indicator: { shape: 'cone', len: 4.5, half: 0.7 } }),
      W: (a) => set(a, 'Nebelsprung', 'Versetzt dich 5 m weit.', { steps: step(a, 1, { dist: 5, maxDist: 5 }), castRange: 5, indicator: pt(5, 0.8) }),
      E: (a) => set(a, 'Nebelfessel', 'Hält 3 s.', { steps: step(a, 0, { dur: 3 }) }),
      R: (a) => set(a, 'Nebelmauer', '8 m lang.', { steps: step(a, 0, { width: 8 }), indicator: line(3.5, 8) }),
    },
    {
      A: (a) => set(a, 'Kaiserbiss', '10 % mehr Schaden von dir.', each(a, { stackStatus: { ...a.each.stackStatus, debuff: { kind: 'in', mul: 1.1, dur: 3, own: true } } })),
      Q: (a) => set(a, 'Kaiserschwade', 'Getroffene machen zusätzlich 10 % weniger Schaden.', { steps: step(a, 0, { debuff: { kind: 'out', mul: 0.9, dur: 2 } }) }),
      W: (a) => set(a, 'Kaiserversatz', 'Keine Vorwarnung mehr.', { steps: step(a, 1, { at: 0.05 }) }),
      E: (a) => set(a, 'Kaiserfessel', 'Bindet drei Gegner.', { steps: step(a, 0, { n: 3 }) }),
      R: (a) => set(a, 'Rauchkaiser', 'Die Mauer ist ein Halbkreis und hält 5 s.', { steps: step(a, 0, { arc: true, dur: 5 }) }),
    },
  ],
  // Gletscherbär → Gletscherpranke → Eisbastion → Permafrosttitan
  82: [
    renAll(['Prankenschlag', 'Prankenhieb', 'Prankenansturm', 'Prankenhaut', 'Prankenwalze']),
    {
      A: (a) => set(a, 'Bastionspranke', 'Heilt schon unter 40 % Leben.', proc(a, { healMissing: { below: 0.4, frac: 0.05 } })),
      Q: (a) => set(a, 'Bastionshieb', 'Getroffene werden langsamer.', { steps: step(a, 0, { status: ['gust', 1], statusChance: 1 }) }),
      W: (a) => set(a, 'Bastionsansturm', 'Immun gegen Verlangsamung, solange er läuft.', { steps: step(a, 0, { frostres: true }) }),
      E: (a) => set(a, 'Bastionshaut', 'Schild 15 %.', { steps: step(a, 0, { amount: 0.15 }) }),
      R: (a) => set(a, 'Bastionswalze', 'Pflügt 6 m und schiebt Gegner mit.', { steps: step(a, 1, { dist: 6, carry: true, carryMax: 2, kb: 0 }), indicator: line(6, 1.8) }),
    },
    {
      A: (a) => set(a, 'Titanpranke', 'Jeder Treffer gegen dich macht deinen nächsten 10 % stärker.', { each: { onHurt: { mul: 1.1, dur: 3 } } }),
      Q: (a) => set(a, 'Titanhieb', 'Am Kegelrand wächst kurz eine Eiswand.', { steps: [...a.steps, { k: 'barrier', at: 0.2, dist: 3.2, width: 3, dur: 2, r: 0.9, status: ['gust', 0.3], fx: 'frostfield' }] }),
      W: (a) => set(a, 'Titanansturm', 'Endet mit einem Stampfer.', { steps: [...a.steps, { k: 'area', at: 1.5, center: 'self', radius: 2, damage: 9, fx: 'quake' }] }),
      E: (a) => set(a, 'Titanhaut', 'Zerbricht der Schild, friert er nahe Gegner ein.', { steps: step(a, 0, { onBreak: { r: 2, damage: 3, status: ['freeze', 0.5] } }) }),
      R: (a) => set(a, 'Permafrostwalze', 'Holt 50 % zurück; die Spur bleibt als Eisboden.', { steps: [{ ...a.steps[0], frac: 0.5 }, { ...a.steps[1], trail: { r: 0.9, dur: 3, status: ['gust', 0.3], fx: 'frostfield' } }] }),
    },
  ],
  // Klingenkranich → Säbelkranich → Schwertkranich → Himmelsklingenmeister
  92: [
    renAll(['Säbelfeder', 'Säbelbumerang', 'Säbelsatz', 'Säbelwirbel', 'Säbeltornado']),
    {
      A: (a) => set(a, 'Schwertfeder', 'Jeder 3. Treffer 40 % stärker.', proc(a, { mul: 1.4 })),
      Q: (a) => set(a, 'Schwertbumerang', 'Fliegt 2 m weiter.', { steps: step(a, 0, { range: 10.5 }), indicator: line(10.5) }),
      W: (a) => set(a, 'Schwertsatz', 'Springt 4 m.', { distance: 4, indicator: line(4, 1.4) }),
      E: (a) => set(a, 'Schwertwirbel', 'Stößt Getroffene zurück.', { steps: step(a, 0, { kb: 4 }) }),
      R: (a) => set(a, 'Schwerttornado', 'Tornado 9 m lang.', { steps: step(a, 0, { len: 9 }), indicator: line(9, 1.4) }),
    },
    {
      A: (a) => set(a, 'Himmelsfeder', 'Der starke Treffer springt auf einen zweiten Gegner.', proc(a, { bounce: { n: 1, r: 4, mul: 0.5 } })),
      Q: (a) => set(a, 'Himmelsbumerang', 'Zwei Federn im Winkel.', { steps: step(a, 0, { n: 2, spread: 0.35 }) }),
      W: (a) => set(a, 'Himmelssatz', 'Zweimal einsetzbar.', { recast: { window: 3 } }),
      E: (a) => set(a, 'Himmelswirbel', 'Ganzer Kreis.', { steps: step(a, 0, { half: Math.PI }), indicator: { shape: 'circle', radius: 3 } }),
      R: (a) => set(a, 'Himmelstornado', 'Der Tornado bleibt stehen und zieht Gegner hinein; kostet kein Leben mehr.', { steps: [a.steps[0], { ...a.steps[1], cost: 0 }, { k: 'zone', at: 0.4, center: 'front', dist: 5.5, radius: 2, dur: 2, pullSpeed: 2.5, dps: 3, fx: 'windwall' }] }),
    },
  ],
};

// Platzhalter-Figuren bis zu deinen 3D-Modellen: eigene Körperbauten (bodies.js) + eigene Farben
export const LOOKS_W2 = {
  7: { plan: 'quad', variant: 'deer', bodyId: 'firedeer', body: '#c0602a', belly: '#f4c890', dark: '#6a2a10', accent: '#ff8a1f', extra: '#ffd23f', eye: '#1a0c06', iris: '#ffb02a', glow: '#ff7a1f' },
  14: { plan: 'ghost', bodyId: 'octopus', body: '#8a5ad8', belly: '#c8b0f0', dark: '#4a2a8a', accent: '#4cc3ff', extra: '#a8e8ff', eye: '#141a2a', iris: '#3ab0ff', glow: '#4cc3ff' },
  27: { plan: 'quad', variant: 'lizard', bodyId: 'gecko', body: '#5a8a3a', belly: '#e8e0a0', dark: '#2a4a1a', accent: '#f0e6b0', extra: '#e03a3a', eye: '#1a1408', iris: '#ffcf3a' },
  38: { plan: 'quad', bodyId: 'cloudbear', body: '#d8dcef', belly: '#ffffff', dark: '#8a90b8', accent: '#ffe34d', extra: '#b8bcd8', eye: '#1a1a2a', iris: '#3a6ad8', glow: '#ffe34d' },
  46: { plan: 'quad', variant: 'deer', bodyId: 'goat', body: '#6a4a3a', belly: '#d8c098', dark: '#2a1a14', accent: '#4a3028', extra: '#c8a8ff', eye: '#120a14', iris: '#c8a8ff', glow: '#a87aff' },
  54: { plan: 'ghost', bodyId: 'bell', body: '#b08040', belly: '#e8c070', dark: '#4a2e14', accent: '#4ae8e0', extra: '#8a4ac8', eye: '#0a2a2a', iris: '#4ae8e0', glow: '#4ae8e0' },
  61: { plan: 'quad', variant: 'fox', bodyId: 'squirrel', body: '#f0c030', belly: '#fff0c0', dark: '#3a2a10', accent: '#ffe34d', extra: '#ffffff', eye: '#1a1408', iris: '#3a7ad8', glow: '#ffe34d' },
  77: { plan: 'quad', variant: 'dragon', bodyId: 'smokewyrm', body: '#5a4e56', belly: '#9a8e96', dark: '#1e1a20', accent: '#ff8a3a', extra: '#8a8090', eye: '#120c0a', iris: '#ff8a2a', glow: '#ff6a2a' },
  82: { plan: 'quad', bodyId: 'icebear', body: '#f4f8ff', belly: '#ffffff', dark: '#5a7aa0', accent: '#6ab8ff', extra: '#c8ecff', eye: '#16202c', iris: '#2a6ad8', glow: '#8fdcff' },
  92: { plan: 'bird', bodyId: 'crane', body: '#e8e4e8', belly: '#ffffff', dark: '#3a3a48', accent: '#d83a3a', extra: '#b8b0b8', eye: '#1a1010', iris: '#d83a3a' },
};

export const W2_IDS = [7, 14, 27, 38, 46, 54, 61, 77, 82, 92];
