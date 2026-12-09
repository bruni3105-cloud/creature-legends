// Spielregeln an einem Ort. Werte mit „Insel-Arena“ sind von dort übernommen.
// Einheiten: Meter und Sekunden. Umrechnung aus der Insel-Arena: 32 Pixel = 1 Meter.
export const PX = 1 / 32;

export const CONFIG = {
  tickRate: 30,               // Spiellogik läuft 30-mal pro Sekunde, unabhängig von der Grafik

  // Lebenspunkte (NEU, Stand 18.11.2026): große Zahlen wie in LoL, je Rolle verschieden, wachsen mit Level und Entwicklung.
  hpScale: 5,                 // alle Schadens- und Heilwerte aus der Insel-Arena (auf 100 Leben ausgelegt) × 5
  baseHp: 500,                // Grundleben auf Level 1, wird mit dem Rollen-Faktor multipliziert (Tank ×1,3 = 650 …)
  levelHp: 0.05,              // +5 % Leben pro Level
  baseSpeed: 4.8,             // Laufgeschwindigkeit in Meter pro Sekunde (vor Rollen-Bonus)

  maxLevel: 20,               // Entschieden am 18.11.2026: Level 1–20
  evolveLevels: [4, 9, 15],   // Entwicklungen bei Level 4, 9 und 15
  futureEvolveLevels: [4, 9, 15], // (alter Name, gleiche Werte)
  rUnlockLevel: 4,
  lateStart: 960,             // Klassisch: Spätphase ab Minute 16 (09.12., Nutzer: Matches 20–25 Min; vorher Minute 20)            // Spezialattacke R ist bis zur ersten Entwicklung gesperrt
  xpForLevel: (L) => 70 + 38 * (L - 1), // Insel-Arena: Erfahrung für den nächsten Level
  pvpMul: 0.4,                // Klassisch/Brücke: weniger Schaden zwischen Kreaturen (Duelle ~5–10 s statt 1–3 s, Wunsch 23.11.)
  pvpHitCap: 0.12,            // … und ein einzelner Treffer nimmt höchstens 12 % der Lebenspunkte
  levelPower: 0.07,           // Insel-Arena: +7 % Kraft pro Level

  xpPassive: 1,             // Erfahrung pro Sekunde, einfach fürs Dabeisein
  xpPerDamage: 0.05,          // Erfahrung pro verursachtem Schadenspunkt (Insel-Arena 0,25 bei 100 Leben → ÷ 5)
  xpKill: 45,                 // Erfahrung für einen Sieg über den Gegner (+8 je Level des Gegners)

  respawnTime: 6,             // Sekunden bis zur Wiederbelebung
  // Keine automatische Heilung mehr auf der Karte – nur am eigenen Startpunkt und durch Effekte (Talente, Entwicklung, Sieg)
  fountainRadius: 4.5,        // Heilzone am eigenen Startpunkt (Meter)
  fountainHeal: 0.14,         // dort 14 % der maximalen Leben pro Sekunde
};

// Aktive Karte. Grafik und Logik nutzen dieselben Daten (Hindernisse als Kreise: x, z, Radius).
// setMap() tauscht den Inhalt aus – alle Programmteile sehen sofort die neue Karte.
import { MAPS, setIslandScale } from './maps.js';
export const ARENA = {};
export function setMap(id) {
  for (const k of Object.keys(ARENA)) delete ARENA[k];
  Object.assign(ARENA, JSON.parse(JSON.stringify(MAPS[id] || MAPS.arena)));
  setIslandScale(ARENA.islandScale || 1); // Gebiete der (großen) Insel
  return ARENA;
}
setMap('arena');
