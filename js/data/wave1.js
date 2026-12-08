// Welle 1 (freigegeben am 19.11.2026): 10 neue Kreaturen.
// Attacken aus deiner Attackenbibliothek (Projekt: welle1-attacken.md), Entwicklungen aus welle1-entwicklungen.md.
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

// Gezeitenrolle: Rollen-Serie (erste Rolle in Zielrichtung, danach zum nächsten Gegner)
const rolls = (n, small, last) => Array.from({ length: n }, (_, i) => ({ k: 'dash', at: i * 0.45, ...(i ? { to: 'retarget', range: 6 } : {}), dist: 2.5, dur: 0.22, width: 1.6,
  damage: i === n - 1 ? last : small, carry: true, kb: i === n - 1 ? 5 : 0 }));
// Hochspannungslinie: n Stromstöße
const pulses = (n, last = {}) => Array.from({ length: n }, (_, i) => ({ k: 'rect', at: 0.15 + i * 0.3, len: 6.5, width: 1.2, damage: 6, fx: 'spark', ...(i === n - 1 ? { kb: 5, ...last } : {}) }));
// Kieshagel: Brocken im Kegel
const rocks = (n) => Array.from({ length: n }, (_, i) => -0.38 + (0.76 * i) / (n - 1));

export const KITS_W1 = {
  // Magmolch – Tank: steht vorne, dämpft Treffer, zündet Flächen an
  2: {
    A: melee('Basaltschlag', '🪨', 'punch', { cd: 0.8, damage: 16, range: 2.3, windup: 0.14, each: { nearGuard: { r: 2, mul: 0.9, dur: 1 } }, desc: 'Schwerer Schlag; aus nächster Nähe 1 s lang 10 % weniger erlittener Schaden.' }),
    Q: pat('Lavablase', '🫧', 'point', 8, [{ k: 'area', at: 1.2, center: 'point', radius: 2.2, damage: 24, status: ['burn', 2], statusChance: 1, warn: true, fx: 'geyser' }],
      { castRange: 7, indicator: pt(7, 2.2), desc: 'Markiert einen Punkt; nach 1,2 s platzt eine Lavablase und setzt in Brand.' }),
    W: pat('Magmawalze', '🔥', 'dir', 8, [{ k: 'dash', at: 0, dist: 4, dur: 0.3, damage: 10, width: 1.6, kb: 4, extendOnHit: 1 }],
      { indicator: line(4, 1.6), desc: 'Rollt 4 m nach vorn; trifft er einen Gegner, rollt er 1 m weiter.' }),
    E: pat('Basalthaut', '🛡️', 'none', 9, [{ k: 'counter', at: 0, dur: 4, mul: 0.55, damage: 0 }], { ai: 'guard', desc: 'Der nächste Treffer innerhalb von 4 s macht 45 % weniger Schaden.' }),
    R: pat('Lavaaufbruch', '🌋', 'dir', 14, [{ k: 'points', at: 0.35, n: 3, d0: 2.5, d1: 6.5, radius: 1.6, radii: [1.3, 1.7, 2.2], muls: [0.6, 0.85, 1.2], damage: 30, seqGap: 0.3, big: true, fx: 'geyser',
      status: ['burn', 2], statusChance: 1, warnLine: true, len: 7, width: 2.2 }], { indicator: line(7, 2.2), desc: 'Ein Spalt reißt auf: drei Lavageysire brechen nacheinander aus, jeder größer.' }),
  },
  // Wellenotter – Assassine: umkreist ihr Ziel und beißt von hinten
  11: {
    A: melee('Wellenpfoten', '🐾', 'kick', { cd: 0.5, damage: 11, range: 2.1, each: { speedSelf: { mul: 1.12, dur: 1.5 } }, desc: 'Schneller Hieb; danach 1,5 s lang 12 % schneller.' }),
    Q: pat('Rückenbiss', '🦷', 'dir', 6, [{ k: 'strike', at: 0.1, range: 2.8, damage: 17, behindMul: 1.4, fx: 'kick' }], { indicator: line(2.8), desc: 'Kräftiger Biss; von hinten 40 % mehr Schaden.' }),
    W: pat('Strudelwende', '🌀', 'dir', 9, [{ k: 'dash', at: 0, to: 'behind', range: 5, dist: 5, dur: 0.28 }], { indicator: line(5), desc: 'Schwimmt um einen Gegner herum und landet hinter ihm.' }),
    E: pat('Gischtschnitt', '💧', 'dir', 8, [{ k: 'strike', at: 0.1, range: 3, damage: 15, execPer: 0.3, fx: 'water' }], { indicator: line(3), desc: 'Schnitt, der umso mehr Schaden macht, je weniger Leben das Ziel hat.' }),
    R: pat('Gezeitenrolle', '🌊', 'dir', 13, rolls(4, 6, 26), { indicator: line(6, 1.6), desc: 'Vier Rollen in kurzer Zeit; eine Wasserwalze reißt Gegner mit, die letzte trifft hart.' }),
  },
  // Blütenmotte – Kontrolle: verlangsamt und blendet, zieht dann alles zusammen
  23: {
    A: shot('Pollenstaub', '🌸', 'petal', { damage: 10, each: { stackStatus: { n: 4, status: ['gust', 1] } }, desc: 'Pollengeschoss; vier Treffer auf dasselbe Ziel verlangsamen es kurz.' }),
    Q: pat('Sporenfeld', '🍄', 'point', 8, [{ k: 'zone', at: 0.2, center: 'point', radius: 2.6, dur: 3, status: ['slow', 0.3], fx: 'roots' }], { castRange: 7.5, indicator: pt(7.5, 2.6), desc: 'Bodenfeld, das Gegner 3 s lang verlangsamt.' }),
    W: dodge('Flatterspirale', '🦋', { cd: 6, distance: 3.5, desc: 'Flattert ein Stück weg und weicht dabei Geschossen aus.' }),
    E: pat('Pollenwolke', '🌼', 'dir', 9, [{ k: 'strike', at: 0.15, range: 6, damage: 4, status: ['blind', 2], statusChance: 1, fx: 'dust' }], { indicator: line(6), desc: 'Blendet einen Gegner 2 s lang.' }),
    R: pat('Blütenorkan', '🌪️', 'point', 14, [{ k: 'zone', at: 0.1, center: 'point', radius: 5, dur: 0.7, pullSpeed: 3.2, fx: 'current' }, { k: 'area', at: 0.8, center: 'point', radius: 3, damage: 20, fx: 'gale', warn: true }],
      { castRange: 7, indicator: pt(7, 5), desc: 'Eine Blätterwolke zieht alle Gegner zur Mitte, dann großer Flächenschaden.' }),
  },
  // Himmelsqualle – Unterstützer: heilt und schützt, stößt Angreifer weg
  35: {
    A: shot('Nesselfaden', '🪼', 'water', { damage: 9, each: { shieldAlly: { amount: 0.03, dur: 2 }, status: ['gust', 0.5] }, desc: 'Nesselschuss; gibt dem nächsten verletzten Verbündeten einen kleinen Schild.' }),
    Q: pat('Quellenregen', '💧', 'point', 9, [{ k: 'healAlly', at: 0.1, amount: 0.1, dur: 5, speed: { mul: 1.1, dur: 5 } }],
      { ai: 'heal', ally: true, castRange: 7, indicator: pt(7, 1), desc: 'Heilt einen Verbündeten 5 s lang; er ist dabei 10 % schneller.' }),
    W: pat('Windgleiter', '🎐', 'dir', 10, [{ k: 'dash', at: 0, to: 'ally', range: 6, dist: 4, dur: 0.3, then: [{ k: 'allyBuff', r: 2.5, self: true, speed: { mul: 1.1, dur: 2 } }] }],
      { ai: 'dodge', indicator: line(6), desc: 'Gleitet zu einem Verbündeten; beide werden 2 s lang schneller.' }),
    E: pat('Druckblase', '🫧', 'none', 10, [{ k: 'area', at: 0.1, center: 'self', radius: 2.5, damage: 6, kb: 12, fx: 'gale' }, { k: 'allyBuff', at: 0.1, r: 2.5, shield: 0.05, shieldDur: 2 }],
      { ai: 'guard', indicator: { shape: 'circle', radius: 2.5 }, desc: 'Stößt Gegner weg; Verbündete im Ring bekommen einen kleinen Schild.' }),
    R: pat('Himmelsschwall', '🌧️', 'point', 16, [{ k: 'zone', at: 0.3, center: 'point', radius: 4, dur: 4, heal: 0.06, status: ['gust', 0.3], fx: 'current' }],
      { ai: 'heal', ally: true, castRange: 8, indicator: pt(8, 4), desc: '4 s Druckblasen-Regen: heilt Verbündete, Gegner darin sind langsamer.' }),
  },
  // Kiesboxer – Assassine: blockt und schlägt sofort zurück
  41: {
    A: melee('Felsdeckung', '🥊', 'punch', { cd: 0.55, damage: 12, range: 2.1, each: { onHurt: { mul: 1.2, dur: 3 } }, desc: 'Faustschlag; nach einem erlittenen Treffer 20 % stärker.' }),
    Q: pat('Kiesfäuste', '👊', 'dir', 7, [{ k: 'strike', at: 0.05, range: 2.6, damage: 7, hits: 4, gap: 0.45, muls: [1, 1, 1.2, 1.2], fx: 'punch' }], { indicator: line(2.6), desc: 'Vier Schläge in 2 s auf ein Ziel; die letzten beiden stärker.' }),
    W: pat('Felssatz', '🪨', 'dir', 8, [{ k: 'dash', at: 0, to: 'enemy', range: 5, dist: 5, dur: 0.25, damage: 6, width: 1.2, stopOnHit: true }], { indicator: line(5), desc: 'Springt zu einem Gegner in 5 m.' }),
    E: pat('Steinblock', '🛡️', 'none', 8, [{ k: 'counter', at: 0, dur: 0.6, mul: 0, damage: 14, radius: 3 }], { ai: 'guard', desc: 'Blockt kurz einen Treffer komplett und schlägt zurück.' }),
    R: pat('Kieshagel', '☄️', 'dir', 12, [{ k: 'points', at: 0.2, angles: rocks(5), n: 1, d0: 4, d1: 4, radius: 1.3, damage: 13, seqGap: 0.4, perTarget: 3, fx: 'quake' }],
      { indicator: { shape: 'cone', len: 5.5, half: 0.42 }, desc: 'Fünf Steinbrocken schlagen nacheinander im Kegel ein.' }),
  },
  // Phantomritter – Kombo-Tank: holt Gegner, kettet sie aneinander
  58: {
    A: melee('Seelenklinge', '⚔️', 'kick', { cd: 0.75, damage: 15, range: 2.4, windup: 0.14, proc: { every: 5, status: ['shred', 3] }, each: { healVsCC: { amount: 0.03, cd: 6 } },
      desc: 'Jeder 5. Treffer schwächt die Rüstung; Treffer auf festgehaltene oder langsame Ziele heilen dich.' }),
    Q: pat('Seelentausch', '👻', 'dir', 10, [{ k: 'swap', at: 0, range: 4, delay: 0.35, status: ['slow', 1] }], { indicator: line(4), desc: 'Tauscht nach kurzer Vorwarnung den Platz mit einem Gegner; er ist danach langsamer.' }),
    W: pat('Geistermarke', '🎯', 'dir', 9, [{ k: 'markTarget', at: 0, range: 7, dur: 4 }], {
      recast: { window: 4 }, recastSteps: [{ k: 'dash', at: 0, to: 'marked', range: 7, dist: 5, maxDist: 5, dur: 0.25, damage: 6, width: 1.4, stopOnHit: true, rootOnHit: 0.5 }],
      indicator: line(7), desc: 'Markiert einen Gegner; nochmal drücken = Sprint zu ihm, er wird kurz festgehalten.' }),
    E: pat('Leerpanzer', '🛡️', 'none', 11, [{ k: 'guard', at: 0, dur: 3, mul: 0.85, reflect: 0.08, kbImmune: 2 }], { ai: 'guard', desc: 'Kaum Rückstoß; Nahkampf-Angreifer erleiden einen Teil ihres Schadens selbst.' }),
    R: pat('Phantomurteil', '🗡️', 'dir', 15, [{ k: 'cone', at: 0.3, len: 4.5, half: 1.3, damage: 27, fx: 'soulpull' }, { k: 'link', at: 0.32, dur: 4, share: 0.18 }],
      { indicator: { shape: 'cone', len: 4.5, half: 1.3 }, desc: 'Riesige Geisterklinge; alle Getroffenen sind 4 s aneinander gekettet und teilen Schaden.' }),
  },
  // Stromreiher – Schütze: Blitze springen von Gegner zu Gegner
  65: {
    A: shot('Leitfeder', '⚡', 'spark', { damage: 11, proc: { every: 5, follow: { mul: 0.35 }, bounce: { n: 1, r: 4, mul: 0.35 } }, desc: 'Jeder 5. Treffer schlägt nach und springt auf einen zweiten Gegner.' }),
    Q: pat('Kettenblitz', '🌩️', 'dir', 7, [{ k: 'chain', at: 0.15, range: 8, n: 3, r: 4.5, damage: 16, drop: 0.2, firstStatus: ['slow', 0.5] }], { indicator: line(8), desc: 'Springt auf bis zu drei weitere Gegner; das erste Ziel ist kurz langsamer.' }),
    W: dodge('Funkensprung', '💨', { cd: 7, distance: 3, slowNearest: { r: 5, status: ['gust', 1] }, desc: 'Kurzer Sprung; der nächste Gegner wird 1 s verlangsamt.' }),
    E: pat('Hochspannungslinie', '〰️', 'dir', 8, pulses(4), { indicator: line(6.5), desc: 'Vier Stromstöße in einer Linie; der letzte stößt zurück.' }),
    R: pat('Hochspannungsflug', '⚡', 'dir', 15, [{ k: 'rect', at: 0.4, len: 11, width: 1.6, damage: 32, falloff: 0.12, warnLine: true, fx: 'beam' }, { k: 'points', at: 1.4, n: 4, d0: 2, d1: 10, radius: 1.3, damage: 6, fx: 'spark' }],
      { indicator: line(11, 1.6), desc: 'Sturzflug als langer Strahl; Funkenmarken zünden 1 s später nach.' }),
  },
  // Korallendrache – Kontrolle: Riffe und Strudel, aus denen man schwer rauskommt
  76: {
    A: melee('Riffhornstoß', '🦏', 'kick', { cd: 0.7, damage: 13, range: 2.3, proc: { every: 3, kb: 3.2, status: ['gust', 1] }, desc: 'Jeder 3. Treffer schiebt das Ziel zurück und verlangsamt es leicht.' }),
    Q: pat('Strudelsog', '🌀', 'point', 9, [{ k: 'zone', at: 1, center: 'point', radius: 3, dur: 0.6, pullSpeed: 3, fx: 'current', warn: true }, { k: 'area', at: 1.6, center: 'point', radius: 3, damage: 8, status: ['slow', 1.5], statusChance: 1 }],
      { castRange: 7, indicator: pt(7, 3), desc: 'Nach 1 s zieht ein Strudel Gegner zur Mitte und verlangsamt sie.' }),
    W: pat('Korallenhaken', '🪝', 'point', 9, [{ k: 'dash', at: 0, to: 'point', dist: 5, maxDist: 5, dur: 0.3, then: [{ k: 'area', center: 'self', radius: 1.8, damage: 6, kb: 6 }] }],
      { castRange: 5, indicator: pt(5, 1.8), desc: 'Zieht sich 5 m an eine Stelle; bei Ankunft kleiner Stoß.' }),
    E: pat('Korallenriff', '🪸', 'dir', 10, [{ k: 'wallzone', at: 0.1, len: 4, width: 6, dur: 2.5, status: ['slow', 0.4], dps: 3, fx: 'coral' }],
      { indicator: line(3, 5), desc: 'Eine Riffwand: wer hindurchläuft, wird langsamer und nimmt leichten Schaden.' }),
    R: pat('Korallenorkan', '🌊', 'point', 16, [{ k: 'zone', at: 0.3, center: 'point', radius: 3.5, dur: 4, dps: 4, noDash: true, status: ['gust', 0.3], fx: 'current', endBurst: { status: ['knockup', 0.5], fx: 'geyser' } }],
      { castRange: 7, indicator: pt(7, 3.5), desc: 'Große Wasserspirale: keine Sprints hinaus, Dauerschaden, am Ende Hochwurf.' }),
  },
  // Schneeeule – Schützin: trifft aus großer Entfernung, schützt vor Geschossen
  85: {
    A: shot('Eisfeder', '🪶', 'icefeather', { damage: 11, each: { far: { frac: 0.7, mul: 1.14 } }, proc: { every: 4, status: ['gust', 1] }, desc: 'Aus großer Entfernung 14 % mehr Schaden; jeder 4. Treffer verlangsamt.' }),
    Q: pat('Frostpfeil', '🏹', 'dir', 7, [{ k: 'proj', at: 0.15, n: 1, spread: 0, speed: 15, range: 11, radius: 0.4, damage: 18, fx: 'icefeather', far: { d: 6, mul: 1.35, status: ['freeze', 0.5] } }],
      { indicator: line(11), desc: 'Langer Pfeil; nach mehr als 6 m Flug stärker und friert kurz ein.' }),
    W: dodge('Gleitflug', '🕊️', { cd: 6, distance: 2.5, guard: { mul: 0.7, dur: 0.3 }, desc: 'Weicht aus und nimmt kurz 30 % weniger Schaden.' }),
    E: pat('Federfächer', '❄️', 'dir', 8, [{ k: 'proj', at: 0.1, n: 3, spread: 0.22, speed: 12, range: 7, radius: 0.35, damage: 9, status: ['gust', 1.5], statusChance: 1, fx: 'icefeather', stack: { key: 'ff' } }],
      { indicator: { shape: 'cone', len: 7, half: 0.35 }, desc: 'Drei Eisfedern im Kegel; jede verlangsamt.' }),
    R: pat('Schneestille', '🌨️', 'point', 16, [{ k: 'zone', at: 0.3, center: 'point', radius: 4, dur: 5, dps: 3, projShield: 0.45, status: ['gust', 0.3], fx: 'frostfield' }],
      { castRange: 8, indicator: pt(8, 4), desc: 'Schneesturm: Verbündete darin nehmen 45 % weniger Fernkampf-Schaden, Gegner sind langsamer.' }),
  },
  // Ringermuffel – Kontrolle: packt, hält fest, wirft
  93: {
    A: melee('Hornstöße', '🐏', 'kick', { cd: 0.65, damage: 13, range: 2.2, each: { stackSame: { per: 0.03, max: 0.15 } }, desc: 'Jeder Treffer in Folge auf dasselbe Ziel macht 3 % mehr Schaden (bis 15 %).' }),
    Q: pat('Klammergriff', '🤼', 'dir', 9, [{ k: 'grab', at: 0.05, range: 2.4, dur: 1, damage: 8 }], { indicator: line(2.4), desc: 'Hält einen nahen Gegner 1 s fest; du stehst dabei auch still.' }),
    W: pat('Widderanlauf', '💨', 'dir', 8, [{ k: 'dash', at: 0, dist: 4, dur: 0.28, damage: 8, width: 1.4, through: true }], { indicator: line(4, 1.4), desc: 'Sprintet 4 m durch Gegner hindurch.' }),
    E: pat('Ringerruhe', '🛡️', 'none', 10, [{ k: 'guard', at: 0, dur: 2.5, mul: 0.75, selfSlow: 0.85 }], { ai: 'guard', desc: '2,5 s lang 25 % weniger erlittener Schaden, aber etwas langsamer.' }),
    R: pat('Widderwurf', '🌪️', 'dir', 14, [{ k: 'throw', at: 0.6, range: 2.8, dist: 4, damage: 20, stun: 1.25, splashR: 2, splashMul: 0.46 }],
      { indicator: line(4), desc: 'Packt einen Gegner und wirft ihn 4 m weit: Betäubung, Gegner an der Landestelle nehmen Schaden.' }),
  },
};

