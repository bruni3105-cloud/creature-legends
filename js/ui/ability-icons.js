// Symbole für die Fähigkeitsknöpfe (09.12., Wunsch des Nutzers):
// Die FORM zeigt die Art der Attacke (Nahkampf, Geschoss, Fläche, Kegel, Sprung, Schutz, Heilung …),
// die FARBE zeigt das Element der Kreatur.

// Farben pro Element: dunkel → kräftig → hell. Bewusst gut unterscheidbar (Geist ≠ Drache, Luft ≠ Eis, Kampf ≠ Feuer).
export const ELEMENT_UI = {
  F: ['#c2300a', '#ff8a1e', '#ffe08a'], // Feuer: orange
  W: ['#123fa8', '#2f8dff', '#bfe2ff'], // Wasser: tiefblau
  P: ['#17702e', '#4fcf4a', '#d8ffb4'], // Pflanze: grün
  L: ['#1d8a7c', '#71e8cf', '#f0fffb'], // Luft: mint
  G: ['#6e4219', '#c98a40', '#f4d7a0'], // Boden: braun
  S: ['#33238a', '#7d6cff', '#ddd6ff'], // Geist: indigo
  E: ['#b88600', '#ffd91a', '#fffbd0'], // Elektro: gelb
  D: ['#7a1499', '#e046d6', '#ffc6f2'], // Drache: magenta
  I: ['#2f7fcf', '#9fe6ff', '#ffffff'], // Eis: eisblau
  K: ['#8f0d1a', '#ff3b3b', '#ffd2a6'], // Kampf: rot
  N: ['#4a4f60', '#aab0c0', '#ffffff'],
};

export const CATEGORY_NAMES = {
  claw: 'Nahkampf', fist: 'Nahkampf', orb: 'Geschoss', rain: 'Einschläge', chain: 'Kettenblitz', area: 'Fläche', zone: 'Feld',
  cone: 'Kegel', line: 'Linie', dash: 'Sprung', shield: 'Schutz', heal: 'Heilung', buff: 'Stärkung', grab: 'Griff', mark: 'Markieren', wall: 'Mauer',
};

const STEP_CAT = {
  heal: 'heal', healAlly: 'heal', shield: 'shield', guard: 'shield', counter: 'shield', depot: 'shield',
  dash: 'dash', swap: 'dash', rewind: 'dash', proj: 'orb', chain: 'chain', points: 'rain', cone: 'cone', rect: 'line',
  area: 'area', zone: 'zone', wallzone: 'wall', barrier: 'wall', buff: 'buff', empower: 'buff', allyBuff: 'buff',
  grab: 'grab', throw: 'grab', tether: 'grab', markTarget: 'mark', strike: 'claw',
  // Welle 3
  healOne: 'heal', revive: 'heal', parade: 'shield', bond: 'shield', decoy: 'dash', setAnchor: 'dash', allySwap: 'dash', anchor: 'dash',
  hunt: 'mark', haste: 'buff', frenzy: 'buff', rally: 'buff', dmgStore: 'area', clone: 'buff',
};
const FIST_ICONS = ['👊', '🥊', '✊', '🤜', '💪'];

export function abilityCategory(ab) {
  if (!ab) return 'orb';
  if (ab.type === 'melee') return FIST_ICONS.includes(ab.icon) ? 'fist' : 'claw';
  if (ab.type === 'projectile') return 'orb';
  if (ab.type === 'dash') return 'dash';
  const ks = (ab.steps || []).map((s) => s.k);
  let cat = STEP_CAT[ks[0]] || 'area';
  if (cat === 'zone' && ks.includes('area')) cat = 'area';
  if ((cat === 'zone' || cat === 'shield') && ks.includes('dash')) cat = 'dash';
  if (cat === 'claw' && FIST_ICONS.includes(ab.icon)) cat = 'fist';
  return cat;
}

