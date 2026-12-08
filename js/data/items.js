// Ausrüstung (Stand 23.11.2026): 6 Plätze, kleine Teile → große Teile → ab Level 9 Meister-Teile (★).
// Werte: pow = mehr Schaden, hp = mehr Leben, arm = Rüstung (weniger Schaden), cdr = kürzere Abklingzeit (Q–R),
// as = Angriffstempo (A), spd = Laufgeschwindigkeit, heal = Heil- und Schildstärke (alles als Anteil, 0.1 = 10 %).
// fx = Sonder-Effekt (siehe game/shop.js und combat.js).

export const SLOTS = 6;   // 23.11.: 6 statt 4 Plätze (Wunsch: bis Level 15 und länger Ausrüstung dazukaufen)
export const SELL_BACK = 0.7;   // beim Verkaufen gibt es 70 % zurück

export const ITEMS = {
  // ---- kleine Teile ----
  kralle:   { name: 'Krallenstein',  icon: '🗡️', tier: 1, cost: 400, stats: { pow: 0.08 }, desc: '+8 % Schaden' },
  beere:    { name: 'Lebensbeere',   icon: '🍓', tier: 1, cost: 400, stats: { hp: 140 }, desc: '+140 Leben' },
  schuppe:  { name: 'Schuppenstück', icon: '🛡️', tier: 1, cost: 400, stats: { arm: 0.08 }, desc: '+8 % Rüstung' },
  sand:     { name: 'Zeitsand',      icon: '⏳', tier: 1, cost: 400, stats: { cdr: 0.08 }, desc: '−8 % Abklingzeit' },
  feder:    { name: 'Windfeder',     icon: '🪶', tier: 1, cost: 350, stats: { as: 0.12 }, desc: '+12 % Angriffstempo' },
  tau:      { name: 'Heiltau',       icon: '💧', tier: 1, cost: 400, stats: { heal: 0.1 }, desc: '+10 % Heil- und Schildstärke' },
  schuhe:   { name: 'Laufschuhe',    icon: '👟', tier: 1, cost: 300, stats: { spd: 0.08 }, desc: '+8 % Laufgeschwindigkeit', boots: true },
  kristall: { name: 'Kristallsplitter', icon: '💎', tier: 1, cost: 450, stats: { pow: 0.05, cdr: 0.05 }, desc: '+5 % Schaden, −5 % Abklingzeit' },
  moos:     { name: 'Mooskissen',    icon: '🌿', tier: 1, cost: 400, stats: { hp: 80, arm: 0.04 }, desc: '+80 Leben, +4 % Rüstung' },

  // ---- Stiefel (aufgewertet, ohne Sonder-Effekt) ----
  sturmstiefel: { name: 'Sturmstiefel', icon: '🥾', tier: 2, from: ['schuhe', 'feder'], cost: 1000, stats: { spd: 0.15, as: 0.12 }, desc: '+15 % Tempo, +12 % Angriffstempo', boots: true },
  panzerstiefel: { name: 'Panzerstiefel', icon: '🥾', tier: 2, from: ['schuhe', 'schuppe'], cost: 1000, stats: { spd: 0.13, arm: 0.1 }, desc: '+13 % Tempo, +10 % Rüstung', boots: true },
  wanderstiefel: { name: 'Wanderstiefel', icon: '🥾', tier: 2, from: ['schuhe', 'beere'], cost: 1000, stats: { spd: 0.13, hp: 160 }, desc: '+13 % Tempo, +160 Leben', boots: true },
  zauberstiefel: { name: 'Zauberstiefel', icon: '🥾', tier: 2, from: ['schuhe', 'sand'], cost: 1000, stats: { spd: 0.13, cdr: 0.1 }, desc: '+13 % Tempo, −10 % Abklingzeit', boots: true },

  // ---- große Teile mit Sonder-Effekt ----
  glutklinge: { name: 'Glutklinge', icon: '🔥', tier: 2, from: ['kralle', 'kralle'], cost: 1350, stats: { pow: 0.2 },
    fx: { burn3: true }, desc: '+20 % Schaden', fxDesc: 'Jeder 3. Grundangriff setzt das Ziel 2 s in Brand.' },
  sturmbogen: { name: 'Sturmbogen', icon: '🏹', tier: 2, from: ['feder', 'kralle'], cost: 1350, stats: { as: 0.25, pow: 0.1 },
    fx: { third: 0.6 }, desc: '+25 % Angriffstempo, +10 % Schaden', fxDesc: 'Jeder 3. Grundangriff macht +60 % Schaden.' },
  vampirzahn: { name: 'Vampirzahn', icon: '🦷', tier: 2, from: ['kralle', 'beere'], cost: 1350, stats: { pow: 0.12, hp: 120 },
    fx: { steal: 0.1 }, desc: '+12 % Schaden, +120 Leben', fxDesc: 'Heilt dich um 10 % des Schadens an Kreaturen und Monstern.' },
  schattendolch: { name: 'Schattendolch', icon: '🔪', tier: 2, from: ['kralle', 'sand'], cost: 1400, stats: { pow: 0.15, cdr: 0.1 },
    fx: { hunt: 0.5 }, desc: '+15 % Schaden, −10 % Abklingzeit', fxDesc: 'Besiegst du eine gegnerische Kreatur, halbieren sich deine Abklingzeiten.' },
  titanenherz: { name: 'Titanenherz', icon: '❤️', tier: 2, from: ['beere', 'beere'], cost: 1450, stats: { hp: 420 },
    fx: { hpHit: 0.02 }, desc: '+420 Leben', fxDesc: 'Grundangriffe machen zusätzlich 2 % deiner max. Leben als Schaden.' },
  dornenpanzer: { name: 'Dornenpanzer', icon: '🌵', tier: 2, from: ['schuppe', 'beere'], cost: 1400, stats: { arm: 0.18, hp: 160 },
    fx: { thorns: 0.15 }, desc: '+18 % Rüstung, +160 Leben', fxDesc: 'Nahkampf-Angreifer erleiden 15 % ihres Schadens selbst.' },
  lebensretter: { name: 'Lebensretter', icon: '🪬', tier: 2, from: ['beere', 'tau'], cost: 1400, stats: { hp: 220, heal: 0.1 },
    fx: { saver: 0.25 }, desc: '+220 Leben, +10 % Heilstärke', fxDesc: 'Fällst du unter 30 % Leben: Schild mit 25 % deiner max. Leben (alle 60 s).' },
  frostkern: { name: 'Frostkern', icon: '❄️', tier: 2, from: ['sand', 'beere'], cost: 1400, stats: { cdr: 0.15, hp: 150 },
    fx: { chill: 1 }, desc: '−15 % Abklingzeit, +150 Leben', fxDesc: 'Treffer deiner Fähigkeiten verlangsamen 1 s.' },
  zeitkristall: { name: 'Zeitkristall', icon: '💠', tier: 2, from: ['sand', 'sand'], cost: 1400, stats: { cdr: 0.25 },
    fx: { rTick: 1 }, desc: '−25 % Abklingzeit', fxDesc: 'Jede Fähigkeit Q/W/E verkürzt die Abklingzeit von R um 1 s.' },
  heilquelle: { name: 'Heilquelle', icon: '⛲', tier: 2, from: ['tau', 'tau'], cost: 1350, stats: { heal: 0.25, cdr: 0.1 },
    fx: { boost: 0.15 }, desc: '+25 % Heil- und Schildstärke, −10 % Abklingzeit', fxDesc: 'Wen du heilst oder schützt, der läuft 1,5 s lang 15 % schneller.' },
  // ---- neu am 23.11. (Wunsch: mehr Ausrüstung) ----
  henkersbeil: { name: 'Henkersbeil', icon: '🪓', tier: 2, from: ['kralle', 'kristall'], cost: 1400, stats: { pow: 0.16, cdr: 0.05 },
    fx: { exec: 0.2 }, desc: '+16 % Schaden, −5 % Abklingzeit', fxDesc: '+20 % Schaden gegen Gegner unter 35 % Leben.' },
  riesenbrecher: { name: 'Riesenbrecher', icon: '⚔️', tier: 2, from: ['kralle', 'beere'], cost: 1400, stats: { pow: 0.14, hp: 100 },
    fx: { giant: 0.15 }, desc: '+14 % Schaden, +100 Leben', fxDesc: '+15 % Schaden gegen Gegner mit mehr Leben als du.' },
  panzerbrecher: { name: 'Panzerbrecher', icon: '⛏️', tier: 2, from: ['kralle', 'feder'], cost: 1400, stats: { pow: 0.1, as: 0.15 },
    fx: { pen: 0.35 }, desc: '+10 % Schaden, +15 % Angriffstempo', fxDesc: 'Durchdringt 35 % der gegnerischen Rüstung.' },
  kristallstab: { name: 'Kristallstab', icon: '🔮', tier: 2, from: ['kristall', 'sand'], cost: 1400, stats: { pow: 0.1, cdr: 0.15 },
    fx: { abil: 0.12 }, desc: '+10 % Schaden, −15 % Abklingzeit', fxDesc: 'Fähigkeiten (Q–R) machen +12 % Schaden.' },
  belagerungshorn: { name: 'Belagerungshorn', icon: '📯', tier: 2, from: ['kralle', 'moos'], cost: 1300, stats: { pow: 0.08, hp: 160 },
    fx: { siegeItem: 0.4 }, desc: '+8 % Schaden, +160 Leben', fxDesc: '+40 % Schaden an Türmen, Inhibitoren und Nexus.' },
  moosmantel: { name: 'Moosmantel', icon: '🍀', tier: 2, from: ['moos', 'moos'], cost: 1350, stats: { hp: 300, arm: 0.12 },
    fx: { regen: 0.012 }, desc: '+300 Leben, +12 % Rüstung', fxDesc: 'Nach 5 s ohne Treffer: 1,2 % Leben pro Sekunde zurück.' },
  goldfeder: { name: 'Goldfeder', icon: '🪙', tier: 2, from: ['tau', 'beere'], cost: 1100, stats: { hp: 180, heal: 0.12 },
    fx: { gold: 0.6 }, desc: '+180 Leben, +12 % Heilstärke', fxDesc: '+0,6 Gold pro Sekunde (ideal für Unterstützer).' },
};