// ---------- Entwicklungen (Stufe 1–3) ----------
const clone = (o) => JSON.parse(JSON.stringify(o));
const set = (ab, name, desc, extra = {}) => ({ ...clone(ab), name, desc, ...extra });
const step = (ab, i, patch) => { const s = clone(ab.steps); s[i] = { ...s[i], ...patch }; return s; };
const each = (ab, patch) => ({ each: { ...(ab.each || {}), ...patch } });
const proc = (ab, patch) => ({ proc: { ...(ab.proc || {}), ...patch } });
const ren = (ab, name) => set(ab, name, ab.desc); // nur neuer Name

export const EVO_W1 = {
  // Magmolch → Lavakraller → Basaltdrache → Magmakoloss
  2: [
    {
      A: (a) => ren(a, 'Krallenschlag'),
      Q: (a) => set(a, 'Lavaknolle', 'Größere Lavablase.', { steps: step(a, 0, { radius: 2.7 }), indicator: { ...a.indicator, radius: 2.7 } }),
      W: (a) => set(a, 'Magmarolle', 'Rollt 5 m weit.', { steps: step(a, 0, { dist: 5 }), indicator: line(5, 1.6) }),
      E: (a) => set(a, 'Krallenpanzer', 'Der nächste Treffer macht 50 % weniger Schaden.', { steps: step(a, 0, { mul: 0.5 }) }),
      R: (a) => set(a, 'Kraterspalt', 'Vier Lavageysire.', { steps: step(a, 0, { n: 4, d1: 7.5, radii: [1.3, 1.6, 1.9, 2.3], muls: [0.6, 0.8, 1, 1.2] }), indicator: line(8, 2.2) }),
    },
    {
      A: (a) => set(a, 'Basaltklaue', 'Ziel brennt zusätzlich 1 s.', each(a, { status: ['burn', 1] })),
      Q: (a) => set(a, 'Glutgeysir', 'Hinterlässt 2 s ein Glutfeld.', { steps: [...a.steps, { k: 'zone', at: 1.2, center: 'point', radius: 2.4, dur: 2, dps: 5, status: ['burn', 1], fx: 'firetrail' }] }),
      W: (a) => set(a, 'Basaltwalze', 'Getroffene werden 1 s verlangsamt.', { steps: step(a, 0, { slowOnHit: 1 }) }),
      E: (a) => set(a, 'Drachenschuppe', 'Der gedämpfte Angreifer verbrennt 2 s.', { steps: step(a, 0, { status: ['burn', 2] }) }),
      R: (a) => set(a, 'Basaltbruch', 'Geysire werfen Getroffene 0,5 s hoch.', { steps: step(a, 0, { status: ['knockup', 0.5] }) }),
    },
    {
      A: (a) => set(a, 'Kolossfaust', 'Treffer spritzen Lava auf nahe Gegner.', proc(a, { every: 1, splash: { r: 1.5, mul: 0.5 } })),
      Q: (a) => set(a, 'Vulkanblase', 'Kurz danach platzt eine zweite Blase daneben.', { steps: [...a.steps, { ...a.steps[0], at: 1.8, offset: 1.4, damage: 14 }] }),
      W: (a) => set(a, 'Magmalawine', 'Hinterlässt eine brennende Lavaspur.', { steps: step(a, 0, { trail: { dur: 2, dps: 6, r: 0.8, fx: 'firetrail', status: ['burn', 1] } }) }),
      E: (a) => set(a, 'Vulkanhaut', 'Zusätzlich ein Schild von 8 % der Leben.', { steps: [...a.steps, { k: 'shield', at: 0, amount: 0.08, dur: 3 }] }),
      R: (a) => set(a, 'Weltenriss', 'Fünf Geysire; der Spalt bleibt 3 s als brennender Lavaboden.', {
        steps: step(a, 0, { n: 5, d1: 8.5, radii: [1.3, 1.5, 1.8, 2.1, 2.4], muls: [0.6, 0.75, 0.9, 1.05, 1.2], leave: { dur: 3, dps: 6, status: ['burn', 1], fx: 'firetrail' } }), indicator: line(9, 2.4) }),
    },
  ],
  // Wellenotter → Strömungsotter → Brandungsjäger → Gezeitenkönig
  11: [
    {
      A: (a) => set(a, 'Strömungspfoten', 'Nach Treffern 15 % schneller.', each(a, { speedSelf: { mul: 1.15, dur: 1.5 } })),
      Q: (a) => set(a, 'Strömungsbiss', 'Von hinten 45 % mehr Schaden.', { steps: step(a, 0, { behindMul: 1.45 }) }),
      W: (a) => ren(a, 'Strömungswende'), E: (a) => ren(a, 'Gischtklinge'), R: (a) => ren(a, 'Strömungsrolle'),
    },
    {
      A: (a) => set(a, 'Brandungspfoten', 'Tempo-Bonus stapelt bis zweimal.', each(a, { speedSelf: { mul: 1.15, dur: 1.5, stack: true, cap: 1.3 } })),
      Q: (a) => set(a, 'Brandungsbiss', 'Von hinten zusätzlich verlangsamt.', { steps: step(a, 0, { behindStatus: ['slow', 1] }) }),
      W: (a) => set(a, 'Brandungswende', 'Danach 1 s lang 20 % weniger Schaden.', { steps: step(a, 0, { afterGuard: { mul: 0.8, dur: 1 } }) }),
      E: (a) => set(a, 'Brandungsschnitt', 'Erledigt er ein Ziel, ist er sofort wieder bereit.', { steps: step(a, 0, { resetWindow: 0.6 }) }),
      R: (a) => set(a, 'Brandungsrolle', 'Fünf statt vier Rollen.', { steps: rolls(5, 6, 26) }),
    },
    {
      A: (a) => set(a, 'Königspfoten', 'Jeder 3. Treffer heilt 3 % der Leben.', proc(a, { every: 3, healSelf: 0.03 })),
      Q: (a) => set(a, 'Königsbiss', 'Beißt zweimal (zweiter Biss halb so stark).', { steps: step(a, 0, { hits: 2, gap: 0.25, muls: [1, 0.5] }) }),
      W: (a) => set(a, 'Gezeitenwende', 'Zweimal hintereinander einsetzbar.', { recast: { window: 3 } }),
      E: (a) => set(a, 'Gezeitenurteil', 'Noch mehr Schaden gegen verletzte Ziele.', { steps: step(a, 0, { execPer: 0.4 }) }),
      R: (a) => set(a, 'Gezeitenkrone', 'Am Ende bleibt ein Strudel, der Gegner zur Mitte zieht.', { steps: [...a.steps, { k: 'zone', at: 2.1, center: 'self', radius: 2.6, dur: 2, pullSpeed: 2.5, fx: 'current' }] }),
    },
  ],
  // Blütenmotte → Blütenflatterer → Orchideenmotte → Blütenkaiserin
  23: [
    {
      A: (a) => ren(a, 'Flatterstaub'),
      Q: (a) => set(a, 'Sporenteppich', 'Größeres Feld.', { steps: step(a, 0, { radius: 3.1 }), indicator: { ...a.indicator, radius: 3.1 } }),
      W: (a) => ren(a, 'Flatterwirbel'), E: (a) => ren(a, 'Pollenschleier'), R: (a) => ren(a, 'Blütensturm'),
    },
    {
      A: (a) => set(a, 'Orchideenstaub', 'Verlangsamung schon nach drei Treffern.', each(a, { stackStatus: { n: 3, status: ['gust', 1] } })),
      Q: (a) => set(a, 'Orchideenfeld', 'Gegner im Feld nehmen Schaden.', { steps: step(a, 0, { dps: 4 }) }),
      W: (a) => set(a, 'Orchideenwirbel', 'Hinterlässt ein kleines Sporenfeld.', { leave: { r: 1.4, dur: 1.5, status: ['slow', 0.3], fx: 'roots' } }),
      E: (a) => set(a, 'Orchideenschleier', 'Blendet auch Gegner um das Ziel.', { steps: step(a, 0, { splash: { r: 2, status: ['blind', 2] } }) }),
      R: (a) => set(a, 'Orchideenorkan', 'Getroffene sind danach 1,5 s langsamer.', { steps: step(a, 1, { status: ['slow', 1.5], statusChance: 1 }) }),
    },
    {
      A: (a) => set(a, 'Kaiserstaub', 'Verlangsamte Ziele nehmen 10 % mehr Schaden.', each(a, { vsSlow: 1.1 })),
      Q: (a) => set(a, 'Kaiserinnengarten', 'Wer 2 s im Feld bleibt, wird festgewurzelt.', { steps: step(a, 0, { after: { t: 2, status: ['root', 0.8] } }) }),
      W: (a) => set(a, 'Kaiserflug', '1 s lang immun gegen Verlangsamung und Festhalten.', { ccImmune: 1 }),
      E: (a) => set(a, 'Kaiserschleier', 'Blendung hält 3 s.', { steps: step(a, 0, { status: ['blind', 3], splash: { r: 2, status: ['blind', 3] } }) }),
      R: (a) => set(a, 'Blütenapokalypse', 'Eine zweite Welle zieht erneut zur Mitte.', { steps: [...a.steps, { ...a.steps[0], at: 1.5 }, { ...a.steps[1], at: 2.2, damage: 7 }] }),
    },
  ],
  // Himmelsqualle → Brisenqualle → Himmelsmeduse → Sturmnebelqualle
  35: [
    {
      A: (a) => ren(a, 'Brisennessel'),
      Q: (a) => set(a, 'Brisenregen', 'Stärkere Heilung.', { steps: step(a, 0, { amount: 0.115 }) }),
      W: (a) => ren(a, 'Brisengleiter'),
      E: (a) => set(a, 'Brisenblase', 'Größerer Schild für Verbündete.', { steps: step(a, 1, { shield: 0.06 }) }),
      R: (a) => set(a, 'Brisenschwall', 'Stärkere Heilung.', { steps: step(a, 0, { heal: 0.07 }) }),
    },
    {
      A: (a) => set(a, 'Medusennessel', 'Größerer Schild; die Nessel trifft auch einen zweiten Gegner.', { ...each(a, { shieldAlly: { amount: 0.04, dur: 2 } }), ...proc(a, { every: 1, bounce: { n: 1, r: 3.5, mul: 0.5 } }) }),
      Q: (a) => set(a, 'Medusenquell', 'Entfernt zusätzlich eine Verlangsamung.', { steps: step(a, 0, { cleanse: true }) }),
      W: (a) => set(a, 'Medusengleiter', 'Bei Ankunft bekommen beide einen Schild.', { steps: step(a, 0, { then: [{ ...a.steps[0].then[0], shield: 0.06 }] }) }),
      E: (a) => set(a, 'Medusenblase', 'Weggestoßene sind 1 s verlangsamt.', { steps: step(a, 0, { status: ['slow', 1], statusChance: 1 }) }),
      R: (a) => set(a, 'Medusenschwall', 'Noch mehr Heilung.', { steps: step(a, 0, { heal: 0.08 }) }),
    },
    {
      A: (a) => set(a, 'Sturmnessel', 'Jeder 4. Treffer auf dasselbe Ziel blendet 1 s.', each(a, { stackStatus: { n: 4, status: ['blind', 1] } })),
      Q: (a) => set(a, 'Sturmquell', 'Springt danach auf einen zweiten Verbündeten über.', { steps: step(a, 0, { jump: 0.5 }) }),
      W: (a) => set(a, 'Sturmgleiter', 'Zweimal einsetzbar.', { recast: { window: 3 } }),
      E: (a) => set(a, 'Sturmblase', 'Weggestoßene sind kurz betäubt.', { steps: step(a, 0, { status: ['stun', 0.5], statusChance: 1 }) }),
      R: (a) => set(a, 'Sturmnebel', 'Verbündete nehmen weniger Schaden, Gegner sind stärker verlangsamt.', { steps: step(a, 0, { allyGuard: 0.8, status: ['slow', 0.3] }) }),
    },
  ],
  // Kiesboxer → Steinprügler → Felskoloss → Titanfaust
  41: [
    { A: (a) => ren(a, 'Prüglerdeckung'), Q: (a) => ren(a, 'Prügelfäuste'), W: (a) => ren(a, 'Prüglersatz'), E: (a) => ren(a, 'Prüglerblock'), R: (a) => ren(a, 'Steinhagel') },
    {
      A: (a) => set(a, 'Kolossdeckung', 'Nach einem erlittenen Treffer 30 % stärker.', each(a, { onHurt: { mul: 1.3, dur: 3 } })),
      Q: (a) => set(a, 'Felsfäuste', 'Fünf Schläge.', { steps: step(a, 0, { hits: 5, muls: [1, 1, 1, 1.2, 1.2] }) }),
      W: (a) => set(a, 'Felssprung', 'Die Landung verlangsamt nahe Gegner.', { steps: step(a, 0, { then: [{ k: 'area', center: 'self', radius: 1.8, damage: 0, status: ['slow', 1] }] }) }),
      E: (a) => set(a, 'Felsblock', 'Der Konter betäubt 0,5 s.', { steps: step(a, 0, { stun: 0.5 }) }),
      R: (a) => set(a, 'Felshagel', 'Sieben Brocken.', { steps: step(a, 0, { angles: rocks(7), seqGap: 0.3 }) }),
    },
    {
      A: (a) => set(a, 'Titandeckung', 'Der Bonus-Schlag stößt zurück.', each(a, { onHurt: { mul: 1.3, dur: 3, kb: true } })),
      Q: (a) => set(a, 'Titanfäuste', 'Der letzte Schlag wirft hoch.', { steps: step(a, 0, { lastStatus: ['knockup', 0.6] }) }),
      W: (a) => set(a, 'Titansatz', 'Sofort wieder bereit, wenn das Ziel innerhalb von 3 s besiegt wird.', { steps: step(a, 0, { resetWindow: 3 }) }),
      E: (a) => set(a, 'Titanblock', 'Die Hälfte des geblockten Schadens wird zum Schild.', { steps: step(a, 0, { shieldFromBlocked: 0.5 }) }),
      R: (a) => set(a, 'Titanhagel', 'Geröll verlangsamt; zum Schluss ein riesiger Brocken.', {
        steps: [...step(a, 0, { leave: { dur: 2, status: ['slow', 0.3], fx: 'dust' } }), { k: 'area', at: 2.4, center: 'front', dist: 4, radius: 2, damage: 18, fx: 'quake', warn: false }] }),
    },
  ],
  // Phantomritter → Nebelpaladin → Phantomfeldherr → Spukkaiser
  58: [
    { A: (a) => ren(a, 'Nebelklinge'), Q: (a) => ren(a, 'Nebeltausch'), W: (a) => ren(a, 'Nebelmarke'), E: (a) => ren(a, 'Nebelpanzer'), R: (a) => ren(a, 'Nebelurteil') },
    {
      A: (a) => set(a, 'Feldherrnklinge', 'Rüstung schwächen schon jeden 4. Treffer.', proc(a, { every: 4 })),
      Q: (a) => set(a, 'Feldherrntausch', '5 m Reichweite, kürzere Vorwarnung.', { steps: step(a, 0, { range: 5, delay: 0.25 }), indicator: line(5) }),
      W: (a) => set(a, 'Feldherrnmarke', 'Bei Ankunft länger festgehalten.', { recastSteps: [{ ...a.recastSteps[0], rootOnHit: 0.8 }] }),
      E: (a) => set(a, 'Feldherrnpanzer', 'Stärkerer Rückschlag, auch gegen Fernkämpfer.', { steps: step(a, 0, { reflect: 0.12, reflectAll: true }) }),
      R: (a) => set(a, 'Feldherrnurteil', '25 % des Schadens werden geteilt.', { steps: step(a, 1, { share: 0.25 }) }),
    },
    {
      A: (a) => set(a, 'Kaiserklinge', 'Mehr Heilung bei kontrollierten Zielen.', each(a, { healVsCC: { amount: 0.05, cd: 6 } })),
      Q: (a) => set(a, 'Spuktausch', 'Der Getauschte ist länger verlangsamt.', { steps: step(a, 0, { status: ['slow', 1.5] }) }),
      W: (a) => set(a, 'Spukmarke', 'Markiert bis zu zwei Gegner.', { steps: step(a, 0, { n: 2 }) }),
      E: (a) => set(a, 'Spukpanzer', 'Zusätzlich 2 s immun gegen Betäubung.', { steps: step(a, 0, { stunImmune: 2 }) }),
      R: (a) => set(a, 'Spukurteil', 'Kette hält 6 s; wer sich losreißt, wird betäubt.', { steps: step(a, 1, { dur: 6, snap: { r: 6, stun: 1 } }) }),
    },
  ],
  // Stromreiher → Knisterreiher → Hochvoltreiher → Blitzkranich
  65: [
    { A: (a) => ren(a, 'Knisterfeder'), Q: (a) => ren(a, 'Knisterblitz'), W: (a) => ren(a, 'Knistersprung'), E: (a) => ren(a, 'Knisterlinie'), R: (a) => ren(a, 'Knisterflug') },
    {
      A: (a) => set(a, 'Hochvoltfeder', 'Nachschlag schon jeden 4. Treffer.', proc(a, { every: 4 })),
      Q: (a) => set(a, 'Hochvoltkette', 'Springt auf vier Gegner.', { steps: step(a, 0, { n: 4 }) }),
      W: (a) => set(a, 'Hochvoltsprung', 'Hinterlässt ein Funkenfeld.', { leave: { r: 1.3, dur: 1.5, dps: 5, fx: 'sparktrail' } }),
      E: (a) => set(a, 'Hochvoltlinie', 'Fünf Stöße.', { steps: pulses(5) }),
      R: (a) => set(a, 'Hochvoltflug', 'Stärkere Funkenmarken.', { steps: step(a, 1, { damage: 9 }) }),
    },
    {
      A: (a) => set(a, 'Kranichfeder', 'Nachschlag springt auf zwei Gegner.', proc(a, { bounce: { n: 2, r: 4, mul: 0.35 } })),
      Q: (a) => set(a, 'Kranichblitz', 'Springt auf bis zu fünf Gegner und zurück aufs erste Ziel.', { steps: step(a, 0, { n: 5, back: 0.3 }) }),
      W: (a) => set(a, 'Kranichsprung', 'Zweimal einsetzbar.', { recast: { window: 3 } }),
      E: (a) => set(a, 'Blitzlinie', 'Der letzte Stoß betäubt.', { steps: pulses(5, { status: ['stun', 0.5], statusChance: 1 }) }),
      R: (a) => set(a, 'Gewitterflug', 'Längerer Strahl; die Marken betäuben.', { steps: [step(a, 0, { len: 14 })[0], { ...a.steps[1], n: 5, d1: 13, status: ['stun', 0.5], statusChance: 1 }], indicator: line(14, 1.6) }),
    },
  ],
  // Korallendrache → Perlendrache → Korallenfürst → Ozeandrache
  76: [
    { A: (a) => ren(a, 'Perlhornstoß'), Q: (a) => ren(a, 'Perlsog'), W: (a) => ren(a, 'Perlhaken'), E: (a) => ren(a, 'Perlriff'), R: (a) => ren(a, 'Perlorkan') },
    {
      A: (a) => set(a, 'Fürstenhorn', 'Stärkere Verlangsamung.', proc(a, { status: ['slow', 1] })),
      Q: (a) => set(a, 'Fürstensog', 'Größerer Strudel.', { steps: [{ ...a.steps[0], radius: 4 }, { ...a.steps[1], radius: 4 }], indicator: pt(7, 4) }),
      W: (a) => set(a, 'Fürstenhaken', 'Weiterer Zug (6 m).', { steps: step(a, 0, { dist: 6, maxDist: 6 }), castRange: 6, indicator: pt(6, 1.8) }),
      E: (a) => set(a, 'Fürstenriff', 'Die Wand hält 4 s.', { steps: step(a, 0, { dur: 4 }) }),
      R: (a) => set(a, 'Fürstenorkan', 'Hält 5 s.', { steps: step(a, 0, { dur: 5 }) }),
    },
    {
      A: (a) => set(a, 'Ozeanhorn', 'Stößt weiter zurück.', proc(a, { kb: 6.4 })),
      Q: (a) => set(a, 'Ozeansog', 'Gegner in der Mitte werden festgehalten.', { steps: [...a.steps, { k: 'area', at: 1.6, center: 'point', radius: 1.3, damage: 0, status: ['root', 0.6] }] }),
      W: (a) => set(a, 'Ozeanhaken', 'Bei Ankunft werden nahe Gegner zu dir gezogen.', { steps: step(a, 0, { then: [{ k: 'area', center: 'self', radius: 3, damage: 6, pull: 8 }] }) }),
      E: (a) => set(a, 'Ozeanriff', 'Die Wand blockt zusätzlich Geschosse.', { steps: step(a, 0, { block: true }) }),
      R: (a) => set(a, 'Ozeansturm', 'Die Spirale wandert in Zielrichtung; längerer Hochwurf.', { steps: step(a, 0, { drift: 1, endBurst: { status: ['knockup', 1], fx: 'geyser' } }) }),
    },
  ],
  // Schneeeule → Reifkauz → Kristalleule → Schneefederkaiser
  85: [
    { A: (a) => ren(a, 'Reiffeder'), Q: (a) => ren(a, 'Reifpfeil'), W: (a) => ren(a, 'Reifgleiten'), E: (a) => ren(a, 'Reiffächer'), R: (a) => ren(a, 'Reifstille') },
    {
      A: (a) => set(a, 'Kristallfeder', 'Verlangsamt schon jeden 3. Treffer.', proc(a, { every: 3 })),
      Q: (a) => set(a, 'Kristallpfeil', 'Durchbohrt den ersten Gegner.', { steps: step(a, 0, { pierce1: true }) }),
      W: (a) => set(a, 'Kristallgleiten', 'Am Startpunkt bleibt eine Eisfeder, die den nächsten Gegner trifft.', { leave: { r: 1.2, dur: 3, fx: 'frostfield', onEnter: { damage: 6, status: ['gust', 1] } } }),
      E: (a) => set(a, 'Kristallfächer', 'Fünf Federn.', { steps: step(a, 0, { n: 5, spread: 0.18 }) }),
      R: (a) => set(a, 'Kristallstille', 'Sturm hält länger und ist größer.', { steps: step(a, 0, { dur: 6, radius: 4.6 }), indicator: pt(8, 4.6) }),
    },
    {
      A: (a) => set(a, 'Kaiserfeder', 'Aus großer Entfernung 25 % mehr Schaden.', each(a, { far: { frac: 0.7, mul: 1.25 } })),
      Q: (a) => set(a, 'Kaiserpfeil', 'Friert 1 s ein und zerspringt in drei Splitter.', { steps: step(a, 0, { far: { d: 6, mul: 1.35, status: ['freeze', 1] }, proc: { split: { n: 3, mul: 0.3 } } }) }),
      W: (a) => set(a, 'Kaisergleiten', 'Zweimal einsetzbar.', { recast: { window: 3 } }),
      E: (a) => set(a, 'Kaiserfächer', 'Drei Treffer frieren das Ziel ein.', { steps: step(a, 0, { stack: { key: 'ff', at: { n: 3, status: ['freeze', 0.8] } } }) }),
      R: (a) => set(a, 'Ewiger Winter', 'Noch mehr Schutz; wer 2 s im Sturm bleibt, friert ein.', { steps: step(a, 0, { projShield: 0.6, after: { t: 2, status: ['freeze', 1] } }) }),
    },
  ],
  // Ringermuffel → Kampfwidder → Ringertitan → Hornchampion
  93: [
    { A: (a) => ren(a, 'Kampfstöße'), Q: (a) => ren(a, 'Kampfgriff'), W: (a) => ren(a, 'Kampfanlauf'), E: (a) => ren(a, 'Kampfruhe'), R: (a) => ren(a, 'Kampfwurf') },
    {
      A: (a) => set(a, 'Titanstöße', 'Bonus bis 20 %.', each(a, { stackSame: { per: 0.04, max: 0.2 } })),
      Q: (a) => set(a, 'Titangriff', 'Hält 1,3 s; du ziehst das Ziel langsam mit.', { steps: step(a, 0, { dur: 1.3, drag: true }) }),
      W: (a) => set(a, 'Titananlauf', 'Durchquerte Gegner werden weggestoßen.', { steps: step(a, 0, { kb: 4 }) }),
      E: (a) => set(a, 'Titanruhe', 'Endet mit einer Schockwelle.', { steps: step(a, 0, { endBurst: { r: 2.5, damage: 9, kb: 4 } }) }),
      R: (a) => set(a, 'Titanwurf', 'Wirft 6 m weit; mehr Schaden an der Landestelle.', { steps: step(a, 0, { dist: 6, splashMul: 0.62 }), indicator: line(6) }),
    },
    {
      A: (a) => set(a, 'Championstöße', 'Bei vollem Bonus verlangsamt jeder Treffer.', each(a, { stackSame: { per: 0.04, max: 0.2, fullStatus: ['gust', 1] } })),
      Q: (a) => set(a, 'Championgriff', 'Endet mit einem Kopfstoß, der betäubt.', { steps: step(a, 0, { end: { damage: 8, stun: 0.5 } }) }),
      W: (a) => set(a, 'Championanlauf', 'Der erste getroffene Gegner wird mitgeschoben.', { steps: step(a, 0, { carry: true, carryMax: 1 }) }),
      E: (a) => set(a, 'Championruhe', 'Zusätzlich immun gegen Rückstoß.', { steps: step(a, 0, { kbImmune: 2.5 }) }),
      R: (a) => set(a, 'Championwurf', 'Nochmal drücken: zweiter Wurf in eine Richtung deiner Wahl.', {
        recast: { window: 1.5 }, recastSteps: [{ k: 'rethrow', at: 0.1, dist: 4, damage: 12, stun: 0.8, splashR: 2, splashMul: 0.5 }] }),
    },
  ],
};