// Formen (viewBox 0 0 64 64). F = Füllung mit Farbverlauf, D = dunkle Kontur/Details, H = heller Kern
const GLYPH = {
  claw: (F, D, H, S) => `
    <path d="M12 50 Q24 30 44 10 Q32 30 18 54 Z" ${F}/><path d="M22 54 Q34 34 54 14 Q42 34 28 58 Z" ${F}/><path d="M6 42 Q16 26 32 10 Q22 28 10 46 Z" ${F}/>
    <path d="M14 48 Q26 30 40 14" fill="none" ${H} stroke-width="1.6"/><path d="M24 52 Q36 34 50 18" fill="none" ${H} stroke-width="1.6"/>`,
  fist: (F, D, H, S) => `
    <rect x="15" y="13" width="34" height="27" rx="9" ${F}/>
    <path d="M24 14 V29 M32 13 V29 M40 14 V29" ${D} stroke-width="2.2"/>
    <path d="M14 31 Q27 26 39 33 Q38 41 27 42 L16 42 Q12 38 14 31 Z" ${F}/>
    <rect x="21" y="41" width="24" height="13" rx="3" ${F}/>
    <path d="M19 19 Q22 15 27 16" fill="none" ${H} stroke-width="2"/>`,
  orb: (F, D, H, S) => `
    <path d="M5 59 L33 20 L45 32 Z" ${F} opacity="0.75"/><path d="M12 58 L34 27 L39 32 Z" ${H} opacity="0.5" stroke="none"/>
    <circle cx="42" cy="22" r="14" ${F}/><circle cx="38" cy="18" r="5" ${H} stroke="none"/>
    <path d="M10 40 L18 34 M22 56 L28 48" ${H} stroke-width="2.2"/>`,
  rain: (F, D, H, S) => [[46, 14], [30, 28], [48, 38]].map(([x, y]) => `
    <path d="M${x - 16} ${y + 20} L${x - 3} ${y - 3} L${x + 4} ${y + 4} Z" ${F} opacity="0.7"/><circle cx="${x}" cy="${y}" r="7.5" ${F}/><circle cx="${x - 2}" cy="${y - 2}" r="2.5" ${H} stroke="none"/>`).join(''),
  chain: (F, D, H, S) => `
    <path d="M14 50 L26 36 L22 34 L38 20 L34 18 L50 8 L40 26 L44 27 L30 40 L34 42 Z" ${F}/>
    <circle cx="12" cy="52" r="6" ${F}/><circle cx="52" cy="10" r="5" ${F}/><path d="M30 31 L40 22" ${H} stroke-width="2"/>`,
  area: (F, D, H, S) => `
    <ellipse cx="32" cy="48" rx="26" ry="9" fill="none" ${D} stroke-width="7"/><ellipse cx="32" cy="48" rx="26" ry="9" fill="none" ${S} stroke-width="4"/>
    <path d="M32 6 L37 23 L54 18 L41 31 L52 44 L35 37 L32 52 L28 37 L11 44 L23 31 L10 18 L27 23 Z" ${F}/>
    <circle cx="32" cy="30" r="6" ${H} stroke="none"/>`,
  zone: (F, D, H, S) => `
    <ellipse cx="32" cy="44" rx="28" ry="12" fill="none" ${D} stroke-width="7"/><ellipse cx="32" cy="44" rx="28" ry="12" fill="none" ${S} stroke-width="4"/>
    <ellipse cx="32" cy="44" rx="16" ry="6.5" fill="none" ${S} stroke-width="3.5"/>
    <path d="M18 36 Q14 22 24 14 M32 34 Q30 18 38 8 M46 36 Q52 24 46 14" fill="none" ${S} stroke-width="4" stroke-linecap="round"/>
    <circle cx="32" cy="44" r="3.5" ${H} stroke="none"/>`,
  cone: (F, D, H, S) => `
    <path d="M7 57 L30 6 A52 52 0 0 1 58 34 Z" ${F}/>
    <path d="M22 44 A22 22 0 0 1 36 30 M30 36 A30 30 0 0 1 48 18" fill="none" ${H} stroke-width="2.6" opacity="0.9"/>
    <circle cx="9" cy="55" r="4" ${H} stroke="none"/>`,
  line: (F, D, H, S) => `
    <path d="M6 50 L46 10 L58 6 L54 18 L14 58 Z" ${F}/>
    <path d="M12 52 L50 14" ${H} stroke-width="3"/><path d="M4 36 L14 30 M28 60 L34 50" ${H} stroke-width="2"/>`,
  dash: (F, D, H, S) => `
    <path d="M8 14 L28 32 L8 50 L18 50 L38 32 L18 14 Z" ${F} opacity="0.65"/>
    <path d="M24 14 L44 32 L24 50 L34 50 L56 32 L34 14 Z" ${F}/>
    <path d="M4 26 L14 26 M2 38 L12 38" ${H} stroke-width="2.4"/>`,
  shield: (F, D, H, S) => `
    <path d="M32 5 L55 13 L53 33 Q50 50 32 59 Q14 50 11 33 L9 13 Z" ${F}/>
    <path d="M32 13 L46 18 L45 32 Q43 44 32 50" fill="none" ${H} stroke-width="2.6"/>
    <path d="M32 13 V50" ${D} stroke-width="1.6" opacity="0.6"/>`,
  heal: (F, D, H, S) => `
    <path d="M25 8 H39 V25 H56 V39 H39 V56 H25 V39 H8 V25 H25 Z" ${F} stroke-linejoin="round"/>
    <path d="M29 13 V29 H13" fill="none" ${H} stroke-width="2.4"/>
    <circle cx="52" cy="12" r="3" ${H} stroke="none"/><circle cx="12" cy="52" r="2.4" ${H} stroke="none"/>`,
  buff: (F, D, H, S) => `
    <path d="M32 4 L54 26 L42 26 L32 16 L22 26 L10 26 Z" ${F}/>
    <path d="M32 24 L54 46 L42 46 L32 36 L22 46 L10 46 Z" ${F}/>
    <path d="M20 54 H44" ${S} stroke-width="5" stroke-linecap="round"/>`,
  grab: (F, D, H, S) => `
    <rect x="6" y="20" width="30" height="16" rx="8" fill="none" ${D} stroke-width="9" transform="rotate(-35 21 28)"/>
    <rect x="6" y="20" width="30" height="16" rx="8" fill="none" ${S} stroke-width="6" transform="rotate(-35 21 28)"/>
    <rect x="28" y="28" width="30" height="16" rx="8" fill="none" ${D} stroke-width="9" transform="rotate(-35 43 36)"/>
    <rect x="28" y="28" width="30" height="16" rx="8" fill="none" ${S} stroke-width="6" transform="rotate(-35 43 36)"/>`,
  mark: (F, D, H, S) => `
    <circle cx="32" cy="32" r="20" fill="none" ${D} stroke-width="8"/><circle cx="32" cy="32" r="20" fill="none" ${S} stroke-width="5"/>
    <path d="M32 4 V18 M32 46 V60 M4 32 H18 M46 32 H60" ${S} stroke-width="5" stroke-linecap="round"/>
    <circle cx="32" cy="32" r="6" ${F}/>`,
  wall: (F, D, H, S) => `
    <rect x="6" y="22" width="14" height="34" rx="3" ${F}/><rect x="25" y="12" width="14" height="44" rx="3" ${F}/><rect x="44" y="22" width="14" height="34" rx="3" ${F}/>
    <path d="M29 18 V50" ${H} stroke-width="2"/><path d="M4 58 H60" ${D} stroke-width="3"/>`,
};

let uid = 0;
// SVG für einen Knopf: Form nach Art der Attacke, Farbverlauf nach Element
export function abilitySVG(ab, element) {
  const cat = abilityCategory(ab);
  const [c0, c1, c2] = ELEMENT_UI[element] || ELEMENT_UI.N;
  const id = `abg${++uid}`;
  const F = `fill="url(#${id})" stroke="rgba(10,8,20,0.75)" stroke-width="2.2" stroke-linejoin="round"`;
  const D = `stroke="rgba(10,8,20,0.75)" stroke-linecap="round"`;
  const H = `stroke="${c2}" fill="${c2}" stroke-linecap="round"`;
  const S = `stroke="url(#${id})"`;
  const body = (GLYPH[cat] || GLYPH.orb)(F, D, H, S);
  return {
    cat,
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${id}" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="0.45" stop-color="${c1}"/><stop offset="1" stop-color="${c0}"/></linearGradient></defs>${body}</svg>`,
    colors: [c0, c1, c2],
  };
}