// ---- Meister-Teile (23.11., Wunsch: bis mindestens Level 15 Ausrüstung dazukaufen) ----
// Jedes große Teil (außer Stiefeln) lässt sich ab Level 9 für 1.100 Gold zum Meister-Teil aufwerten:
// alle Werte ×1,4, Sonder-Effekt um 35 % stärker.
export const MASTER = { level: 9, extra: 1100, statMul: 1.4, fxMul: 1.35 };
const PCT = (v) => Math.round(v * 100);
const describe = (st) => Object.entries(st).map(([k, v]) => ({
  pow: `+${PCT(v)} % Schaden`, hp: `+${Math.round(v)} Leben`, arm: `+${PCT(v)} % Rüstung`, cdr: `−${PCT(v)} % Abklingzeit`,
  as: `+${PCT(v)} % Angriffstempo`, spd: `+${PCT(v)} % Tempo`, heal: `+${PCT(v)} % Heil- und Schildstärke`,
}[k])).join(', ');
for (const [id, it] of Object.entries(ITEMS)) {
  if (it.tier !== 2 || it.boots) continue;
  const stats = Object.fromEntries(Object.entries(it.stats).map(([k, v]) => [k, k === 'hp' ? Math.round(v * MASTER.statMul / 10) * 10 : Math.round(v * MASTER.statMul * 100) / 100]));
  const fx = it.fx && Object.fromEntries(Object.entries(it.fx).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * MASTER.fxMul * 1000) / 1000 : v]));
  ITEMS[id + 'M'] = { name: it.name + ' ★', icon: it.icon, tier: 3, master: true, minLevel: MASTER.level, from: [id], cost: it.cost + MASTER.extra,
    stats, fx, desc: describe(stats), fxDesc: it.fxDesc ? it.fxDesc + ' (Meister: Effekt 35 % stärker)' : undefined };
}

