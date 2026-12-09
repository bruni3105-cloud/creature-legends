// Welle 3 (freigegeben am 09.12.2026): 10 neue Kreaturen.
// Attacken und Entwicklungen aus deiner Attackenbibliothek (Projekt: welle3-attacken.md).
// Schaden auf 100 Leben ausgelegt (im Spiel × 5); 100 % Fähigkeitsschaden ≈ 15.

const shot = (name, icon, fx, o = {}) => ({ name, icon, type: 'projectile', aim: 'auto', cd: 0.45, damage: 12, speed: 9.5, range: 10.5, radius: 0.35, statusChance: 0.25, fx, ...o,
  indicator: { shape: 'line', len: o.range || 10.5 } });
const melee = (name, icon, fx, o = {}) => ({ name, icon, type: 'melee', aim: 'auto', cd: 0.6, damage: 14, range: 2.2, windup: 0.1, statusChance: 0.25, fx, ...o,
  indicator: { shape: 'line', len: o.range || 2.2, width: 1.2 } });
const pat = (name, icon, aim, cd, steps, o = {}) => ({ name, icon, type: 'pattern', aim, cd, steps, ai: 'attack', ...o });
const line = (len, width = 1.2) => ({ shape: 'line', len, width });
const pt = (range, radius) => ({ shape: 'point', range, radius });
const circ = (radius) => ({ shape: 'circle', radius });
const cone = (len, half) => ({ shape: 'cone', len, half });

// Vulkorn: Magmaspitzen entlang einer Linie
const spikes = (o = {}) => ({ k: 'points', at: 0.25, angles: [0], n: 6, d0: 1.3, d1: 8, gap: 0.06, radius: 0.95, damage: 19.5, status: ['gust', 1], statusChance: 1, fx: 'magma', ...o });
// Schieferkäfer: kreisende Platten (drei Treffer à 6,5)
const plates = (r = 2.4, dmg = 6.5, n = 3, gap = 0.4) => Array.from({ length: n }, (_, i) => ({ k: 'area', at: i * gap, center: 'self', radius: r, damage: dmg, status: ['gust', 1], statusChance: 1, fx: 'quake' }));
// Eisrobbe: drei Rutscher, mit dem Joystick lenkbar
const slides = (d = 1.5) => [0, 0.2, 0.4].map((at) => ({ k: 'dash', at, dist: d, dur: 0.17, follow: 'move' }));

