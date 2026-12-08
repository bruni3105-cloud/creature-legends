// Befehle: Spieler und KI steuern ihre Kreatur nur über diese Nachrichten.
// Später schickt das Handy genau diese Befehle an den Server.
export const Cmd = {
  moveDir: (id, x, z) => ({ id, t: 'moveDir', x, z }),     // Joystick: Richtung (Länge 0..1)
  moveTo: (id, x, z) => ({ id, t: 'moveTo', x, z }),       // Rechtsklick: zu einem Punkt laufen
  stop: (id) => ({ id, t: 'stop' }),
  attack: (id, targetId) => ({ id, t: 'attack', targetId }), // Angriffsknopf: nächsten Gegner angreifen
  cast: (id, slot, dir) => ({ id, t: 'cast', slot, dir }),   // Fähigkeit Q/W/E/R (dir optional = automatisch zielen)
  recall: (id) => ({ id, t: 'recall' }),
  buy: (id, item) => ({ id, t: 'buy', item }),              // Ausrüstung kaufen (nur Basis oder besiegt)
  sell: (id, slot) => ({ id, t: 'sell', slot }),            // Ausrüstung verkaufen (70 % zurück)                    // Rückruf: 4 s stillhalten → zurück zur Basis
};

export function sendCommand(state, cmd) {
  state.commands.push(cmd);
}