// Empfohlene Reihenfolge je Rolle (große Teile; die kleinen Teile werden auf dem Weg dorthin gekauft)
export const BUILDS = {
  T: ['titanenherz', 'panzerstiefel', 'moosmantel', 'dornenpanzer', 'lebensretter', 'belagerungshorn'],
  S: ['sturmbogen', 'sturmstiefel', 'panzerbrecher', 'henkersbeil', 'vampirzahn', 'glutklinge'],
  A: ['schattendolch', 'sturmstiefel', 'henkersbeil', 'riesenbrecher', 'glutklinge', 'vampirzahn'],
  K: ['frostkern', 'zauberstiefel', 'kristallstab', 'lebensretter', 'zeitkristall', 'moosmantel'],
  U: ['goldfeder', 'zauberstiefel', 'heilquelle', 'lebensretter', 'frostkern', 'moosmantel'],
};

// Gold (Stand 18.11.2026) – so ausgelegt, dass man in 20–25 Minuten etwa 3–4 große Teile hat
export const GOLD = {
  start: 500,         // Startgold
  perSec: 1.4,        // Grundeinkommen pro Sekunde (ab Minute 1)
  minion: { melee: 22, ranged: 16 }, // letzter Treffer auf einen Minion
  kill: 260,          // gegnerische Kreatur besiegt
  assist: 110,        // mitgeholfen (in den letzten 10 s Schaden gemacht, in der Nähe)
  tower: 160,         // Turm fällt: für jeden im Team
  towerLast: 90,      // + für den letzten Treffer
  monster: { kroete: 70, luchs: 55, motte: 50 },
  bossA: 180,         // für jeden im Team
  bossB: 220,
};
