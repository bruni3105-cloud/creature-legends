// Entwicklungs-Varianten der Attacken (Stufe 1–3 laut deiner Attackenliste, Projekt: attackenliste-40-formen.md).
// Jede Stufe baut auf der vorherigen auf: Was in Stufe 1 dazukommt, bleibt in Stufe 2 und 3 erhalten.
// Werte auf 100 Leben ausgelegt (im Spiel × 5). Die Entwicklungsstufe macht Schaden zusätzlich stärker (STAGES in creatures.js).

// Hilfen: Fähigkeit kopieren und ändern, einzelnen Schritt ändern
import { EVO_W1 } from './wave1.js';
import { EVO_W2 } from './wave2.js';
import { EVO_W3 } from './wave3.js';

const clone = (o) => JSON.parse(JSON.stringify(o));
const set = (ab, name, desc, extra = {}) => ({ ...clone(ab), name, desc, ...extra });
const step = (ab, i, patch) => { const s = clone(ab.steps); s[i] = { ...s[i], ...patch }; return s; };

// Grundangriff mit Sonder-Effekt bei jedem n-ten Treffer
const A = (ab, name, desc, proc, extra = {}) => set(ab, name, desc, { proc: { ...(ab.proc || {}), ...proc }, ...extra });

// Pro Kreatur: drei Stufen, je Taste eine Funktion (vorherige Fähigkeit → neue Fähigkeit)
const EVO = {
  // ---------- Flammfuchs → Glutrenner → Brandmähner → Sonnenfennrik ----------
  1: [
    {
      A: (a) => A(a, 'Glutbiss', 'Stärkere Glut; jeder dritte Treffer entzündet 2 s.', { every: 3, status: ['burn', 2] }, { damage: 14 }),
      Q: (a) => set(a, 'Flammennova', 'Größere Explosion; Getroffene brennen 2 s.', { steps: step(a, 0, { radius: 3, status: ['burn', 2], statusChance: 1 }), indicator: { ...a.indicator, radius: 3 } }),
      W: (a) => set(a, 'Glutschritt', 'Längerer Sprint mit kurzem brennendem Streifen.', { distance: 5.2, trail: { dur: 1.5, dps: 6, r: 0.8, fx: 'firetrail', status: ['burn', 1] }, indicator: { ...a.indicator, len: 5.2 } }),
      E: (a) => set(a, 'Hitzeschild', 'Weniger Schaden; Nahkampf-Angreifer verbrennen.', { steps: step(a, 0, { thorns: { status: ['burn', 2], dmg: 4 } }) }),
      R: (a) => set(a, 'Feuerfächer', 'Breiterer Kegel, entzündet alle Getroffenen.', { steps: step(a, 0, { half: 0.7 }), indicator: { ...a.indicator, half: 0.7 } }),
    },
    {
      A: (a) => A(a, 'Brandkrallen', 'Dritter Treffer löst zusätzlich eine kleine Feuerexplosion aus.', { splash: { r: 1.6, mul: 0.5 } }),
      Q: (a) => set(a, 'Infernonova', 'Verlangsamt zusätzlich 1,5 s; ein Brand bleibt zurück.', {
        steps: [...step(a, 0, { slow: 1.5 }), { k: 'zone', at: 0.4, center: 'point', radius: 2.4, dur: 2, dps: 5, status: ['burn', 1], fx: 'firetrail' }] }),
      W: (a) => set(a, 'Aschesprung', 'Sprint durch Hindernisse; nächste Attacke macht mehr Schaden.', { ghost: true, nextHit: 1.4 }),
      E: (a) => set(a, 'Brandpanzer', 'Stärkere Schadensminderung, danach kurz schneller.', { steps: step(a, 0, { mul: 0.4, afterSpeed: { mul: 1.3, dur: 1.5 } }) }),
      R: (a) => set(a, 'Feuerschwall', 'Zwei Feuerkegel hintereinander, der zweite schwächer.', { steps: [...a.steps, { ...a.steps[0], at: 0.55, damage: a.steps[0].damage * 0.55 }] }),
    },
    {
      A: (a) => A(a, 'Sonnenklaue', 'Dritter Treffer durchschlägt das Ziel und trifft ein zweites dahinter.', { pierce: true }),
      Q: (a) => set(a, 'Sonneninferno', 'Zwei Explosionswellen, die zweite nach 0,6 s.', { steps: [...a.steps, { ...a.steps[0], at: a.steps[0].at + 0.6, warn: false }] }),
      W: (a) => set(a, 'Sonnenblitz', 'Zwei Sprints innerhalb von 3 s; der zweite ohne Brandspur.', { recast: { window: 3 } }),
      E: (a) => set(a, 'Sonnenwall', 'Schadensminderung plus 1 s Schutz gegen Verlangsamung.', { steps: step(a, 0, { frostres: 1 }) }),
      R: (a) => set(a, 'Sonnenfächer', 'Drei Feuerwellen; die letzte hinterlässt 2 s eine Brandzone.', {
        steps: [...a.steps, { ...a.steps[0], at: 0.95, damage: a.steps[0].damage * 0.5 },
          { k: 'zone', at: 1, center: 'front', dist: 3.5, radius: 2.4, dur: 2, dps: 7, status: ['burn', 1], fx: 'firetrail' }] }),
    },
  ],
  // ---------- Kickfuchs → Trittjäger → Kampffuchs → Klingenstürmer ----------
  94: [
    {
      A: (a) => A(a, 'Jägertritt', 'Dritter Treffer gibt 1,5 s mehr Tempo.', { speedSelf: { mul: 1.3, dur: 1.5 } }),
      Q: (a) => set(a, 'Doppelkick', 'Zwei schnelle Kreisangriffe, der zweite schwächer.', { steps: [...a.steps, { ...a.steps[0], at: 0.45, damage: a.steps[0].damage * 0.55, kb: 1 }] }),
      W: (a) => set(a, 'Jägersprung', 'Weiterer Sprung; Treffer markiert das Ziel 3 s.', { steps: step(a, 0, { dist: 6, mark: 3 }), indicator: { ...a.indicator, len: 6 } }),
      E: (a) => set(a, 'Konterhieb', 'Erfolgreicher Konter verlangsamt den Angreifer 1 s.', { steps: step(a, 0, { slow: 1 }) }),
      R: (a) => set(a, 'Jagdfinale', 'Treffer stößt das Ziel zurück.', { steps: step(a, 0, { kb: 9 }) }),
    },
    {
      A: (a) => A(a, 'Kampfkombination', 'Dritter Treffer enthält einen schwächeren Folgetritt.', { follow: { mul: 0.5 } }),
      Q: (a) => set(a, 'Sturmkick', 'Der letzte Tritt verlangsamt 1 s.', { steps: step(a, a.steps.length - 1, { status: ['slow', 1], statusChance: 1 }) }),
      W: (a) => set(a, 'Kampfstoß', 'Bei markiertem Ziel kurze Verlangsamung nach dem Treffer.', { steps: step(a, 0, { slowIfMarked: 1 }) }),
      E: (a) => set(a, 'Kampfreflex', 'Erfolgreicher Konter gibt einen kleinen Schild.', { steps: step(a, 0, { shield: 0.1 }) }),
      R: (a) => set(a, 'Drachenstoß', 'Treffer wirft das Ziel 0,6 s hoch.', { steps: step(a, 0, { knockup: 0.6 }) }),
    },
    {
      A: (a) => A(a, 'Klingenkick', 'Dritter Treffer sendet eine Druckwelle hinter das Ziel.', { behind: { len: 3, width: 1.6, mul: 0.6 } }),
      Q: (a) => set(a, 'Klingenwirbel', 'Drei Treffer; der letzte mit mehr Reichweite.', { steps: [...a.steps, { ...a.steps[0], at: 0.75, radius: 3.4, damage: a.steps[0].damage * 0.6, status: ['slow', 1], statusChance: 1 }] }),
      W: (a) => set(a, 'Sturmsprung', 'Treffer auf markiertem Ziel setzt die Abklingzeit zum Teil zurück.', { steps: step(a, 0, { refundIfMarked: 0.5 }) }),
      E: (a) => set(a, 'Meisterkonter', 'Erfolgreicher Konter gibt 1,5 s schnellere Angriffe.', { steps: step(a, 0, { haste: 1.5 }) }),
      R: (a) => set(a, 'Klingensturmfinale', 'Durchbruch trifft alle auf dem Weg; Zusatzschaden am markierten Ziel.', { steps: step(a, 0, { stopOnHit: false, markedBonus: 1.4 }) }),
    },
  ],
  // ---------- Korallisk → Korallenmolch → Riffbasilisk → Abyssalorall ----------
  12: [
    {
      A: (a) => A(a, 'Riffspritzer', 'Jeder dritte Treffer verlangsamt 0,6 s.', { every: 3, status: ['slow', 0.6] }),
      Q: (a) => set(a, 'Korallenwelle', 'Größerer Heilkreis mit Heilung über 2 s.', { steps: step(a, 0, { radius: 3, hot: { amount: 0.06, dur: 2 } }), indicator: { ...a.indicator, radius: 3 } }),
      W: (a) => set(a, 'Korallensog', 'Größerer Sog, Gegner werden weiter gezogen.', { steps: step(a, 0, { radius: 3, pullSpeed: 4.2 }), indicator: { ...a.indicator, radius: 3 } }),
      E: (a) => set(a, 'Riffschild', 'Schilde halten 3 s; Geschützte laufen kurz schneller.', { steps: step(a, 0, { dur: 3, speed: { mul: 1.25, dur: 1.5 } }) }),
      R: (a) => set(a, 'Ozeansegen', 'Größerer Heilradius, danach 2 s schneller.', { steps: step(a, 0, { radius: 4.8, speed: { mul: 1.25, dur: 2 } }), indicator: { ...a.indicator, radius: 4.8 } }),
    },
    {
      A: (a) => A(a, 'Perlenstrahl', 'Dritter Treffer springt auf einen zweiten Gegner über.', { bounce: { n: 1, r: 4, mul: 0.6 } }),
      Q: (a) => set(a, 'Riffheilung', 'Die Heilung entfernt Verlangsamungen.', { steps: step(a, 0, { cleanse: true }) }),
      W: (a) => set(a, 'Riffstrudel', 'Der Sog pulsiert zweimal.', { steps: [...a.steps, { ...a.steps[0], at: 0.7 }] }),
      E: (a) => set(a, 'Basiliskenpanzer', 'Schilde schwächen zusätzlich den ersten Kontroll-Effekt.', { steps: step(a, 0, { ccHalf: true }) }),
      R: (a) => set(a, 'Tiefenbund', 'Geheilte bekommen zusätzlich einen kurzen Schild.', { steps: step(a, 0, { shield: { amount: 0.1, dur: 2 } }) }),
    },
    {
      A: (a) => A(a, 'Tiefenperle', 'Dritter Treffer heilt den nächsten verletzten Verbündeten.', { healAlly: 0.03 }),
      Q: (a) => set(a, 'Abyssalsegen', 'Heilt sofort und hinterlässt 3 s ein Heilfeld.', { steps: [...a.steps, { k: 'zone', at: 0.3, center: 'point', radius: 3, dur: 3, heal: 0.03, fx: 'healfield' }] }),
      W: (a) => set(a, 'Tiefenstrudel', 'Nach dem zweiten Puls werden Gegner 0,5 s festgehalten.', { steps: [...a.steps, { k: 'area', at: 1.5, center: 'point', radius: a.steps[0].radius, damage: 0, status: ['root', 0.5], statusChance: 1, fx: 'rootRing' }] }),
      E: (a) => set(a, 'Abyssalpanzer', 'Schilde heilen beim Ablaufen den Träger.', { steps: step(a, 0, { onExpire: { heal: 0.05 } }) }),
      R: (a) => set(a, 'Abyssalkrone', 'Drei sanfte Heilpulse in 3 s; Schild beim ersten Puls.', {
        steps: [a.steps[0], { ...a.steps[0], at: 1.3, amount: 0.08, guard: null, shield: null, speed: null }, { ...a.steps[0], at: 2.3, amount: 0.08, guard: null, shield: null, speed: null }] }),
    },
  ],
  // ---------- Wurzelgolem → Wurzelhüter → Mooskoloss → Waldfürst ----------
  24: [
    {
      A: (a) => A(a, 'Wurzelfaust', 'Jeder dritte Schlag verlangsamt das Ziel kurz.', { every: 3, status: ['slow', 1] }),
      Q: (a) => set(a, 'Rankenstoß', 'Größerer Bereich, 0,9 s Festhalten.', { steps: step(a, 0, { radius: 2.3, status: ['root', 0.9] }), indicator: { ...a.indicator, radius: 2.3 } }),
      W: (a) => set(a, 'Hüteransturm', 'Längerer Vorstoß, kurzer Schild beim Treffen.', { steps: step(a, 0, { dist: 5.5, shieldOnHit: 0.08 }), indicator: { ...a.indicator, len: 5.5 } }),
      E: (a) => set(a, 'Hüterborke', 'Mehr Widerstand plus kleiner Schild.', { steps: [...a.steps, { k: 'shield', at: 0, amount: 0.08, dur: 3 }] }),
      R: (a) => set(a, 'Rankengefängnis', 'Größerer Kreis, 1 s Festhalten.', { steps: [{ ...a.steps[0], radius: 4.2 }, { ...a.steps[1], radius: 2.6, status: ['root', 1.4] }], indicator: { ...a.indicator, radius: 4.2 } }),
    },
    {
      A: (a) => A(a, 'Mooshammer', 'Dritter Schlag trifft auch Gegner hinter dem Ziel.', { behind: { len: 2.5, width: 2, mul: 0.7 } }),
      Q: (a) => set(a, 'Urwurzel', 'Danach bleiben 2 s verlangsamende Ranken.', { steps: [...a.steps, { k: 'zone', at: 0.5, center: 'point', radius: 2.3, dur: 2, status: ['slow', 0.4], fx: 'roots' }] }),
      W: (a) => set(a, 'Kolossmarsch', 'Der Stoß verlangsamt Getroffene 1 s.', { steps: step(a, 0, { slowOnHit: 1 }) }),
      E: (a) => set(a, 'Kolossrinde', 'Die Abwehr hält nach einem Kontroll-Effekt noch 1 s.', { steps: step(a, 0, { keepOnCC: 1 }) }),
      R: (a) => set(a, 'Urwaldgriff', 'Hinterlässt 3 s ein verlangsamendes Wurzelfeld.', { steps: [...a.steps, { k: 'zone', at: 0.9, center: 'point', radius: 3, dur: 3, status: ['slow', 0.4], fx: 'roots' }] }),
    },
    {
      A: (a) => A(a, 'Waldhammer', 'Jeder dritte Schlag gibt einen kleinen Schild.', { shieldSelf: { amount: 0.05, dur: 2 } }),
      Q: (a) => set(a, 'Kronenwurzel', 'Zwei versetzte Wurzelschläge; nur der erste hält fest.', { steps: [...a.steps, { ...a.steps[0], at: 0.85, offset: 1.6, status: null, statusChance: 0, warn: false }] }),
      W: (a) => set(a, 'Waldmarsch', 'Hinterlässt 2 s einen Weg, der Verbündete beschleunigt.', { steps: step(a, 0, { trail: { dur: 2, r: 1, allySpeed: { mul: 1.25, dur: 0.6 }, fx: 'leafpath' } }) }),
      E: (a) => set(a, 'Eichenherz', 'Teilt einen Teil des Schildes mit einem nahen Verbündeten.', { steps: step(a, 1, { share: { mul: 0.5, r: 5 } }) }),
      R: (a) => set(a, 'Herrscherwald', 'Zwei Wurzelpulse; der zweite macht Schaden, hält aber nicht fest.', { steps: [...a.steps, { ...a.steps[1], at: 1.6, status: null, statusChance: 0 }] }),
    },
  ],
  // ---------- Sturmfalke → Böenfalke → Sturmgreif → Himmelsadler ----------
  31: [
    {
      A: (a) => A(a, 'Böenfeder', 'Jeder vierte Pfeil ist schneller und macht mehr Schaden.', { every: 4, mul: 1.6, speed: 1.5 }),
      Q: (a) => set(a, 'Federregen', 'Fünf schmale Federn; je Ziel höchstens zwei Treffer.', { steps: step(a, 0, { n: 5, spread: 0.16, cap: 2, damage: a.steps[0].damage * 0.8 }), indicator: { ...a.indicator, n: 5, spread: 0.16 } }),
      W: (a) => set(a, 'Böensprung', 'Nach dem Sprung 1,5 s schneller.', { afterSpeed: { mul: 1.35, dur: 1.5 } }),
      E: (a) => set(a, 'Sturmfront', 'Breitere Front, stärkere Verlangsamung.', { steps: step(a, 0, { width: 4, status: ['mire', 1.5] }), indicator: { ...a.indicator, width: 4 } }),
      R: (a) => set(a, 'Orkanpfeil', 'Breiterer Windpfeil.', { steps: step(a, 0, { radius: 0.8 }) }),
    },
    {
      A: (a) => A(a, 'Greifenfeder', 'Jeder vierte Pfeil durchbohrt einen weiteren Gegner.', { pierce: true }),
      Q: (a) => set(a, 'Greifensalve', 'Die mittlere Feder durchdringt das erste Ziel.', { steps: step(a, 0, { pierceMid: true }) }),
      W: (a) => set(a, 'Greifenflug', 'Über Hindernisse; nächster Pfeil stärker.', { ghost: true, nextHit: 1.5 }),
      E: (a) => set(a, 'Greifenböe', 'Gegnerische Geschosse fliegen 2 s langsamer.', { steps: step(a, 0, { drag: 2 }) }),
      R: (a) => set(a, 'Greifenlanze', 'Der erste Gegner wird zurückgestoßen.', { steps: step(a, 0, { kbFirst: 8 }) }),
    },
    {
      A: (a) => A(a, 'Himmelsfeder', 'Jeder vierte Pfeil teilt sich nach dem Treffer in zwei Federn.', { split: { n: 2, mul: 0.4 } }),
      Q: (a) => set(a, 'Himmelsregen', 'Zwei schnell aufeinanderfolgende Salven.', { steps: [...a.steps, { ...a.steps[0], at: a.steps[0].at + 0.35 }] }),
      W: (a) => set(a, 'Adlerstoß', 'Der Sprung hinterlässt eine Böe, die Verfolger zurückschiebt.', { startGust: { r: 2.6, kb: 7 } }),
      E: (a) => set(a, 'Himmelswall', 'Die Windfront bleibt 1,5 s stehen und verlangsamt.', { steps: [...a.steps, { k: 'wallzone', at: 0.15, len: a.steps[0].len, width: a.steps[0].width, dur: 1.5, status: ['slow', 0.5], fx: 'windwall' }] }),
      R: (a) => set(a, 'Himmelsspalter', 'Drei parallele Windlanzen; die äußeren schwächer.', {
        steps: [a.steps[0], { ...a.steps[0], side: 1.4, damage: a.steps[0].damage * 0.55, kbFirst: 0 }, { ...a.steps[0], side: -1.4, damage: a.steps[0].damage * 0.55, kbFirst: 0 }] }),
    },
  ],
  // ---------- Sandmaul → Sandgräber → Dünenjäger → Wüstenverschlinger ----------
  42: [
    {
      A: (a) => A(a, 'Kiesbiss', 'Jeder dritte Treffer verlangsamt 0,7 s.', { every: 3, status: ['slow', 0.7] }),
      Q: (a) => set(a, 'Treibsand', 'Feld hält 3 s und zieht Gegner zur Mitte.', { steps: step(a, 0, { dur: 3, pullSpeed: 1.2 }) }),
      W: (a) => set(a, 'Gräbertunnel', 'Längerer Tunnel mit kleiner Sandspur.', { distance: 6, duration: 0.45, invuln: 0.5, trail: { dur: 2, r: 0.9, status: ['slow', 0.4], fx: 'sandfield' }, indicator: { ...a.indicator, len: 6 } }),
      E: (a) => set(a, 'Sandnebel', 'Größere Wolke, verlangsamt leicht.', { steps: [{ ...a.steps[0], radius: 3 }, { k: 'zone', at: 0.1, center: 'point', radius: 3, dur: 2.5, status: ['slow', 0.4], fx: 'none' }], indicator: { ...a.indicator, radius: 3 } }),
      R: (a) => set(a, 'Sandgefängnis', 'Größerer Krater, 1 s Festhalten.', { steps: [{ ...a.steps[0], radius: 4.2 }, { ...a.steps[1], radius: 2.6, status: ['root', 1] }], indicator: { ...a.indicator, radius: 4.2 } }),
    },
    {
      A: (a) => A(a, 'Dünenzahn', 'Dritter Treffer lässt eine kleine Sandwolke aufplatzen.', { cloud: { r: 1.5, dur: 1.5 } }),
      Q: (a) => set(a, 'Dünenfalle', 'Wer das Feld betritt, wird einmal 0,5 s festgehalten.', { steps: step(a, 0, { onEnter: { status: ['root', 0.5] } }) }),
      W: (a) => set(a, 'Dünentaucher', 'Beim Auftauchen werden nahe Gegner verlangsamt.', { emerge: { r: 2.5, status: ['slow', 0.6] } }),
      E: (a) => set(a, 'Dünenschleier', 'Die Wolke bleibt 3 s.', { steps: a.steps.map((s) => ({ ...s, dur: 3 })) }),
      R: (a) => set(a, 'Dünensturz', 'Danach fällt eine zweite Sandwelle herab.', { steps: [...a.steps, { k: 'area', at: 1.7, center: 'point', radius: 3, damage: 12, fx: 'geyser' }] }),
    },
    {
      A: (a) => A(a, 'Wüstensplitter', 'Dritter Treffer prallt auf ein zweites Ziel ab.', { bounce: { n: 1, r: 4, mul: 0.6 } }),
      Q: (a) => set(a, 'Wüstentrichter', 'Größeres Feld; zwei Sandpulse machen Schaden.', {
        steps: [{ ...a.steps[0], radius: 3.2 }, { k: 'area', at: 1, center: 'point', radius: 3.2, damage: 8, fx: 'quake' }, { k: 'area', at: 2, center: 'point', radius: 3.2, damage: 8, fx: 'quake' }],
        indicator: { ...a.indicator, radius: 3.2 } }),
      W: (a) => set(a, 'Wüstenbruch', 'Beim Auftauchen eine Stoßwelle mit Schaden.', { emerge: { ...a.emerge, damage: 12, kb: 4 } }),
      E: (a) => set(a, 'Wüstenfinsternis', 'Die Wolke deckt einen größeren Bereich ab.', { steps: a.steps.map((s) => ({ ...s, radius: 3.8 })), indicator: { ...a.indicator, radius: 3.8 } }),
      R: (a) => set(a, 'Wüstenmaul', 'Der Krater pulsiert dreimal; nur der erste hält fest.', {
        steps: [...a.steps, { k: 'area', at: 2.3, center: 'point', radius: 3, damage: 8, status: ['slow', 1], statusChance: 1, fx: 'geyser' }] }),
    },
  ],
  // ---------- Nebelgeist → Schleiergeist → Nebelseele → Ätherkönig ----------
  51: [
    {
      A: (a) => A(a, 'Schleierfunke', 'Jeder dritte Treffer markiert das Ziel 3 s.', { every: 3, mark: 3 }),
      Q: (a) => set(a, 'Schleierkreis', 'Nebel bleibt 2 s, zwei Schadenspulse.', { steps: [...a.steps, { ...a.steps[0], at: a.steps[0].at + 1, damage: a.steps[0].damage * 0.5, warn: false }] }),
      W: (a) => set(a, 'Schleiersprung', 'Nach dem Schritt 1 s schwer anzuvisieren.', { veil: 1 }),
      E: (a) => set(a, 'Schleierfessel', 'Längere Kette, 0,8 s Festhalten.', { steps: step(a, 0, { range: 10.5, status: ['root', 0.8] }), indicator: { ...a.indicator, len: 10.5 } }),
      R: (a) => set(a, 'Schleierdom', 'Größeres Feld; Gegner darin machen weniger Schaden.', { steps: step(a, 0, { radius: 4.6, weak: true }), indicator: { ...a.indicator, radius: 4.6 } }),
    },
    {
      A: (a) => A(a, 'Nebelstachel', 'Treffer auf markierte Ziele verlangsamen 0,6 s.', {}, { onMarked: { status: ['slow', 0.6] } }),
      Q: (a) => set(a, 'Seelennebel', 'Gegner im Nebel sehen kurz schlechter.', { steps: [...a.steps, { k: 'zone', at: a.steps[0].at, center: 'point', radius: a.steps[0].radius, dur: 1.5, status: ['blind', 0.4], fx: 'mistzone' }] }),
      W: (a) => set(a, 'Nebelphase', 'Durch Hindernisse; nächste Attacke markiert.', { ghost: true, markNext: 3 }),
      E: (a) => set(a, 'Seelenkette', 'Getroffenes Ziel nimmt 2 s mehr Schaden vom Nebelgeist.', { steps: step(a, 0, { haunt: 2 }) }),
      R: (a) => set(a, 'Seelenfinsternis', 'Zwei Angstpulse stoßen Gegner je einmal weg.', {
        steps: [...a.steps, { k: 'area', at: 0.8, center: 'point', radius: 4.6, damage: 0, kb: 8, once: 'fear', fx: 'fear' }, { k: 'area', at: 2, center: 'point', radius: 4.6, damage: 0, kb: 8, once: 'fear', fx: 'fear' }] }),
    },
    {
      A: (a) => A(a, 'Ätherfunke', 'Dritter Treffer an markiertem Ziel heilt dich etwas.', { healIfMarked: 0.04 }),
      Q: (a) => set(a, 'Ätherkreis', 'Drei Schadenspulse; der letzte verlangsamt stärker.', { steps: [...a.steps, { ...a.steps[0], at: a.steps[0].at + 2, damage: a.steps[0].damage * 0.5, status: ['mire', 1.5], warn: false }] }),
      W: (a) => set(a, 'Ätherwandeln', 'Hinterlässt 2 s ein verlangsamendes Schattenband.', { trail: { dur: 2, r: 0.9, status: ['slow', 0.4], fx: 'night' } }),
      E: (a) => set(a, 'Ätherfessel', 'Die Kette springt auf einen zweiten Gegner (0,4 s).', { steps: step(a, 0, { chainJump: { r: 4, root: 0.4 } }) }),
      R: (a) => set(a, 'Äthernacht', 'Feld bleibt 4 s; Endpuls macht Schaden und verlangsamt.', { steps: [{ ...a.steps[0], dur: 4 }, ...a.steps.slice(1), { k: 'area', at: 4.2, center: 'point', radius: 4.6, damage: 14, status: ['slow', 0.7], statusChance: 1, fx: 'mist' }] }),
    },
  ],
  // ---------- Donnerschnecke → Ladungsschnecke → Impulsschale → Donnerspirale ----------
  64: [
    {
      A: (a) => A(a, 'Ladungsfunke', 'Jeder dritte Treffer springt auf ein zweites Ziel.', { every: 3, bounce: { n: 1, r: 4, mul: 0.6 } }),
      Q: (a) => set(a, 'Stromring', 'Größerer Bereich; 2 s elektrisierte Zone.', { steps: [{ ...a.steps[0], radius: 3.6 }, { k: 'zone', at: 0.25, center: 'self', radius: 3.6, dur: 2, dps: 5, fx: 'sparktrail' }], indicator: { ...a.indicator, radius: 3.6 } }),
      W: (a) => set(a, 'Ladungsspur', 'Längere Spur; Verbündete darauf sind schneller.', { steps: step(a, 0, { dist: 5.5, trail: { ...a.steps[0].trail, allySpeed: { mul: 1.2, dur: 0.6 } } }), indicator: { ...a.indicator, len: 5.5 } }),
      E: (a) => set(a, 'Ladungspanzer', 'Der Schild wirft einen Teil des Nahkampfschadens zurück.', { steps: step(a, 0, { reflect: 0.3 }) }),
      R: (a) => set(a, 'Ladungskuppel', 'Größere Kuppel; jeder Puls verlangsamt 0,7 s.', { steps: a.steps.map((s) => ({ ...s, radius: 4.8, status: ['slow', 0.7], statusChance: 1 })), indicator: { ...a.indicator, radius: 4.8 } }),
    },
    {
      A: (a) => A(a, 'Impulsblitz', 'Dritter Treffer verlangsamt das Hauptziel 0,8 s.', { status: ['slow', 0.8] }),
      Q: (a) => set(a, 'Impulsring', 'Zweiter, schwächerer Puls nach 0,8 s.', { steps: [...a.steps, { ...a.steps[0], at: a.steps[0].at + 0.8, damage: a.steps[0].damage * 0.5 }] }),
      W: (a) => set(a, 'Impulsgleiten', 'Schnellerer Vorstoß; die Spur verlangsamt Gegner.', { steps: step(a, 0, { dur: 0.25, trail: { ...a.steps[0].trail, status: ['slow', 0.4] } }) }),
      E: (a) => set(a, 'Impulsschale', 'Nahe Verbündete bekommen einen kleineren Schild.', { steps: step(a, 0, { share: { mul: 0.5, r: 5 } }) }),
      R: (a) => set(a, 'Impulsdom', 'Der erste Puls stößt nahe Gegner zurück.', { steps: step(a, 0, { kb: 6 }) }),
    },
    {
      A: (a) => A(a, 'Spiralblitz', 'Dritter Treffer springt auf bis zu zwei weitere Ziele.', { bounce: { n: 2, r: 4.5, mul: 0.55 } }),
      Q: (a) => set(a, 'Gewitterring', 'Drei Pulse; wer zweimal getroffen wurde, wird 0,5 s betäubt.', { steps: [...a.steps, { ...a.steps[0], at: a.steps[0].at + 1.6, damage: a.steps[0].damage * 0.5, ifHits: { n: 2, status: ['stun', 0.5] } }] }),
      W: (a) => set(a, 'Spiralspur', 'Zwei parallele Stromspuren für 3 s.', { steps: step(a, 0, { trail: { ...a.steps[0].trail, dur: 3, parallel: 1.2 } }) }),
      E: (a) => set(a, 'Donnerpanzer', 'Zerbricht der Schild, folgt ein Elektroimpuls.', { steps: step(a, 0, { onBreak: { r: 3.2, damage: 14, status: ['slow', 0.8] } }) }),
      R: (a) => set(a, 'Donnerspirale', 'Vier Pulse; der letzte hält Gegner 0,6 s fest.', { steps: [...a.steps, { ...a.steps[a.steps.length - 1], at: 3.5, status: ['root', 0.6], statusChance: 1, kb: 0 }] }),
    },
  ],
  // ---------- Glimmerdrache → Edelsteindrache → Juwelenwyrm → Saphirarchon ----------
  71: [
    {
      A: (a) => A(a, 'Edelsteinsplitter', 'Jeder vierte Schuss trifft mit einem Zusatzsplitter.', { every: 4, follow: { mul: 0.4 } }),
      Q: (a) => set(a, 'Edelsteinfächer', 'Fünf Splitter; je Ziel höchstens zwei Treffer.', { steps: step(a, 0, { n: 5, spread: 0.18, cap: 2, damage: a.steps[0].damage * 0.8 }), indicator: { ...a.indicator, n: 5, spread: 0.18 } }),
      W: (a) => set(a, 'Prismensprung', 'Nach dem Sprung 2 s schnellere Angriffe.', { haste: 2 }),
      E: (a) => set(a, 'Edelsteinpanzer', 'Der Schild fängt mehr Schaden ab.', { steps: step(a, 0, { amount: 0.2 }) }),
      R: (a) => set(a, 'Prismenstrahl', 'Breiterer Strahl; Getroffene werden kurz verlangsamt.', { steps: step(a, 0, { width: 1.6, status: ['slow', 1], statusChance: 1 }), indicator: { ...a.indicator, width: 1.6 } }),
    },
    {
      A: (a) => A(a, 'Juwelenstachel', 'Jeder vierte Schuss durchschlägt den ersten Gegner.', { pierce: true }),
      Q: (a) => set(a, 'Juwelenhagel', 'Splitter zerspringen am Ende in kleinen Kreisen.', { steps: step(a, 0, { endBurst: { r: 1.2, damage: 5 } }) }),
      W: (a) => set(a, 'Juwelenflug', 'Weiterer Sprung; der nächste Splitter durchschlägt.', { distance: 5.2, pierceNext: true, indicator: { ...a.indicator, len: 5.2 } }),
      E: (a) => set(a, 'Juwelenreflex', 'Zerbricht der Schild, treffen Kristalle nahe Gegner.', { steps: step(a, 0, { onBreak: { r: 3, damage: 12 } }) }),
      R: (a) => set(a, 'Juwelenkanone', 'Stärkerer Strahl mit Splitter-Explosion am Ende.', { steps: step(a, 0, { at: 0.6, damage: a.steps[0].damage * 1.15, endBurst: { r: 2.2, damage: 12 } }) }),
    },
    {
      A: (a) => A(a, 'Saphirspeer', 'Jeder vierte Schuss teilt sich nach dem Einschlag in zwei Splitter.', { split: { n: 2, mul: 0.4 } }),
      Q: (a) => set(a, 'Saphirfächer', 'Zwei Splitterkegel nacheinander, der zweite schwächer.', { steps: [...a.steps, { ...a.steps[0], at: a.steps[0].at + 0.4, damage: a.steps[0].damage * 0.6 }] }),
      W: (a) => set(a, 'Saphirgleiten', 'Ein prismatisches Nachbild lenkt Gegner ab.', { veil: 1.2 }),
      E: (a) => set(a, 'Saphirschale', 'Bleibt der Schild ganz, bist du danach kurz schneller.', { steps: step(a, 0, { onExpire: { speed: { mul: 1.3, dur: 1.5 } } }) }),
      R: (a) => set(a, 'Saphirurteil', 'Zwei parallele Strahlen; Überlappung trifft nicht doppelt.', { steps: [{ ...a.steps[0], side: 0.9 }, { ...a.steps[0], side: -0.9, warnLine: false }] }),
    },
  ],
  // ---------- Reifhirsch → Eisgeweih → Frosthirsch → Winterkronhirsch ----------
  83: [
    {
      A: (a) => A(a, 'Eisatem', 'Jeder dritte Treffer verlangsamt 0,7 s.', { every: 3, status: ['slow', 0.7] }),
      Q: (a) => set(a, 'Eiskreis', 'Größeres Feld; Verbündete darin werden schneller.', { steps: step(a, 0, { radius: 3.2, allySpeed: { mul: 1.25, dur: 1 } }), indicator: { ...a.indicator, radius: 3.2 } }),
      W: (a) => set(a, 'Eissprung', 'Weiterer Sprung; ein kurzer Schneepfad bleibt.', { distance: 5, trail: { dur: 2, r: 1, allySpeed: { mul: 1.2, dur: 0.6 }, fx: 'frostfield' }, indicator: { ...a.indicator, len: 5 } }),
      E: (a) => set(a, 'Reifgeweih', 'Schilde halten länger; Verlangsamungen wirken schwächer.', { steps: step(a, 0, { dur: 3.5, ccHalf: true }) }),
      R: (a) => set(a, 'Eissegen', 'Größerer Radius, längerer Schutz gegen Verlangsamung.', { steps: step(a, 0, { radius: 4.8, frostres: 3 }), indicator: { ...a.indicator, radius: 4.8 } }),
    },
    {
      A: (a) => A(a, 'Frostsplitter', 'Dritter Treffer macht Frostschaden im kleinen Umkreis.', { splash: { r: 1.6, mul: 0.5 } }),
      Q: (a) => set(a, 'Frostkreis', 'Wer das Feld betritt, nimmt Frostschaden.', { steps: step(a, 0, { onEnter: { damage: 8 } }) }),
      W: (a) => set(a, 'Frostlauf', 'Der Schneepfad gibt Verbündeten 2 s Tempo.', { trail: { ...a.trail, allySpeed: { mul: 1.25, dur: 2 } } }),
      E: (a) => set(a, 'Frostgeweih', 'Geschützte regenerieren kurz etwas Leben.', { steps: step(a, 0, { hot: { amount: 0.06, dur: 2 } }) }),
      R: (a) => set(a, 'Frostsegen', 'Nach der Heilung verlangsamt eine Eiszone Gegner 2 s.', { steps: [...a.steps, { k: 'zone', at: 0.35, center: 'point', radius: 4.8, dur: 2, status: ['slow', 0.4], fx: 'frostfield' }] }),
    },
    {
      A: (a) => A(a, 'Winteratem', 'Dritter Treffer macht einen nahen Verbündeten kurz schneller.', { allySpeed: { mul: 1.25, dur: 1.5, r: 5 } }),
      Q: (a) => set(a, 'Winterkreis', 'Zwei überlappende Frostkreise.', { steps: [...a.steps, { ...a.steps[0], at: a.steps[0].at + 0.4, offset: 1.6 }] }),
      W: (a) => set(a, 'Winterpfad', 'Breiterer Pfad; Gegner darauf werden 0,8 s verlangsamt.', { trail: { ...a.trail, r: 1.3, status: ['slow', 0.8] } }),
      E: (a) => set(a, 'Kronengeweih', 'Der Schild blockt einmal eine leichte Verlangsamung.', { steps: step(a, 0, { slowBlock: true }) }),
      R: (a) => set(a, 'Winterkrone', 'Zwei Heilpulse in 3 s; Schild beim ersten Puls.', {
        steps: [{ ...a.steps[0], shield: { amount: 0.1, dur: 2 } }, ...a.steps.slice(1), { ...a.steps[0], at: 2.5, amount: 0.12, frostres: 0 }] }),
    },
  ],
};

Object.assign(EVO, EVO_W1); // Welle 1
Object.assign(EVO, EVO_W2); // Welle 2
Object.assign(EVO, EVO_W3); // Welle 3

// Baut die vier Stufen (Grundform + 3 Entwicklungen) aus der Grundform
export function buildStageKits(id, baseKit) {
  const kits = [clone(baseKit)];
  for (const stage of EVO[id] || []) {
    const prev = kits[kits.length - 1];
    const next = {};
    for (const slot of Object.keys(prev)) next[slot] = stage[slot] ? stage[slot](prev[slot]) : clone(prev[slot]);
    kits.push(next);
  }
  while (kits.length < 4) kits.push(clone(kits[kits.length - 1]));
  return kits;
}