export const KITS_W3 = {
  // Vulkorn – Tank: stürmt in Gruppen, spießt Reihen auf, hält sein Team im Glutkreis am Leben
  6: {
    A: melee('Magmahorn', '🦏', 'punch', { cd: 0.75, damage: 15, range: 2.4, windup: 0.14, each: { cleave: { r: 2, per: 0.1, max: 0.3 }, bleed: { frac: 0.08, dur: 1 } }, desc: 'Hornstoß: je weiterem Gegner um das Ziel 10 % mehr Schaden (bis 30 %); das Ziel brennt kurz.' }),
    Q: pat('Spießreihe', '🌋', 'dir', 8, [spikes()], { indicator: line(8, 1.5), desc: 'Magmaspitzen brechen auf einer 8-m-Linie auf und verlangsamen.' }),
    W: pat('Glutanlauf', '💨', 'none', 9, [{ k: 'buff', at: 0, dur: 2, speed: 1.25, after: { mul: 0.9, dur: 1 }, kbNext: { dur: 2.2, kb: 7 } }],
      { ai: 'dodge', desc: '2 s lang 25 % schneller (danach kurz langsamer); der erste Treffer stößt zurück.' }),
    E: pat('Schlackeschild', '🛡️', 'none', 10, [{ k: 'shield', at: 0, amount: 0.14, dur: 2, onBreak: { r: 2, damage: 6, status: ['burn', 1], kb: 5 } }],
      { ai: 'guard', desc: '2 s lang ein Schild; zerbricht er, stößt er nahe Gegner weg und verbrennt sie.' }),
    R: pat('Glutfrist', '🔥', 'none', 16, [{ k: 'zone', at: 0.1, center: 'self', radius: 3, dur: 2, fx: 'firewall', mercy: { cd: 25 } }, { k: 'zone', at: 0.1, center: 'self', radius: 3, band: 0.9, dur: 2, dps: 4.5, fx: 'none' }],
      { ai: 'guard', indicator: circ(3), desc: 'Glutkreis für 2 s: Verbündete darin überleben den letzten tödlichen Treffer mit 1 Leben. Gegner am Rand brennen.' }),
  },
  // Tauchling – Schütze: rutscht weg, schießt Wasserstrahlen, spart Schaden für einen Geysir
  16: {
    A: shot('Perlschuss', '🫧', 'water', { damage: 12, each: { flee: 1.1 }, proc: { every: 4, status: ['gust', 1] }, desc: 'Gegen fliehende Ziele 10 % mehr Schaden; jeder 4. Treffer verlangsamt.' }),
    Q: pat('Sprungstrahl', '💧', 'dir', 7, [{ k: 'proj', at: 0.1, n: 1, spread: 0, speed: 14, range: 8.5, radius: 0.4, damage: 16.5, status: ['gust', 1], statusChance: 1, fx: 'water', proc: { behind: { len: 1.8, width: 1.4, mul: 0.5, status: ['gust', 1] } } }],
      { indicator: line(8.5), desc: 'Wasserstrahl, der dahinter noch einmal aufspritzt; beide Getroffenen werden langsamer.' }),
    W: pat('Bauchrutscher', '🐧', 'dir', 8, [{ k: 'dash', at: 0, dist: 3.5, dur: 0.3, guardDur: { mul: 0.8, dur: 0.5 }, trail: { r: 0.8, dur: 2, allySpeed: { mul: 1.15, dur: 0.4 }, fx: 'current' } }],
      { ai: 'dodge', indicator: line(3.5, 1.4), desc: 'Rutscht 3,5 m und ist dabei schwerer zu treffen; die Wasserspur macht Verbündete schneller.' }),
    E: pat('Strahlschneise', '🌊', 'dir', 8, [{ k: 'rect', at: 0.15, len: 6, width: 1.2, damage: 15, fx: 'water', leave: { r: 0.7, dur: 2, dps: 3, status: ['gust', 0.3], fx: 'current' } }],
      { indicator: line(6, 1.2), desc: 'Strahl nach vorn; dahinter bleibt 2 s ein Strudelstreifen, der Schaden macht und verlangsamt.' }),
    R: pat('Tiefensprudel', '⛲', 'none', 15, [{ k: 'dmgStore', at: 0, dur: 5, frac: 0.25, min: 18, r: 3, kb: 6 }],
      { castRange: 8, desc: '5 s lang sammelst du ein Viertel deines Fähigkeitsschadens; dann bricht er unter dem nächsten Gegner als Geysir aus.' }),
  },
  // Mooshase – Unterstützer: flinker Heiler, Haken, bremsende Moospolster, holt Freunde zurück
  21: {
    A: melee('Moosbiss', '🐇', 'kick', { cd: 0.55, damage: 12, range: 2.2, each: { lifesteal: 0.1 }, desc: 'Biss, der dich um 10 % des Schadens heilt.' }),
    Q: pat('Moosverband', '🌿', 'none', 8, [{ k: 'healOne', at: 0.05, range: 7, amount: 0.12 }],
      { ai: 'heal', ally: true, castRange: 7, desc: 'Heilt einen Verbündeten (sonst dich) sofort um 12 % seiner Leben.' }),
    W: pat('Hakenschlag', '🐇', 'dir', 7, [{ k: 'dash', at: 0, dist: 2, dur: 0.14, invuln: true, then: [{ k: 'dash', dist: 1, dur: 0.1, rot: 1.4, rotAway: true }] }],
      { ai: 'dodge', indicator: line(2, 1.2), desc: '2 m nach vorn, dann ein Haken 1 m zur Seite.' }),
    E: pat('Moospolster', '🍃', 'point', 9, [{ k: 'zone', at: 0.2, center: 'point', radius: 2.5, dur: 4, onEnter: { status: ['root', 0.4] }, fx: 'spores' }],
      { castRange: 7, indicator: pt(7, 2.5), desc: 'Ein Moospolster für 4 s: wer es betritt, bleibt kurz stecken.' }),
    R: pat('Frühlingserwachen', '🌸', 'none', 16, [{ k: 'revive', at: 0.05, range: 7, dur: 5, frac: 0.2 }],
      { ai: 'heal', ally: true, castRange: 7, desc: 'Markiert einen Verbündeten (oder dich) 5 s: bei tödlichem Schaden steht er mit 20 % Leben wieder auf.' }),
  },
  // Wirbelwicht – Kontrolle: schubst, wirft hoch, tauscht den Platz mit Gegnern
  34: {
    A: shot('Wirbelschlag', '🌀', 'feather', { damage: 11, range: 8.5, proc: { every: 1, bounce: { n: 1, r: 3, mul: 0.25 } }, desc: 'Windstoß, der auch einen nahen zweiten Gegner trifft (25 %).' }),
    Q: pat('Seitenböe', '💨', 'dir', 7, [{ k: 'strike', at: 0.1, range: 7, damage: 13.5, sidePush: 1.3, fx: 'gale' }],
      { indicator: line(7), desc: 'Windstoß, der das Ziel 1,3 m zur Seite schiebt.' }),
    W: pat('Kurvenflug', '🌪️', 'dir', 8, [{ k: 'dash', at: 0, dist: 4, dur: 0.35, curve: 1.6, ghost: true }],
      { ai: 'dodge', indicator: line(4, 1.4), desc: 'Fliegt in einem Bogen bis 4 m – auch um Felsen herum.' }),
    E: pat('Aufwind', '🌪️', 'point', 9, [{ k: 'area', at: 0.55, center: 'point', radius: 1.3, damage: 10.5, status: ['knockup', 0.55], statusChance: 1, warn: true, fx: 'gale' }],
      { castRange: 7, indicator: pt(7, 1.3), desc: 'Nach kurzer Vorwarnung wirft ein Wirbel einen Gegner hoch.' }),
    R: pat('Wirbeltausch', '🌀', 'dir', 14, [{ k: 'swap', at: 0, range: 6, delay: 1, invul: 0.4 }],
      { indicator: line(6), desc: '1 s Wirbel, dann tauschst du den Platz mit einem Gegner in 6 m.' }),
  },
  // Schieferkäfer – Tank: Sägeblatt-Wirbel, harte Front, klappt im Notfall zu
  45: {
    A: melee('Plattenhieb', '🪲', 'punch', { cd: 0.75, damage: 15, range: 2.3, windup: 0.14, each: { vsShield: 1.35 }, proc: { every: 3, shieldSelf: { amount: 0.03, dur: 3 } }, desc: '35 % mehr Schaden an Schilden; jeder 3. Treffer gibt dir einen kleinen Schild.' }),
    Q: pat('Plattensturm', '💿', 'none', 8, plates(), { indicator: circ(2.4), desc: 'Schieferplatten kreisen um dich und verlangsamen.' }),
    W: pat('Panzerjagd', '🪲', 'dir', 8, [{ k: 'hunt', at: 0, range: 8, dur: 3, mul: 1.2, kbNext: { dur: 3, kb: 5 } }],
      { castRange: 8, indicator: line(8), desc: 'Markiert einen Gegner: 3 s lang 20 % schneller, wenn du auf ihn zuläufst; dein nächster Treffer stößt ihn zurück.' }),
    E: pat('Frontpanzer', '🛡️', 'none', 10, [{ k: 'guard', at: 0, dur: 3, mul: 0.6, front: Math.PI / 4, reflect: 0.15 }],
      { ai: 'guard', desc: '3 s lang 40 % weniger Schaden von vorn; Nahkämpfer bekommen etwas zurück.' }),
    R: pat('Schieferbollwerk', '🪨', 'none', 15, [{ k: 'parade', at: 0, dur: 1.5 }, { k: 'area', at: 1.5, center: 'self', radius: 3, damage: 22.5, kb: 7, fx: 'quake' }, { k: 'heal', at: 1.5, center: 'self', radius: 3, amount: 0, guard: { mul: 0.85, dur: 2 } }],
      { ai: 'guard', indicator: circ(3), desc: 'Klappt zu und blockt 1,5 s alle direkten Treffer; dann springen die Platten auf und stoßen Gegner weg.' }),
  },
  // Schattenmaske – Assassine: erschreckt, lässt Abbilder zurück, spult sich zurück
  53: {
    A: melee('Maskenkralle', '🎭', 'kick', { cd: 0.55, damage: 12, range: 2.2, each: { lowMul: { below: 0.35, mul: 1.18 } }, desc: 'Gegen Ziele unter 35 % Leben 18 % mehr Schaden.' }),
    Q: pat('Mondmaske', '🎭', 'dir', 7, [{ k: 'strike', at: 0.1, range: 6, damage: 13.5, fear: 0.6, fx: 'soul' }],
      { indicator: line(6), desc: 'Die Maske springt auf einen Gegner; vor Schreck läuft er kurz weg.' }),
    W: pat('Schattenwechsel', '👤', 'dir', 8, [{ k: 'decoy', at: 0, dur: 2 }, { k: 'dash', at: 0, dist: 2, dur: 0.12, invuln: true }],
      { ai: 'dodge', indicator: line(2), desc: 'Sprint 2 m; am alten Platz bleibt ein Schattenabbild, das Gegner ablenkt.' }),
    E: pat('Gnadenstoß', '🗡️', 'dir', 6, [{ k: 'strike', at: 0.1, range: 2.8, damage: 12, lowMul: { below: 0.25, mul: 2.5 }, fx: 'kick' }],
      { indicator: line(2.8), desc: 'Stich; gegen Ziele unter 25 % Leben 2,5-facher Schaden.' }),
    R: pat('Zeitanker', '⏳', 'none', 14, [{ k: 'anchor', at: 0, dur: 3, cap: 0.2 }],
      { castRange: 6, desc: 'Merkt sich Ort und Leben; nach 3 s kehrst du zurück und bekommst verlorenes Leben wieder (bis 20 %).' }),
  },
  // Akkuhamster – Unterstützer (Episch): lädt sich auf, verteilt Strom, Starkstromkabel zum Freund
  69: {
    A: shot('Backenfunke', '⚡', 'spark', { damage: 10, range: 9, each: { asStack: { per: 0.04, max: 5, dur: 3 } }, desc: 'Jeder Treffer gibt 4 % Angriffstempo (bis 5-mal). Bei 5 sind die Backen voll – die nächste Q oder E wird stärker.' }),
    Q: pat('Stromschub', '⚡', 'none', 8, [{ k: 'haste', at: 0.05, range: 7, as: 0.15, dur: 4, cheekShield: 0.08 }],
      { ai: 'guard', castRange: 7, desc: 'Ein Verbündeter (sonst du) greift 4 s lang 15 % schneller an; mit vollen Backen auch ein Schild.' }),
    W: pat('Kabeltausch', '🔌', 'dir', 8, [{ k: 'allySwap', at: 0, range: 5, bondRange: 10, fallback: 3 }],
      { ai: 'dodge', indicator: line(3), desc: 'Tauscht den Platz mit einem Verbündeten in 5 m (sonst Sprung 3 m); mit Starkstromband bis 10 m.' }),
    E: pat('Hamsterladung', '💥', 'none', 8, [{ k: 'area', at: 0.15, center: 'self', radius: 2.5, damage: 13.5, perBuff: { dmg: 4.5, max: 3 }, cheek: { status: ['stun', 0.6] }, fx: 'zap' }],
      { indicator: circ(2.5), desc: 'Entlädt sich rundum, stärker je Verstärkung auf dir; mit vollen Backen betäubt sie.' }),
    R: pat('Starkstromband', '🔌', 'none', 16, [{ k: 'bond', at: 0.05, range: 8, dur: 5, frac: 0.3, cap: 0.2, cross: 6 }],
      { ai: 'guard', castRange: 8, desc: 'Verbindet dich 5 s mit einem Verbündeten: du übernimmst 30 % seines Schadens. Gegner am Kabel bekommen einen Schlag.' }),
  },
  // Stachelwyvern – Assassine: stößt herab, spickt mit Dornen, fliegt zurück, jeder Sieg macht ihn wilder
  74: {
    A: melee('Giftbiss', '🐉', 'kick', { cd: 0.55, damage: 12, range: 2.2, each: { killHaste: 0.4 }, desc: 'Erledigt der Biss ein Ziel, kommt der nächste 40 % schneller.' }),
    Q: pat('Stachelsturz', '🐉', 'dir', 7, [{ k: 'dash', at: 0, dist: 1.5, dur: 0.15, then: [{ k: 'cone', len: 4.5, half: 0.6, damage: 18, innerMul: { r: 1.8, mul: 0.58 }, fx: 'thorn' }] }],
      { indicator: cone(6, 0.6), desc: 'Sturz nach vorn, ein Dornenfächer: außen stark, ganz nah schwächer.' }),
    W: pat('Rückflug', '🪽', 'dir', 8, [{ k: 'setAnchor', at: 0 }, { k: 'dash', at: 0, dist: 3, dur: 0.2 }],
      { ai: 'dodge', recast: { window: 6 }, recastSteps: [{ k: 'dash', at: 0, to: 'anchor', dist: 12, maxDist: 12, dur: 0.25, ghost: true }], indicator: line(3), desc: 'Fliegt 3 m nach vorn; innerhalb von 6 s bringt dich ein zweites Drücken zurück.' }),
    E: pat('Schwanzstachel', '🦂', 'dir', 6, [{ k: 'strike', at: 0.1, range: 3, damage: 20.25, pen: 0.18, fx: 'thorn' }],
      { indicator: line(3), desc: 'Schmaler Stich, der 18 % der Abwehr ignoriert.' }),
    R: pat('Wyvernrausch', '🔥', 'none', 14, [{ k: 'frenzy', at: 0, dur: 7, per: 0.08, max: 0.24, ext: 2, start: 1 }],
      { castRange: 5, desc: '7 s Rausch: 8 % mehr Schaden, jede Ausschaltung noch einmal 8 % (bis 24 %) und 2 s länger.' }),
  },
  // Eisrobbe – Kontrolle: Schneebälle, Rutscher, eisiger Atem, kämpfende Eisskulptur
  84: {
    A: melee('Eisklatscher', '🦭', 'punch', { cd: 0.65, damage: 13, range: 2.4, each: { vsOwnSlow: 1.15 }, desc: 'Gegen Ziele, die du verlangsamt hast, 15 % mehr Schaden.' }),
    Q: pat('Schneeball', '❄️', 'dir', 7, [{ k: 'proj', at: 0.1, n: 1, spread: 0, speed: 12, range: 8, radius: 0.45, damage: 12, status: ['root', 0.8], statusChance: 1, fx: 'frost' }],
      { indicator: line(8), desc: 'Schneeball: der erste Getroffene friert 0,8 s am Boden fest.' }),
    W: pat('Rutschpartie', '🛷', 'dir', 8, slides(), { ai: 'dodge', indicator: line(4.5, 1.2), desc: 'Drei kurze Rutscher, mit dem Joystick lenkbar.' }),
    E: pat('Eisatem', '🌬️', 'dir', 8, [{ k: 'cone', at: 0.15, len: 4, half: 0.55, damage: 9, chill: { dur: 3, max: 5 }, fx: 'frost' }],
      { indicator: cone(4, 0.55), desc: 'Frostkegel: 3 s lang 10 % langsamer, jeder weitere Treffer von dir 5 % mehr (bis 30 %).' }),
    R: pat('Eisdouble', '🧊', 'none', 15, [{ k: 'clone', at: 0.1, dur: 8, dmg: 0.35, hp: 0.25 }],
      { castRange: 7, desc: 'Eine Eisskulptur der Robbe kämpft 8 s selbstständig mit (35 % deines Schadens).' }),
  },
  // Stoßgürtler – Schütze: Druckwellen über Distanz, feuert sein Team an
  97: {
    A: shot('Luftjab', '🥊', 'punch', { damage: 12, each: { rhythm: { n: 3, cd: 0.8 } }, proc: { every: 4, behind: { len: 3, width: 1.2, mul: 0.3 } }, desc: 'Nach drei Angriffen in Folge kommt der vierte schneller – als Druckwelle, die auch einen Gegner dahinter trifft.' }),
    Q: pat('Doppeldecker', '🥊', 'dir', 7, [{ k: 'rect', at: 0.25, len: 9, width: 1.3, damage: 19.5, farDrop: { from: 5, per: 0.03 }, kb: 4, fx: 'windfront' }],
      { indicator: line(9, 1.3), desc: 'Zwei Haken lösen eine 9-m-Druckwelle aus, die zurückstößt (ab 5 m etwas schwächer).' }),
    W: pat('Rückzieher', '↩️', 'dir', 7, [{ k: 'dash', at: 0, to: 'away', dist: 2, hurtDist: { window: 2, dist: 3.5 }, dur: 0.15, invuln: true, nextHit: 1.2 }],
      { ai: 'dodge', indicator: line(2), desc: 'Springt 2 m zurück (getroffen 3,5 m); der nächste Treffer macht 20 % mehr.' }),
    E: pat('Boxkombination', '🥊', 'dir', 7, [{ k: 'strike', at: 0.1, range: 7, damage: 15, hits: 3, gap: 0.25, muls: [0.4, 0.55, 0.75], lastKb: 7, fx: 'punch' }],
      { indicator: line(7), desc: 'Drei Druckschläge auf ein Ziel, der letzte stößt zurück.' }),
    R: pat('Kampfruf', '🔔', 'none', 15, [{ k: 'rally', at: 0.05, r: 6, as: 0.2, speed: 1.1, dur: 5, selfAs: 0.3 }],
      { castRange: 6, indicator: circ(6), desc: 'Ringglocke! Verbündete in 6 m greifen 5 s lang 20 % schneller an und laufen schneller; deine Grundangriffe fliegen als Druckwelle durch die Linie.' }),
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

export const EVO_W3 = {
  // Vulkorn → Lavaramm → Vulkanstampfer → Kraterherrscher
  6: [
    renAll(['Lavahorn', 'Lavaspieße', 'Lavaanlauf', 'Lavaschild', 'Lavafrist']),
    {
      A: (a) => set(a, 'Vulkanhorn', '12 % je Gegner um das Ziel (bis 36 %).', each(a, { cleave: { r: 2, per: 0.12, max: 0.36 } })),
      Q: (a) => set(a, 'Vulkanspieße', 'Die Linie ist 10 m lang.', { steps: step(a, 0, { d1: 10, n: 7 }), indicator: line(10, 1.5) }),
      W: (a) => set(a, 'Vulkananlauf', 'Hält 2,5 s.', { steps: step(a, 0, { dur: 2.5, kbNext: { dur: 2.7, kb: 7 } }) }),
      E: (a) => set(a, 'Vulkanschild', 'Schild 17 %.', { steps: step(a, 0, { amount: 0.17 }) }),
      R: (a) => set(a, 'Vulkanfrist', 'Der Kreis ist 4 m groß.', { steps: [{ ...a.steps[0], radius: 4 }, { ...a.steps[1], radius: 4 }], indicator: circ(4) }),
    },
    {
      A: (a) => set(a, 'Kraterhorn', 'Mit 3 oder mehr Gegnern um dich heilt jeder Treffer 2 %.', each(a, { cleaveHeal: { n: 3, frac: 0.02 } })),
      Q: (a) => set(a, 'Kraterspieße', 'Die Spitzen brechen ein zweites Mal auf und werfen hoch.', { steps: [a.steps[0], spikes({ at: 0.85, d1: 10, n: 7, damage: 11.7, status: ['knockup', 0.4], fx: 'magma' })] }),
      W: (a) => set(a, 'Krateranlauf', 'Immun gegen Verlangsamung.', { steps: step(a, 0, { frostres: true }) }),
      E: (a) => set(a, 'Kraterschild', 'Zerbricht er, bleibt 2 s Lavaboden.', { steps: step(a, 0, { onBreak: { ...a.steps[0].onBreak, leave: { dur: 2, dps: 3 } } }) }),
      R: (a) => set(a, 'Kraterherrschaft', 'Hält 3 s; wer gerettet wurde, heilt sich am Ende um 12 %.', { steps: [{ ...a.steps[0], dur: 3, mercy: { cd: 25, heal: 0.12 } }, { ...a.steps[1], dur: 3 }] }),
    },
  ],
  // Tauchling → Blasentaucher → Flossenwächter → Arktisstrompinguin
  16: [
    renAll(['Blasenperle', 'Blasenstrahl', 'Blasenrutscher', 'Blasenschneise', 'Blasensprudel']),
    {
      A: (a) => set(a, 'Flossenperle', 'Gegen fliehende Ziele 15 % mehr.', each(a, { flee: 1.15 })),
      Q: (a) => set(a, 'Flossenstrahl', 'Nachspritzer 70 %.', { steps: step(a, 0, { proc: { behind: { ...a.steps[0].proc.behind, mul: 0.7 } } }) }),
      W: (a) => set(a, 'Flossenrutscher', 'Rutscht 4,5 m.', { steps: step(a, 0, { dist: 4.5 }), indicator: line(4.5, 1.4) }),
      E: (a) => set(a, 'Flossenschneise', 'Der Streifen hält 3 s.', { steps: step(a, 0, { leave: { ...a.steps[0].leave, dur: 3 } }) }),
      R: (a) => set(a, 'Flossensprudel', 'Sammelt 30 %.', { steps: step(a, 0, { frac: 0.3 }) }),
    },
    {
      A: (a) => set(a, 'Arktisperle', 'Jeder 4. Treffer verlangsamt stärker.', proc(a, { status: ['slow', 0.8] })),
      Q: (a) => set(a, 'Arktisstrahl', 'Der Strahl spritzt zweimal weiter (Kette über drei Ziele).', { steps: step(a, 0, { proc: { bounce: { n: 2, r: 3.5, mul: 0.7 } } }) }),
      W: (a) => set(a, 'Arktisrutscher', 'Zweimal einsetzbar.', { recast: { window: 3 } }),
      E: (a) => set(a, 'Arktisschneise', 'Am Ende friert der Streifen Gegner darauf kurz fest.', { steps: [...a.steps, { k: 'rect', at: 0.15 + a.steps[0].leave.dur, len: 6, width: 1.4, damage: 0, status: ['freeze', 0.4], fromCast: true, fx: 'frost' }] }),
      R: (a) => set(a, 'Arktissprudel', 'Sammelt 35 %; der Geysir bleibt 2 s stehen und zieht Gegner zur Mitte.', { steps: step(a, 0, { frac: 0.35, pull: { dur: 2, speed: 2.2, dps: 2 } }) }),
    },
  ],
  // Mooshase → Farnhase → Rankenläufer → Urwaldspringer
  21: [
    renAll(['Farnbiss', 'Farnverband', 'Farnhaken', 'Farnpolster', 'Farnerwachen']),
    {
      A: (a) => set(a, 'Rankenbiss', 'Heilt um 14 % des Schadens.', each(a, { lifesteal: 0.14 })),
      Q: (a) => set(a, 'Rankenverband', 'Heilt 15 %.', { steps: step(a, 0, { amount: 0.15 }) }),
      W: (a) => set(a, 'Rankenhaken', '3 m nach vorn, 1,5 m zur Seite.', { steps: step(a, 0, { dist: 3, then: [{ ...a.steps[0].then[0], dist: 1.5 }] }), indicator: line(3, 1.2) }),
      E: (a) => set(a, 'Rankenpolster', 'Wer hineintritt, steckt 0,6 s fest.', { steps: step(a, 0, { onEnter: { status: ['root', 0.6] } }) }),
      R: (a) => set(a, 'Rankenerwachen', 'Die Markierung hält 7 s.', { steps: step(a, 0, { dur: 7 }) }),
    },
    {
      A: (a) => set(a, 'Urwaldbiss', 'Heilung über volle Leben geht an den nächsten verletzten Verbündeten.', each(a, { overflowAlly: true })),
      Q: (a) => set(a, 'Urwaldverband', 'Heilt auch einen zweiten Verbündeten (8 %) und löst Verlangsamungen.', { steps: step(a, 0, { second: 0.08, cleanse: true }) }),
      W: (a) => set(a, 'Urwaldhaken', 'Am Landeort entsteht ein kleines Moospolster.', { steps: step(a, 0, { then: [{ ...a.steps[0].then[0] }, { k: 'zone', at: 0.12, center: 'self', radius: 1.3, dur: 2.5, onEnter: { status: ['root', 0.4] }, fx: 'spores' }] }) }),
      E: (a) => set(a, 'Urwaldpolster', 'Steckengebliebene sind danach 2 s langsamer.', { steps: [...a.steps, { k: 'zone', at: 0.2, center: 'point', radius: 2.5, dur: 4, status: ['gust', 0.3], fx: 'none' }] }),
      R: (a) => set(a, 'Urwalderwachen', 'Steht mit 35 % Leben auf und bekommt kurz einen Rankenschild.', { steps: step(a, 0, { frac: 0.35, shield: 0.15 }) }),
    },
  ],
  // Wirbelwicht → Windkobold → Wirbelmagier → Zyklonfürst
  34: [
    renAll(['Koboldschlag', 'Koboldböe', 'Koboldflug', 'Koboldaufwind', 'Koboldtausch']),
    {
      A: (a) => set(a, 'Magierschlag', 'Nebenziel 35 %.', proc(a, { bounce: { n: 1, r: 3, mul: 0.35 } })),
      Q: (a) => set(a, 'Magierböe', 'Schiebt 1,8 m.', { steps: step(a, 0, { sidePush: 1.8 }) }),
      W: (a) => set(a, 'Magierflug', 'Fliegt 5 m.', { steps: step(a, 0, { dist: 5, dur: 0.4 }), indicator: line(5, 1.4) }),
      E: (a) => set(a, 'Magieraufwind', 'Wirft 0,75 s hoch.', { steps: step(a, 0, { status: ['knockup', 0.75] }) }),
      R: (a) => set(a, 'Magiertausch', 'Reicht 7,5 m.', { steps: step(a, 0, { range: 7.5 }), indicator: line(7.5) }),
    },
    {
      A: (a) => set(a, 'Zyklonschlag', 'Das Nebenziel wird kurz langsamer.', proc(a, { status: ['gust', 1] })),
      Q: (a) => set(a, 'Zyklonböe', 'Schiebt alle Gegner in einem Kegel zur Seite.', { steps: [{ k: 'cone', at: 0.1, len: 7, half: 0.45, damage: 13.5, sidePush: 1.8, fx: 'gale' }], indicator: cone(7, 0.45) }),
      W: (a) => set(a, 'Zyklonflug', 'Gegner auf der Bahn werden weggeschoben.', { steps: step(a, 0, { damage: 3, width: 1.6, kb: 4, through: true }) }),
      E: (a) => set(a, 'Zyklonaufwind', 'Trifft alle Gegner im 1,5-m-Kreis.', { steps: step(a, 0, { radius: 1.5 }), indicator: pt(7, 1.5) }),
      R: (a) => set(a, 'Zyklontausch', 'Keine Wartezeit; ein Tornado hält den Gegner danach fest.', { steps: step(a, 0, { delay: 0.1, status: ['root', 0.8] }) }),
    },
  ],
  // Schieferkäfer → Schildkäfer → Plattenhorn → Festungskäfer
  45: [
    renAll(['Schildhieb', 'Schildsturm', 'Schildjagd', 'Schildpanzer', 'Schildbollwerk']),
    {
      A: (a) => set(a, 'Hornhieb', 'Schild 4 %.', proc(a, { shieldSelf: { amount: 0.04, dur: 3 } })),
      Q: (a) => set(a, 'Hornsturm', 'Kreist länger (150 %).', { steps: plates(2.4, 6.5, 4, 0.4), castLock: 0.4 }),
      W: (a) => set(a, 'Hornjagd', '25 % schneller.', { steps: step(a, 0, { mul: 1.25 }) }),
      E: (a) => set(a, 'Hornpanzer', '50 % weniger Schaden von vorn.', { steps: step(a, 0, { mul: 0.5 }) }),
      R: (a) => set(a, 'Hornbollwerk', 'Stärkerer Plattenstoß.', { steps: step(a, 1, { damage: 27 }) }),
    },
    {
      A: (a) => set(a, 'Festungshieb', 'Jeder 3. Treffer verlangsamt zusätzlich.', proc(a, { status: ['gust', 1] })),
      Q: (a) => set(a, 'Festungssturm', 'Am Ende fliegen drei Platten nach außen.', { steps: [...a.steps, { k: 'proj', at: 1.25, n: 3, spread: 2.09, speed: 12, range: 6, radius: 0.4, damage: 6, fx: 'sand' }] }),
      W: (a) => set(a, 'Festungsjagd', 'Erreichst du das Ziel, ist es kurz betäubt.', { steps: step(a, 0, { kbNext: { dur: 3, kb: 5, stun: 0.5 } }) }),
      E: (a) => set(a, 'Festungspanzer', 'Schützt nach vorn im Halbkreis.', { steps: step(a, 0, { front: Math.PI / 2 }) }),
      R: (a) => set(a, 'Festungsbollwerk', 'Auch Verbündete in 3 m sind geschützt.', { steps: step(a, 0, { allyR: 3 }) }),
    },
  ],
  // Schattenmaske → Maskenjäger → Schattenparder → Phantommaske
  53: [
    renAll(['Jägerkralle', 'Jägermond', 'Jägerwechsel', 'Jägerstoß', 'Jägeranker']),
    {
      A: (a) => set(a, 'Parderkralle', '24 % mehr gegen angeschlagene Ziele.', each(a, { lowMul: { below: 0.35, mul: 1.24 } })),
      Q: (a) => set(a, 'Pardermond', 'Flucht 0,8 s.', { steps: step(a, 0, { fear: 0.8 }) }),
      W: (a) => set(a, 'Parderwechsel', 'Das Abbild hält 3 s.', { steps: step(a, 0, { dur: 3 }) }),
      E: (a) => set(a, 'Parderstoß', 'Schon unter 30 % Leben.', { steps: step(a, 0, { lowMul: { below: 0.3, mul: 2.5 } }) }),
      R: (a) => set(a, 'Parderanker', 'Rückkehr schon nach 2,5 s.', { steps: step(a, 0, { dur: 2.5 }) }),
    },
    {
      A: (a) => set(a, 'Phantomkralle', 'Angeschlagene Ziele werden kurz langsamer.', each(a, { lowSlow: 1 })),
      Q: (a) => set(a, 'Phantommond', 'Die Maske springt danach auf einen zweiten Gegner.', { steps: step(a, 0, { chain2: { r: 4, mul: 0.6 } }) }),
      W: (a) => set(a, 'Phantomwechsel', 'Das Abbild explodiert beim Verschwinden.', { steps: step(a, 0, { boom: { r: 1.8, damage: 9 } }) }),
      E: (a) => set(a, 'Phantomstoß', 'Erledigt er ein Ziel, wirst du 1,5 s schneller.', { steps: step(a, 0, { onKill: { speed: { mul: 1.3, dur: 1.5 } } }) }),
      R: (a) => set(a, 'Phantomanker', 'Bis 35 % zurück; am alten Platz explodiert ein Schatten.', { steps: step(a, 0, { cap: 0.35, boom: { r: 2.2, damage: 18 } }) }),
    },
  ],
  // Akkuhamster → Batteriehamster → Megavolthamster → Donnerkugel
  69: [
    renAll(['Batteriefunke', 'Batterieschub', 'Batterietausch', 'Batterieladung', 'Batterieband']),
    {
      A: (a) => set(a, 'Megavoltfunke', '5 % Angriffstempo je Stapel.', each(a, { asStack: { per: 0.05, max: 5, dur: 3 } })),
      Q: (a) => set(a, 'Megavoltschub', '18 % Angriffstempo.', { steps: step(a, 0, { as: 0.18 }) }),
      W: (a) => set(a, 'Megavolttausch', 'Reicht 7 m.', { steps: step(a, 0, { range: 7 }) }),
      E: (a) => set(a, 'Megavoltladung', 'Kreis 3 m.', { steps: step(a, 0, { radius: 3 }), indicator: circ(3) }),
      R: (a) => set(a, 'Megavoltband', 'Hält 6 s.', { steps: step(a, 0, { dur: 6 }) }),
    },
    {
      A: (a) => set(a, 'Donnerfunke', 'Mit vollen Backen springt jeder Treffer auf einen zweiten Gegner.', each(a, { cheekBounce: 0.3 })),
      Q: (a) => set(a, 'Donnerschub', 'Wirkt auf alle Verbündeten um das Ziel.', { steps: step(a, 0, { around: 3 }) }),
      W: (a) => set(a, 'Donnertausch', 'Am Tauschort entlädt sich ein Blitz.', { steps: step(a, 0, { zap: { damage: 9, stun: 0.3 } }) }),
      E: (a) => set(a, 'Donnerladung', 'Rollt als Kugel 3 m nach vorn und entlädt sich dort.', { aim: 'dir', steps: [{ k: 'dash', at: 0, dist: 3, dur: 0.25, then: [{ ...a.steps[0], at: 0 }] }], indicator: line(3, 1.4) }),
      R: (a) => set(a, 'Donnerband', 'Übernimmt 40 %; der Partner heilt sich jede Sekunde um 3 %.', { steps: step(a, 0, { frac: 0.4, heal: 0.03 }) }),
    },
  ],
  // Stachelwyvern → Stacheldrache → Dornwyvern → Himmelswyvern
  74: [
    renAll(['Drachenbiss', 'Drachensturz', 'Drachenflug', 'Drachenstachel', 'Drachenrausch']),
    {
      A: (a) => set(a, 'Dornbiss', 'Nächster Angriff 55 % schneller.', each(a, { killHaste: 0.55 })),
      Q: (a) => set(a, 'Dornsturz', 'Breiterer Fächer.', { steps: step(a, 0, { then: [{ ...a.steps[0].then[0], half: 0.8 }] }), indicator: cone(6, 0.8) }),
      W: (a) => set(a, 'Dornflug', 'Fliegt 4 m; der Rückweg bleibt 8 s offen.', { steps: step(a, 1, { dist: 4 }), recast: { window: 8 }, indicator: line(4) }),
      E: (a) => set(a, 'Dornstachel', 'Ignoriert 25 % der Abwehr.', { steps: step(a, 0, { pen: 0.25 }) }),
      R: (a) => set(a, 'Dornrausch', '10 % je Ausschaltung (bis 30 %).', { steps: step(a, 0, { per: 0.1, max: 0.3 }) }),
    },
    {
      A: (a) => set(a, 'Himmelsbiss', 'Erledigte Ziele geben 2 s lang 20 % Tempo.', each(a, { killSpeed: { mul: 1.2, dur: 2 } })),
      Q: (a) => set(a, 'Himmelssturz', 'Die Dornen bleiben stecken (Bluten) und verlangsamen.', { steps: step(a, 0, { then: [{ ...a.steps[0].then[0], bleed: { dmg: 3, dur: 2 }, also: ['gust', 1] }] }) }),
      W: (a) => set(a, 'Himmelsflug', 'Beim Zurückfliegen regnet es Dornen auf den alten Platz.', { recastSteps: [{ ...a.recastSteps[0], rain: { r: 1.8, damage: 7.5 } }] }),
      E: (a) => set(a, 'Himmelsstachel', 'Gegen Ziele unter 40 % Leben 30 % mehr.', { steps: step(a, 0, { lowMul: { below: 0.4, mul: 1.3 } }) }),
      R: (a) => set(a, 'Himmelsrausch', 'Zum Start stößt ein Flügelschlag Gegner weg; jede Ausschaltung macht Q sofort bereit.', { steps: step(a, 0, { push: { r: 3, kb: 11 }, resetQ: true }) }),
    },
  ],
  // Eisrobbe → Frostrobbe → Eiswalross → Polarflossenfürst
  84: [
    renAll(['Frostklatscher', 'Frostball', 'Frostrutsch', 'Frostatem', 'Frostdouble']),
    {
      A: (a) => set(a, 'Walrossklatscher', '20 % mehr gegen verlangsamte Ziele.', each(a, { vsOwnSlow: 1.2 })),
      Q: (a) => set(a, 'Walrossball', 'Friert 1 s fest.', { steps: step(a, 0, { status: ['root', 1] }) }),
      W: (a) => set(a, 'Walrossrutsch', 'Rutscher 2 m.', { steps: slides(2), indicator: line(6, 1.2) }),
      E: (a) => set(a, 'Walrossatem', 'Bis 40 % langsamer.', { steps: step(a, 0, { chill: { dur: 3, max: 7 } }) }),
      R: (a) => set(a, 'Walrossdouble', 'Hält 10 s.', { steps: step(a, 0, { dur: 10 }) }),
    },
    {
      A: (a) => set(a, 'Polarklatscher', 'Jeder 3. Treffer verlangsamt.', proc(a, { every: 3, status: ['gust', 1] })),
      Q: (a) => set(a, 'Polarball', 'Zerplatzt und friert alle Gegner um das Ziel fest.', { steps: step(a, 0, { proc: { splash: { r: 2, mul: 0.4, status: ['freeze', 0.6] } } }) }),
      W: (a) => set(a, 'Polarrutsch', 'Hinterlässt eine Eisspur (Gegner langsamer, du schneller).', { steps: slides(2).map((s) => ({ ...s, trail: { r: 0.8, dur: 2.5, status: ['gust', 0.3], fx: 'frostfield' } })) }),
      E: (a) => set(a, 'Polaratem', 'Bei voller Kälte friert das Ziel kurz ein.', { steps: step(a, 0, { chill: { ...a.steps[0].chill, freeze: 0.5 } }) }),
      R: (a) => set(a, 'Polardouble', 'Zwei Eisskulpturen; zerbricht eine, friert sie Gegner um sich fest.', { steps: step(a, 0, { n: 2, iceBreak: { r: 2, freeze: 0.8 } }) }),
    },
  ],
  // Stoßgürtler → Panzerboxer → Faustgürtler → Rammgürteltitan
  97: [
    renAll(['Panzerjab', 'Panzerdecker', 'Panzerschritt', 'Panzerkombi', 'Panzerruf']),
    {
      A: (a) => set(a, 'Faustjab', 'Der vierte kommt 30 % schneller.', each(a, { rhythm: { n: 3, cd: 0.7 } })),
      Q: (a) => set(a, 'Faustdecker', 'Die Druckwelle läuft 11 m.', { steps: step(a, 0, { len: 11 }), indicator: line(11, 1.3) }),
      W: (a) => set(a, 'Faustschritt', '2,5 m (getroffen 4 m).', { steps: step(a, 0, { dist: 2.5, hurtDist: { window: 2, dist: 4 } }) }),
      E: (a) => set(a, 'Faustkombi', 'Stärkere Schläge.', { steps: step(a, 0, { muls: [0.45, 0.6, 0.85] }) }),
      R: (a) => set(a, 'Faustruf', 'Hält 7 s.', { steps: step(a, 0, { dur: 7 }) }),
    },
    {
      A: (a) => set(a, 'Titanjab', 'Die Druckwelle durchbohrt alle Gegner in der Linie.', proc(a, { behind: { len: 5, width: 1.3, mul: 0.3 } })),
      Q: (a) => set(a, 'Titandecker', 'Zwei Druckwellen, die zweite betäubt.', { steps: [a.steps[0], { ...a.steps[0], at: 0.6, damage: 11.7, status: ['stun', 0.5], statusChance: 1 }] }),
      W: (a) => set(a, 'Titanschritt', 'Am Startpunkt bleibt eine Staubwolke, die verlangsamt.', { steps: [{ k: 'zone', at: 0, center: 'self', radius: 1.5, dur: 1.5, status: ['gust', 0.3], fx: 'dust' }, ...a.steps] }),
      E: (a) => set(a, 'Titankombi', 'Ein vierter Schlag (100 %).', { steps: step(a, 0, { hits: 4, muls: [0.45, 0.6, 0.85, 1] }) }),
      R: (a) => set(a, 'Titanruf', 'Verbündete nehmen weniger Schaden; jede Ausschaltung verlängert den Ruf.', { steps: step(a, 0, { guard: 0.9, ext: 1 }) }),
    },
  ],
};

// Platzhalter-Figuren: eigene Körperbauten (bodies.js) + Farben nach deinen Konzeptbildern
export const LOOKS_W3 = {
  6: { twoSided: true, plan: 'quad', bodyId: 'rhino', mixLift: 0.15, body: '#7e5038', belly: '#a8704a', dark: '#40261a', accent: '#ff7a1f', extra: '#ffcf4a', eye: '#1a0c06', iris: '#ffb02a', glow: '#ff6a1a' },
  16: { twoSided: true, plan: 'quad', bodyId: 'penguin', mixLift: 0.12, body: '#1e2f6a', belly: '#f2f4f8', dark: '#0e1638', accent: '#6ad0ff', extra: '#ffb02a', eye: '#141a2a', iris: '#3ab0ff', glow: '#6ad0ff' },
  21: { twoSided: true, plan: 'quad', bodyId: 'hare', body: '#6a9a3a', belly: '#f0e6c8', dark: '#3a5a1a', accent: '#a8d84a', extra: '#e8c8a0', eye: '#1a1408', iris: '#5aa83a' },
  34: { twoSided: true, plan: 'ghost', bodyId: 'wisp', body: '#b8c8f0', belly: '#eef4ff', dark: '#6a7ac0', accent: '#ffd23a', extra: '#ffffff', eye: '#1a2040', iris: '#4a8aff', glow: '#cfe0ff' },
  45: { twoSided: true, plan: 'quad', bodyId: 'beetle', mixLift: 0.22, body: '#9a9ea4', belly: '#6a6e74', dark: '#4a4e54', accent: '#ffb02a', extra: '#d0d4d8', eye: '#1a1408', iris: '#ffb02a', glow: '#ffb02a' },
  53: { twoSided: true, plan: 'quad', bodyId: 'maskfox', mixLift: 0.15, body: '#4e3a78', belly: '#7a5ab0', dark: '#24163c', accent: '#b06aff', extra: '#f0eaf4', eye: '#140a20', iris: '#c88aff', glow: '#b06aff' },
  69: { twoSided: true, plan: 'quad', bodyId: 'hamster', body: '#f0a02a', belly: '#fff0d0', dark: '#6a3a10', accent: '#7ad8ff', extra: '#ffe34d', eye: '#1a1008', iris: '#3a2a10', glow: '#7ad8ff' },
  74: { twoSided: true, plan: 'bird', bodyId: 'wyvern', mixLift: 0.15, body: '#a03a44', belly: '#b8c05a', dark: '#4a1a20', accent: '#ff4a4a', extra: '#d8c87a', eye: '#1a0c06', iris: '#ffcf3a' },
  84: { twoSided: true, plan: 'quad', bodyId: 'seal', mixLift: 0.15, body: '#9ab4d0', belly: '#eef4fa', dark: '#4a6a8a', accent: '#6ac8ff', extra: '#c8ecff', eye: '#141a2a', iris: '#1a2a4a', glow: '#8fdcff' },
  97: { twoSided: true, plan: 'golem', bodyId: 'armadillo', body: '#c8863a', belly: '#e8c08a', dark: '#5a3414', accent: '#a05a20', extra: '#f0d8b0', eye: '#1a1008', iris: '#6a3a10' },
};

export const W3_IDS = [6, 16, 21, 34, 45, 53, 69, 74, 84, 97];