// Platzhalter-Figuren bis zu deinen 3D-Modellen: vorhandener Körperbau + eigene Farben
export const LOOKS_W1 = {
  2: { plan: 'quad', variant: 'lizard', bodyId: 'newt', body: '#3a2a26', belly: '#ff9a4a', dark: '#1e1412', accent: '#ff5a1f', extra: '#ffb030', eye: '#1a0c06', iris: '#ffcf3a', glow: '#ff6a2a' },
  11: { plan: 'quad', variant: 'fox', bodyId: 'otter', body: '#3a6ad8', belly: '#e8f4ff', dark: '#1a2f6a', accent: '#4cc3ff', eye: '#141a2a', iris: '#2a7ad8', tails: [1, 1], glow: '#4cc3ff' },
  23: { plan: 'bird', bodyId: 'moth', body: '#f2a6d8', belly: '#fff0fa', dark: '#8a3a7a', accent: '#8fe06a', extra: '#ffd23f', eye: '#1c120c', iris: '#c04aa8' },
  35: { plan: 'ghost', bodyId: 'jelly', body: '#b8a8f0', belly: '#ece6ff', dark: '#6a5ab8', accent: '#ff9ad8', eye: '#2a4a9a', iris: '#6a8aff' },
  41: { plan: 'golem', bodyId: 'boxer', body: '#a07850', belly: '#c8a074', dark: '#5a4028', accent: '#d8a04a', extra: '#a0a09a', eye: '#1a1a1a', iris: '#ffb02a', glow: '#d8a04a' },
  58: { plan: 'golem', bodyId: 'knight', body: '#8a8fa0', belly: '#b8bccb', dark: '#2a2838', accent: '#9a7bff', extra: '#c9b8ff', eye: '#0c0818', iris: '#b58cff', glow: '#9a7bff' },
  65: { plan: 'bird', bodyId: 'heron', body: '#3a3a44', belly: '#e8e0c8', dark: '#1a1a20', accent: '#ffd23a', extra: '#ffffff', eye: '#1a1408', iris: '#3a7ad8' },
  76: { plan: 'quad', variant: 'dragon', bodyId: 'serpent', body: '#3ab0a8', belly: '#d8f4ec', dark: '#1a5a5a', accent: '#ff7a6a', extra: '#ffb0a0', eye: '#1a0c0c', iris: '#2a9ad8' },
  85: { plan: 'bird', bodyId: 'owl', body: '#f4f8ff', belly: '#ffffff', dark: '#8aa0c0', accent: '#8fdcff', extra: '#d8ecff', eye: '#16202c', iris: '#ffcf3a' },
  93: { plan: 'quad', variant: 'deer', bodyId: 'ram', body: '#a07850', belly: '#e8d8c0', dark: '#4a3420', accent: '#d8c8a0', eye: '#1c120c', iris: '#8a5a2a' },
};

export const W1_IDS = [2, 11, 23, 35, 41, 58, 65, 76, 85, 93];

// Seltenheit = Stärke (vor allem Effekte, nur etwas Werte): Selten +3 %, Episch +6 %
export const RARITY_MUL = { 'Häufig': 1, 'Selten': 1.03, 'Episch': 1.06, 'Legendär': 1.1, 'Mythisch': 1.14 };
// Preise nach Seltenheit (Kristalle)
export const RARITY_PRICE = { 'Häufig': 100, 'Selten': 140, 'Episch': 190, 'Legendär': 260, 'Mythisch': 320 };
// Seltenheits-Punkte für faire KI-Teams
export const RARITY_POINTS = { 'Häufig': 1, 'Selten': 2, 'Episch': 3, 'Legendär': 4, 'Mythisch': 5 };
