// Elemente, Stärken/Schwächen und Statuseffekte – übernommen aus der Insel-Arena.
export const ELEMENTS = {
  F: { name: 'Feuer', color: '#ff7a2f', fx: ['#ff3d00', '#ff8a2b', '#ffd23f'] },
  W: { name: 'Wasser', color: '#4cc3ff', fx: ['#2f8fe0', '#4cc3ff', '#e8faff'] },
  P: { name: 'Pflanze', color: '#8de05a', fx: ['#2f7d3b', '#5cc06a', '#c9f2a8'] },
  L: { name: 'Luft', color: '#d6e6ff', fx: ['#9fc2ff', '#d6e6ff', '#ffffff'] },
  G: { name: 'Boden', color: '#c9a46a', fx: ['#5a4630', '#8a6e48', '#e0c48a'] },
  S: { name: 'Geist', color: '#b58cff', fx: ['#4a2d94', '#8a5cf0', '#d9c2ff'] },
  E: { name: 'Elektro', color: '#ffe34d', fx: ['#d9a800', '#ffe34d', '#ffffff'] },
  D: { name: 'Drache', color: '#b57bff', fx: ['#6a3fd1', '#b57bff', '#ff6bd6'] },
  I: { name: 'Eis', color: '#9be8ff', fx: ['#5db8e8', '#bdf1ff', '#ffffff'] },
  K: { name: 'Kampf', color: '#ff8a7a', fx: ['#c9573f', '#ff8a7a', '#ffffff'] },
  N: { name: 'Neutral', color: '#c8ccd8', fx: ['#7a7f90', '#c8ccd8', '#ffffff'] }, // Minions und Türme
};

// Angreifer-Element → Verteidiger-Element → Schadensfaktor (2 = sehr effektiv, 0,5 = wenig effektiv)
export const EFFECTIVENESS = {
  F: { P: 2, I: 2, W: 0.5, G: 0.5, D: 0.5 },
  W: { F: 2, G: 2, P: 0.5, D: 0.5 },
  P: { W: 2, G: 2, F: 0.5, L: 0.5, D: 0.5 },
  L: { P: 2, K: 2, E: 0.5, G: 0.5 },
  G: { F: 2, E: 2, P: 0.5, L: 0.5 },
  S: { S: 2, L: 2, K: 0.5 },
  E: { W: 2, L: 2, P: 0.5, G: 0.5, D: 0.5 },
  D: { D: 2, I: 0.5, S: 0.5 },
  I: { P: 2, D: 2, L: 2, G: 2, F: 0.5, W: 0.5 },
  K: { G: 2, I: 2, S: 0.5, L: 0.5 },
};

// Stärke des Elementvorteils: 1 = wie in der Insel-Arena (×2 / ×0,5), 0,5 = halb so stark (×1,5 / ×0,75), 0 = aus.
// Entschieden am 18.11.2026: 50 %. Das Balance-Labor kann den Wert zum Testen kurz ändern.
export const ELEMENT_TUNING = { game: 0.5, scale: 0.5 };

export function effectiveness(attacker, defender) {
  const f = (EFFECTIVENESS[attacker] && EFFECTIVENESS[attacker][defender]) || 1;
  return 1 + (f - 1) * ELEMENT_TUNING.scale;
}

// Statuseffekt, den Treffer eines Elements auslösen können (Insel-Arena), mit Dauer in Sekunden
export const ELEMENT_STATUS = {
  F: ['burn', 3], W: ['slow', 2.5], P: ['poison', 5], L: ['push', 0], G: ['stun', 0.6],
  S: ['weak', 3], E: ['stun', 0.4], D: ['vul', 3], I: ['freeze', 1], K: ['shock', 0.3], N: ['push', 0],
};

// Beschreibung der Statuseffekte (Insel-Arena)
export const STATUS = {
  burn: { name: 'Brennen', dps: 3.5, text: 'Brennen: 3,5 Schaden pro Sekunde für 3 s' },
  poison: { name: 'Gift', dps: 2.2, text: 'Gift: 2,2 Schaden pro Sekunde für 5 s' },
  slow: { name: 'Verlangsamt', speed: 0.62, text: 'deutlich langsamer' },
  mire: { name: 'Stark verlangsamt', speed: 0.4 },
  blind: { name: 'Geblendet', text: 'sieht nur noch ganz nah' },
  frostres: { name: 'Frostschutz', text: 'immun gegen Verlangsamung und Einfrieren' },
  gust: { name: 'Kälte', speed: 0.85 },
  stun: { name: 'Betäubt' },
  freeze: { name: 'Eingefroren', after: 'slow' },
  root: { name: 'Festgehalten' },
  weak: { name: 'Verhext', outgoing: 0.75, text: 'Verhexung: 25 % weniger Schaden' },
  vul: { name: 'Drachenfluch', incoming: 1.25, text: 'Drachenfluch: 25 % mehr Schaden erleiden' },
  shock: { name: 'Erschüttert', knockback: 5.3 },
  push: { name: 'Windstoß', knockback: 7 },
};

// Grundchance, dass ein Treffer den Statuseffekt auslöst (Insel-Arena: 25 %)
export const BASE_STATUS_CHANCE = 0.25;
