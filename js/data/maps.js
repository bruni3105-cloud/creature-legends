// Karten: Form, Startpunkte, Hindernisse und (bei der Lane) Türme und Nexus.
// Logik und Grafik lesen dieselben Daten. Die aktive Karte steht in ARENA (config.js).

export const MAPS = {
  // Runde Duell-Arena
  arena: {
    id: 'arena', name: 'Arena-Duell', shape: 'circle', radius: 19, worldSize: 80, lane: false,
    spawns: { blue: { x: -13, z: 0, facing: 0 }, red: { x: 13, z: 0, facing: Math.PI } },
    obstacles: [
      { kind: 'rock', x: -6, z: 5.5, r: 1.4 },
      { kind: 'rock', x: 6, z: -5.5, r: 1.4 },
      { kind: 'rock', x: -5.5, z: -6.5, r: 1.1 },
      { kind: 'rock', x: 5.5, z: 6.5, r: 1.1 },
      { kind: 'crystal', x: 0, z: 10.5, r: 1.0 },
      { kind: 'crystal', x: 0, z: -10.5, r: 1.0 },
      { kind: 'tree', x: -11, z: 10, r: 0.9 },
      { kind: 'tree', x: 11, z: -10, r: 0.9 },
      { kind: 'tree', x: -10, z: -11, r: 0.9 },
      { kind: 'tree', x: 10.5, z: 11, r: 0.9 },
    ],
    // Gebüsch (Ellipsen): wer drinsteht, ist für Gegner unsichtbar
    brush: [
      { x: 0, z: 5.6, rx: 2.3, rz: 1.35 },
      { x: 0, z: -5.6, rx: 2.3, rz: 1.35 },
      { x: -13.5, z: 6.2, rx: 1.6, rz: 2.2 },
      { x: 13.5, z: -6.2, rx: 1.6, rz: 2.2 },
    ],
  },
  // Lane wie in LoL: langer Korridor, je Seite 2 Türme und ein Nexus, Minions laufen in Wellen
  lane: {
    id: 'lane', name: 'Lane-Kampf', shape: 'rect', hx: 34, hz: 8, worldSize: 100, lane: true,
    spawns: { blue: { x: -32, z: 0, facing: 0 }, red: { x: 32, z: 0, facing: Math.PI } },
    obstacles: [
      { kind: 'rock', x: -5, z: 6.2, r: 1.0 },
      { kind: 'rock', x: 5, z: -6.2, r: 1.0 },
      { kind: 'crystal', x: 0, z: 6.6, r: 0.8 },
      { kind: 'crystal', x: 0, z: -6.6, r: 0.8 },
      { kind: 'tree', x: -16, z: -6.6, r: 0.8 },
      { kind: 'tree', x: 16, z: 6.6, r: 0.8 },
      { kind: 'rock', x: -25, z: 6.4, r: 0.9 },
      { kind: 'rock', x: 25, z: -6.4, r: 0.9 },
    ],
    // Gebüsch am Rand der Lane (spiegelbildlich für beide Seiten)
    brush: [
      { x: -6.5, z: -5.4, rx: 2.4, rz: 1.45 },
      { x: 6.5, z: 5.4, rx: 2.4, rz: 1.45 },
      { x: -14.5, z: 5.4, rx: 2.2, rz: 1.45 },
      { x: 14.5, z: -5.4, rx: 2.2, rz: 1.45 },
      { x: -24.5, z: -5.6, rx: 2.0, rz: 1.4 },
      { x: 24.5, z: 5.6, rx: 2.0, rz: 1.4 },
    ],
    // Türme und Nexus. „needs“: erst angreifbar, wenn dieses Bauwerk zerstört ist
    structures: [
      { key: 'b1', team: 'blue', kind: 'tower', x: -11, z: 2.6 },
      { key: 'b2', team: 'blue', kind: 'tower', x: -20.5, z: -2.6, needs: 'b1' },
      { key: 'bn', team: 'blue', kind: 'nexus', x: -28.5, z: 0, needs: 'b2' },
      { key: 'r1', team: 'red', kind: 'tower', x: 11, z: -2.6 },
      { key: 'r2', team: 'red', kind: 'tower', x: 20.5, z: 2.6, needs: 'r1' },
      { key: 'rn', team: 'red', kind: 'nexus', x: 28.5, z: 0, needs: 'r2' },
    ],
  },
};

// Abstand zum Rand der Karte: negativ = innen, positiv = außen
export function edgeDist(map, x, z) {
  if (map.shape === 'rect') {
    const dx = Math.abs(x) - map.hx, dz = Math.abs(z) - map.hz;
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
  }
  return Math.hypot(x, z) - map.radius;
}

// Punkt mit Abstand r zum Rand zurück in die Karte schieben
export function clampInside(map, p, r) {
  if (map.shape === 'rect') {
    p.x = Math.max(-map.hx + r, Math.min(map.hx - r, p.x));
    p.z = Math.max(-map.hz + r, Math.min(map.hz - r, p.z));
    return;
  }
  const d = Math.hypot(p.x, p.z), max = map.radius - r;
  if (d > max) { p.x *= max / d; p.z *= max / d; }
}

// Richtung zurück zur Kartenmitte (für die KI am Rand)
export function inwardDir(map, x, z) {
  if (map.shape === 'rect') {
    const ex = Math.abs(x) / map.hx, ez = Math.abs(z) / map.hz;
    return ex > ez ? { x: -Math.sign(x), z: 0 } : { x: 0, z: -Math.sign(z) };
  }
  const d = Math.hypot(x, z) || 1;
  return { x: -x / d, z: -z / d };
}

// Punkt auf dem Rand (t = 0…1 einmal herum), um „off“ Meter nach außen verschoben. n = Richtung nach außen
export function boundaryPoint(map, t, off = 0) {
  t = ((t % 1) + 1) % 1;
  if (map.shape === 'rect') {
    const W = map.hx * 2, H = map.hz * 2, P = 2 * (W + H);
    let s = t * P;
    if (s < W) return { x: -map.hx + s, z: map.hz + off, nx: 0, nz: 1 };
    s -= W;
    if (s < H) return { x: map.hx + off, z: map.hz - s, nx: 1, nz: 0 };
    s -= H;
    if (s < W) return { x: map.hx - s, z: -map.hz - off, nx: 0, nz: -1 };
    s -= W;
    return { x: -map.hx - off, z: -map.hz + s, nx: -1, nz: 0 };
  }
  const a = t * Math.PI * 2;
  return { x: Math.cos(a) * (map.radius + off), z: Math.sin(a) * (map.radius + off), nx: Math.cos(a), nz: Math.sin(a) };
}

// Länge des Randes (für gleichmäßige Abstände)
export function perimeter(map) {
  return map.shape === 'rect' ? 4 * (map.hx + map.hz) : 2 * Math.PI * map.radius;
}

// ===================== Smaragd-Riss: 3v3-Karte mit drei Lanes =====================
// Blau startet unten links, Rot oben rechts. Die Karte ist spiegelgleich: S(x, z) = (−z, −x) macht aus Blau Rot.
// Innerhalb der blauen Hälfte sind obere und untere Seite gleich: M(x, z) = (z, x) tauscht Top und Bot.
const S = ([x, z]) => [-z, -x];
const M = ([x, z]) => [z, x];
// Kristallhöhle: Felsbogen hinter dem Eingang (immer nördlich = oben auf dem Bildschirm, damit er den Eingang nicht verdeckt).
// Die Felsen sind feste Hindernisse (08.12.: man konnte in die Felsen hineinlaufen). Gleiche Formel in render/arena.js
export const caveRockSpots = (p, c = p.arc ?? Math.PI / 2) => [0, 1, 2, 3, 4].map((i) => { const a = c + (i - 2) * 0.55; return { x: +(p.x + Math.cos(a) * 2.3).toFixed(2), z: +(p.z + Math.sin(a) * 2.3).toFixed(2), a }; });
// Richtung des Bogens wählen: möglichst nördlich, aber mit Abstand zu Monster-Lagern
const pickCaveArc = (p, camps) => {
  const cands = [Math.PI / 2, Math.PI / 2 + 0.6, Math.PI / 2 - 0.6, Math.PI / 2 + 1.1, Math.PI / 2 - 1.1, 0, Math.PI, -0.45, Math.PI + 0.45];
  let best = Math.PI / 2, bd = -1;
  for (const c of cands) { // erste Richtung mit genug Abstand, sonst die mit dem größten Abstand
    const d = Math.min(...caveRockSpots(p, c).map((o) => Math.min(99, ...camps.map((k) => Math.hypot(k.x - o.x, k.z - o.z)))));
    if (d >= 3.2) return c;
    if (d > bd) { bd = d; best = c; }
  }
  return best;
};

function buildRift(opt = {}) {
  // Größe der Karte (18.11.2026: um 30 % vergrößert). Alle Positionen unten sind für K = 1 geschrieben und werden mit K gestreckt.
  const K = 1.56; // 08.12.: nochmal 20 % größer (Nutzer: Türme zu nah, Reichweite-Ringe sollen sich nicht berühren)
  const k = ([x, z]) => [+(x * K).toFixed(2), +(z * K).toFixed(2)];
  const kb = (b) => ({ ...b, x: +(b.x * K).toFixed(2), z: +(b.z * K).toFixed(2) });
  const BN = k([-25.5, -25.5]); // blauer Nexus
  // Lanes (von Blau nach Rot)
  const topBlue = [BN, ...[[-29, -15], [-30, -2], [-30, 12], [-29.5, 22]].map(k)];
  const top = [...topBlue, k([-27.5, 27.5]), ...topBlue.map(S).reverse()];
  const mid = [BN, k([-13, -13]), [0, 0], k([13, 13]), S(BN)];
  const bot = top.map(M);
  const lanes = { top, mid, bot };
  // Glutkrater (Skizze des Nutzers 23.11.): Mid-Lane teilt sich um den Krater in Nord (mid) und Süd (mid2)
  if (opt.layout === 'glut') {
    lanes.mid = [BN, ...[[-16, -16], [-14, -6], [-10, 3.5], [-3.5, 10], [6, 14], [16, 16]].map(k), S(BN)]; // wie in der Skizze: ein gemeinsamer Mid-Ausgang aus der Basis, Teilung erst vor dem Krater
    lanes.mid2 = lanes.mid.map(M);
  }

  // Punkt bei Anteil t der Weglänge (0 = blaue Basis, 1 = rote Basis) + Richtung
  const at = (path, t) => {
    const seg = [];
    let total = 0;
    for (let i = 0; i < path.length - 1; i++) { const l = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]); seg.push(l); total += l; }
    let d = t * total;
    for (let i = 0; i < seg.length; i++) {
      if (d <= seg[i] || i === seg.length - 1) {
        const k = Math.min(1, d / seg[i]), a = path[i], b = path[i + 1];
        return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, dx: (b[0] - a[0]) / seg[i], dz: (b[1] - a[1]) / seg[i] };
      }
      d -= seg[i];
    }
    return { x: path[0][0], z: path[0][1], dx: 1, dz: 0 };
  };
  // Türme: 3 pro Lane und Team, leicht neben dem Weg (zur Kartenmitte hin), + 2 Nexus-Türme + Nexus
  const structures = [];
  const towerPos = (lane, t) => {
    const p = at(lanes[lane], t);
    let nx = -p.dz, nz = p.dx;
    if (lane === 'mid') { if (nx < nz) { nx = -nx; nz = -nz; } } // Mid: immer auf die Seite x > z (spiegelgleich für Rot)
    else if ((p.x + nx) ** 2 + (p.z + nz) ** 2 > p.x ** 2 + p.z ** 2) { nx = -nx; nz = -nz; }
    const off = 2.1;
    return [+(p.x + nx * off).toFixed(2), +(p.z + nz * off).toFixed(2)];
  };
  const T = { top: 'T', mid: 'M', mid2: 'C', bot: 'B' };
  const laneList = Object.keys(lanes);
  for (const lane of laneList) {
    // Türme weiter auseinander (18.11.2026)
    // Glutkrater: Mid Nord und Süd teilen sich Basisturm und Inhibitor (gemeinsamer Ausgang) → Süd hat nur Außen- und Innenturm
    const shared = lane === 'mid' && lanes.mid2;
    (lanes.mid2 && lane.startsWith('mid') ? [0.36, 0.145] /* 08.12.: Glutkrater je Mid-Weg 1 Außenturm + gemeinsamer Basisturm */ : lane === 'mid' ? [0.331, 0.163] /* 08.12.: Mitte nur 2 Türme (Entscheidung des Nutzers) */ : [0.415, 0.278, 0.163]) /* 08.12. (Nutzer: Türme zu nah beieinander): Abstand je Lane mind. 10 m, Basis entzerrt */ /* 23.11. abends: Basisturm weiter vom Inhibitor (Sturmarchipel: Seekanal davor) */ /* 23.11.: Basis entzerrt (Türme/Inhibitoren standen zu dicht) */.slice(0, lane === 'mid2' ? 1 : 3) /* 19.11.: äußere Türme weiter zurück, damit zwischen den Türmen eine freie Zone bleibt */.forEach((t, i) => {
      const [x, z] = towerPos(lane, t);
      const n = i + 1; // 1 = Außenturm, 2 = Innenturm, 3 = Basisturm
      const needs = (c) => (n === 1 ? undefined : n === 2 && shared ? [`${c}M1`, `${c}C1`] : `${c}${T[lane]}${n - 1}`); // Glutkrater: gemeinsamer Basisturm braucht Nord ODER Süd
      structures.push({ key: `b${T[lane]}${n}`, team: 'blue', kind: 'tower', x, z, needs: needs('b'), needMode: 'any', lane });
      const [rx, rz] = S([x, z]);
      structures.push({ key: `r${T[lane]}${n}`, team: 'red', kind: 'tower', x: rx, z: rz, needs: needs('r'), needMode: 'any', lane });
    });
    if (lane === 'mid2') continue;
    // Inhibitor (23.11., Wunsch des Nutzers): hinter dem Basisturm. Fällt er, bekommt der Gegner auf dieser Lane Super-Minions
    const tI = lane === 'mid' ? 0.08 : 0.09; // 08.12.: Inhibitoren weiter vor, Platz für die Nexus-Türme // 23.11.: Mid-Inhibitor etwas weiter vor, damit er nicht am Nexus-Turm klebt
    const [ix, iz] = towerPos(lane, tI);
    const lastT = lane === 'mid' ? 2 : 3; // Mitte: nur 2 Türme (Glutkrater: Basisturm M2 gemeinsam)
    structures.push({ key: `bI${T[lane]}`, team: 'blue', kind: 'inhib', x: ix, z: iz, needs: `b${T[lane]}${lastT}`, lane });
    const [jx, jz] = S([ix, iz]);
    structures.push({ key: `rI${T[lane]}`, team: 'red', kind: 'inhib', x: jx, z: jz, needs: `r${T[lane]}${lastT}`, lane });
  }
  for (const [team, f] of [['blue', (p) => p], ['red', S]]) {
    const t = team[0];
    // Nexus-Türme zwischen den Lanes (nicht auf den Wegen)
    const [n1x, n1z] = f(k([-29.97, -21.31])), [n2x, n2z] = f(k([-21.31, -29.97])), [nx, nz] = f(BN); // 08.12. abends: neben den Nexus, Ringe berühren sich nicht // 08.12.: weiter auseinander (vorher 7 m, jetzt über 15 m) // 23.11. abends: näher an den Nexus (Platz zu den Inhibitoren)
    const inhibs = laneList.filter((l) => l !== 'mid2').map((l) => `${t}I${T[l]}`); // Nexus-Türme erst angreifbar, wenn ein Inhibitor gefallen ist
    structures.push({ key: `${t}N1`, team, kind: 'tower', x: n1x, z: n1z, needs: inhibs, needMode: 'any' });
    structures.push({ key: `${t}N2`, team, kind: 'tower', x: n2x, z: n2z, needs: inhibs, needMode: 'any' });
    structures.push({ key: `${t}X`, team, kind: 'nexus', x: nx, z: nz, needs: [`${t}N1`, `${t}N2`], needMode: 'all' });
  }

  // Dschungel-Wände (Bäume und Felsen als Hindernisse) – erst für das obere blaue Viertel, dann gespiegelt
  const FJD = opt.layout === 'fjord'; // Frostfjord (Skizze des Nutzers 23.11.): vereister Fjord quer durch die Mitte, Schneekamm, Lawinen
  const ARC = opt.layout === 'archipel'; // Sturmarchipel (Skizze des Nutzers 23.11.): Inseln, Seekanäle mit Brücken, Sturm-Schreine, Sturm-Monument
  const TMP = opt.layout === 'temple'; // Dschungeltempel (Skizze des Nutzers 23.11.): Tempelplatz in der Mitte, Fluss, Ruinen
  const DES = opt.layout === 'desert'; // Kristallwüste (Skizze des Nutzers 23.11.): Schlucht mit Kristallen und Ruinen
  const walls = DES ? [
    // wie der Smaragd-Riss, aber mehr Felswände (Canyon) – Wege bleiben frei
    [[-24.5, -15], [-24.5, -5]], [[-24.5, 1], [-21, 9]], [[-16.5, -8.5], [-10.5, -2.5]], [[-17, 3], [-13, 7.5]], [[-17.5, 24.5], [-11.5, 25.5]],
    [[-25, 15], [-25, 20]], [[-8, 18], [-3.5, 21]],
  ] : opt.layout === 'glut' ? [
    [[-24.5, -15], [-24.5, -8]], [[-21, 2], [-17, 1.5]], [[-25, 18], [-21.5, 21.5]], // 23.11.: Wand an der Ecke [[-30,25],[-27,22]] entfernt – sie stand auf Top-/Bot-Lane, Minions blieben hängen
  ] : [
    [[-24.5, -15], [-24.5, -5]], [[-24.5, 1], [-21, 9]], [[-16.5, -8.5], [-10.5, -2.5]], [[-17, 3], [-13, 7.5]], [[-17.5, 24.5], [-11.5, 25.5]],
  ];
  const quarter = [];
  for (const [a0, b0] of walls) {
    const a = k(a0), b = k(b0);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(l / 1.5) + 1);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      quarter.push([+(a[0] + (b[0] - a[0]) * k).toFixed(2), +(a[1] + (b[1] - a[1]) * k).toFixed(2), DES ? 'canyon' : i % 3 === 1 ? (TMP ? 'ruinwall' : 'rock') : 'tree']);
    }
  }
  const blueHalf = [...quarter, ...quarter.map(([x, z, k]) => [...M([x, z]), k])];
  const obstacles = [...blueHalf, ...blueHalf.map(([x, z, k]) => [...S([x, z]), k])].map(([x, z, kind]) => ({ kind, x, z, r: kind === 'rock' || kind === 'canyon' || kind === 'ruinwall' ? 1.15 : 1.05, wall: true }));
  // Sturmarchipel: Seekanäle (nicht begehbar) trennen die Inseln – nur über Brücken (Lücken in der Kette) kommt man hinüber
  let channels = null, bridges = null, shrines = null;
  if (ARC) {
    const chQ = [{ a: [-26.5, -7.5], b: [-15.5, -7.5], gap: 0.5 }, { a: [-24, 24], b: [-14.5, 14.5], gap: 0.5 }];
    const chK = chQ.map((c) => ({ a: k(c.a), b: k(c.b), gap: c.gap }));
    const all = [];
    for (const c of [...chK, ...chK.map((c) => ({ a: M(c.a), b: M(c.b), gap: c.gap }))]) { all.push(c); all.push({ a: S(c.a), b: S(c.b), gap: c.gap }); }
    // doppelte (der Fluss-Kanal ist für Blau und Rot derselbe) entfernen
    const key = (c) => [c.a, c.b].map((p) => p.map((v) => Math.round(v * 10)).join(',')).sort().join('|');
    const seen = new Set(); channels = all.filter((c) => (seen.has(key(c)) ? false : seen.add(key(c))));
    bridges = [];
    for (const c of channels) {
      const L0 = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]), n = Math.round(L0 / 1.4) + 1, dx = (c.b[0] - c.a[0]) / L0, dz = (c.b[1] - c.a[1]) / L0;
      const gx = c.a[0] + (c.b[0] - c.a[0]) * c.gap, gz = c.a[1] + (c.b[1] - c.a[1]) * c.gap;
      bridges.push({ x: +gx.toFixed(2), z: +gz.toFixed(2), a: Math.atan2(dz, dx) });
      for (let i = 0; i < n; i++) {
        const x = c.a[0] + (c.b[0] - c.a[0]) * (i / (n - 1)), z = c.a[1] + (c.b[1] - c.a[1]) * (i / (n - 1));
        if (Math.hypot(x - gx, z - gz) < 2.0) continue; // Brücke
        obstacles.push({ kind: 'sea', x: +x.toFixed(2), z: +z.toFixed(2), r: 1.25, wall: true });
      }
    }
    const shQ = [k([-14.5, 1.5])], shB = [...shQ, ...shQ.map(M)];
    shrines = [...shB, ...shB.map(S)].map(([x, z], i) => ({ id: i, x, z }));
  }
  // Dschungeltempel: Tempelmauer rund um den Platz in der Mitte – 4 Durchgänge (Mid-Lane und Fluss) = Engpässe
  let altar = null, roads = null;
  if (TMP) {
    const R = 5.6 * K;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const gap = [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4].some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.36)
        || [0, Math.PI].some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.2); // 23.11. abends: Tore für den Ost-West-Weg
      if (!gap) obstacles.push({ kind: 'templewall', x: +(Math.cos(a) * R).toFixed(2), z: +(Math.sin(a) * R).toFixed(2), r: 0.85, wall: true });
    }
    altar = { x: 0, z: 0, r: 2.3 };
    // Ost-West-Weg durch den Dschungel (Wunsch des Nutzers 23.11. abends, wie auf seiner Skizze): von der Top-Lane (West) durch
    // den Tempel zur Bot-Lane (Ost). Kein Minion-Weg, nur eine Abkürzung. Die Osthälfte ist die Westhälfte um die Mitte gedreht
    // → für Blau und Rot gleich (Blau kommt von der Top-Lane, Rot von der Bot-Lane)
    const westRoad = [[-38.6, -0.8], [-33, -2.2], [-28.6, -4.6], [-23, -4.1], [-17.5, -2], [-10.5, -0.6], [-7.3, 0], [0, 0]];
    roads = [[...westRoad, ...westRoad.slice(0, -1).reverse().map(([x, z]) => [-x, -z])]];
    const ruinQ = [[-19, -13], [-27, 4.5], [-21.5, 18.5]].map(k);
    const ruinB = [...ruinQ, ...ruinQ.map(M)];
    obstacles.push(...[...ruinB, ...ruinB.map(S)].map(([x, z]) => ({ kind: 'ruin', x, z, r: 0.75 })));
  }
  // Kristallwüste: Ruinen-Säulen (Deckung) und Kristallhöhlen-Paare (Tunnel: kurz stehen bleiben → am anderen Ende heraus)
  let caves = null, caveSpotsLater = false;
  if (DES) {
    const ruinQ = [[-19, -13], [-27, 4.5], [-8.5, 13.5], [-21.5, 18.5], [-15, 25.8]].map(k);
    const ruinB = [...ruinQ, ...ruinQ.map(M)];
    obstacles.push(...[...ruinB, ...ruinB.map(S)].map(([x, z]) => ({ kind: 'ruin', x, z, r: 0.75 })));
    const pairQ = [[k([-21.5, -12]), k([-13, 19])]]; // eigener Dschungel ↔ Fluss an der Boss-Grube (unten: an der Objektiv-Grube)
    const pairB = [...pairQ, ...pairQ.map(([a, b]) => [M(a), M(b)])];
    caves = [...pairB, ...pairB.map(([a, b]) => [S(a), S(b)])].map(([a, b], i) => ({ id: i, a: { x: a[0], z: a[1] }, b: { x: b[0], z: b[1] } }));
    caveSpotsLater = true;
  }
  if (opt.layout === 'glut') obstacles.push({ kind: 'crater', x: 0, z: 0, r: 6.4 * K }); // Glutkrater: der Krater in der Mitte ist nicht begehbar
  else if (!TMP && !ARC) obstacles.push({ kind: 'crystal', x: 3.4 * K, z: -3.4 * K, r: 0.8 }, { kind: 'crystal', x: -3.4 * K, z: 3.4 * K, r: 0.8 });

  // Fluss als Kette flacher Wasserstellen (begehbar), quer zur Mitte
  let ponds = [[-21, 21], [-17, 17], [-7, 7]].map(k).flatMap((p) => [p, M(p)]).map(([x, z]) => ({ x, z, rx: 3.0, rz: 3.0 }));
  if (opt.layout === 'glut') {
    // Flüsse (Wasser) neben Boss- und Objektiv-Grube, dazu Lava-Schlote am Kraterrand (brechen aus, treffen die Mid-Lanes)
    const river = [[-18, 18], [-22, 14], [-14, 22]].map(k).flatMap((p) => [p, M(p)]).map(([x, z], i) => ({ x, z, rx: i < 2 ? 2.7 : 2.3, rz: i < 2 ? 2.7 : 2.3 }));
    const vents = [[-5.6, 5.6], [-7.8, -1.1], [1.1, 7.8]].map(k).flatMap((p) => [p, M(p)]).map(([x, z]) => ({ x, z, rx: 1.9, rz: 1.9, lava: true }));
    ponds = [...river, ...vents];
  }
  if (DES) ponds = ponds.map((p) => ({ ...p, rx: 3.2, rz: 3.2, sand: true }));
  if (FJD) ponds = [[-21.5, 21.5, 2.6], [-16.5, 16.5, 3.0], [-7.5, 7.5, 3.1], [-3, 3, 2.6]].map(([x, z, r]) => [k([x, z]), r * K * 0.85]).flatMap(([p, r]) => [[p, r], [M(p), r]])
    .concat([[[0, 0], 3.2 * K * 0.85]]).map(([[x, z], r]) => ({ x, z, rx: +r.toFixed(2), rz: +r.toFixed(2), ice: true })); // vereister Fjord: Glatteis (schneller, man rutscht weiter)
  if (ARC) ponds = []; // Sturmarchipel: statt Fluss-Teichen tiefe Seekanäle
  if (TMP) ponds = [...ponds.map((p) => ({ ...p, rx: 2.8, rz: 2.8 })), ...[[-12, 16.5], [-3.5, 10]].map(k).flatMap((q) => [q, M(q)]).map(([x, z]) => ({ x, z, rx: 2.3, rz: 2.3 }))]; // Fluss vom Boss-Becken bis zum Tempel // Kristallwüste: trockener Fluss mit Treibsand (macht langsam)
  // Vulkan-Krater: statt Wasser Lava-Becken (machen Schaden) – im Fluss etwas größer, dazu je Dschungel zwei kleine
  if (opt.lava && opt.layout !== 'glut') {
    ponds = ponds.map((p) => ({ ...p, rx: 3.4, rz: 3.4, lava: true }));
    const extra = [[-20, -9], [-9, -20]].map(k);
    ponds.push(...[...extra, ...extra.map(S)].map(([x, z]) => ({ x, z, rx: 2.5, rz: 2.5, lava: true })));
  }
  // Gebüsch
  const brushQ = (ARC
    ? [{ x: -26.2, z: 6, rx: 1.4, rz: 2.7 }, { x: -11, z: 0.5, rx: 1.8, rz: 1.8 }, { x: -24, z: 15.5, rx: 1.4, rz: 2.4 }, { x: -20.5, z: -11, rx: 2.0, rz: 1.3 }]
    : TMP
    ? [{ x: -26.2, z: 6, rx: 1.4, rz: 2.7 }, { x: -11, z: 0.5, rx: 1.8, rz: 1.8 }, { x: -19.5, z: 22.5, rx: 2.5, rz: 1.4 }, { x: -21, z: -9.5, rx: 1.3, rz: 2.4 }, { x: -6, z: 14.5, rx: 2.2, rz: 1.3 }, { x: -14.5, z: 12, rx: 1.4, rz: 1.4 }]
    : opt.layout === 'glut'
    ? [{ x: -26, z: 1, rx: 1.4, rz: 2.7 }, { x: -11.5, z: -11.5, rx: 2.0, rz: 2.0 }, { x: -21, z: 24.5, rx: 2.5, rz: 1.4 }, { x: -12.5, z: 7, rx: 1.6, rz: 1.6 }]
    : [{ x: -26.2, z: 6, rx: 1.4, rz: 2.7 }, { x: -11, z: 0.5, rx: 1.8, rz: 1.8 }, { x: -19.5, z: 22.5, rx: 2.5, rz: 1.4 }]).map(kb);
  const bm = (b) => ({ x: b.z, z: b.x, rx: b.rz, rz: b.rx });
  const bs = (b) => ({ x: -b.z, z: -b.x, rx: b.rz, rz: b.rx });
  const brushB = [...brushQ, ...brushQ.map(bm)];
  const brush = [...brushB, ...brushB.map(bs)];
  // Monster-Lager (je Team 4) und Boss-Gruben im Fluss
  const campQ = [{ x: -20, z: -1, type: 'kroete' }, { x: -21, z: 14, type: 'motte' }].map(kb);
  // Glutkrater: 5 Lager je Team wie auf der Skizze (Blauer Buff, Gromp, Wölfe | Roter Buff, Raptoren)
  const campB = opt.layout === 'glut'
    ? [{ x: -22, z: -4, type: 'blueBuff' }, { x: -25, z: 9, type: 'kroete' }, { x: -18, z: 8, type: 'luchs' }, { x: -4, z: -22, type: 'redBuff' }, { x: 8, z: -18, type: 'motte' }].map(kb)
    : [...campQ, { ...campQ[0], x: campQ[0].z, z: campQ[0].x }, { x: campQ[1].z, z: campQ[1].x, type: 'luchs' }];
  const camps = [...campB, ...campB.map((c) => ({ ...c, x: -c.z, z: -c.x }))].map((c, i) => ({ ...c, id: 'c' + i }));
  if (caveSpotsLater) for (const c of caves) for (const q of [c.a, c.b]) { q.arc = pickCaveArc(q, camps); for (const o of caveRockSpots(q)) obstacles.push({ kind: 'caverock', x: o.x, z: o.z, r: 0.85 }); }
  // Dschungeltempel: große Steinköpfe hinter den Boss-Becken sind feste Hindernisse (08.12.: man lief durch sie hindurch)
  if (TMP) for (const [bx, bz] of [[-12 * K, 12 * K], [12 * K, -12 * K]]) {
    const l = Math.hypot(bx, bz), ox = bx / l, oz = bz / l;
    const sz = Math.sign(bz); // Blick zur nahen Basis-Seite (zur Kamera hin), leicht zur Mitte gedreht
    obstacles.push({ kind: 'stonehead', x: +(bx + ox * 4.6).toFixed(2), z: +(bz + oz * 4.6).toFixed(2), r: 1.35, face: Math.atan2(-0.55 * Math.sign(bx), sz) });
  }
  return {
    id: opt.id || 'rift', name: opt.name || 'Smaragd-Riss', theme: opt.theme || 'forest', lava: !!opt.lava, crater: opt.layout === 'glut' ? { x: 0, z: 0, r: 6.4 * K } : null,
    // Glutkrater (Wunsch 23.11.): Lava-Regen alle 5 Min, Heimvorteil Feuer (+4 % Schaden, halber Lava-Schaden), Pflanze/Eis −3 % Schaden
    lavaRain: opt.layout === 'glut', home: opt.layout === 'glut' ? { F: { pow: 1.04, lava: 0.5 }, P: { pow: 0.97 }, I: { pow: 0.97 } }
      : DES ? { G: { pow: 1.04, sand: 0 }, W: { pow: 0.97 } }
      : TMP ? { P: { pow: 1.04 }, F: { pow: 0.97 } }
      : ARC ? { L: { pow: 1.04 }, G: { pow: 0.97 } }
      : FJD ? { I: { pow: 1.04, ice: 1.5 }, F: { pow: 0.97 } } : null, // Frostfjord: Eis im Vorteil (auf Glatteis noch schneller), Feuer leicht im Nachteil // Sturmarchipel: Luft im Vorteil, Boden leicht im Nachteil // Dschungeltempel: Pflanze im Vorteil, Feuer leicht im Nachteil // Kristallwüste: Boden im Vorteil (auch kein Treibsand), Wasser leicht im Nachteil
    caves, sandstorm: DES, altar, roads, monsoon: TMP, channels, bridges, shrines, monument: ARC ? { x: 0, z: 0 } : null, avalanche: FJD,
    shape: 'rect', hx: 34 * K, hz: 34 * K, worldSize: Math.round(112 * K), lane: true, rift: true, forestScale: 0.5,
    spawns: { blue: { x: -30.5 * K, z: -30.5 * K, facing: Math.PI / 4 }, red: { x: 30.5 * K, z: 30.5 * K, facing: -3 * Math.PI / 4 } },
    lanes, structures, obstacles, ponds, brush, camps,
    bosses: opt.layout === 'glut' ? { A: { x: -13 * K, z: 13 * K }, B: { x: 13 * K, z: -13 * K } } : { A: { x: -12 * K, z: 12 * K }, B: { x: 12 * K, z: -12 * K } },
    waveEvery: 30, firstWave: 12,
    towerRange: 9.0, // 19.11.: 11,8 → 9,5 m; 08.12.: 9 m – kein Ring berührt einen anderen
    towerMul: opt.layout === 'glut' ? 1.2 : 1.8, // Glutkrater: mehr Türme (4 Lanes) → jeder einzelne schwächer. (19.11.: 0.8 → 1.8, weil die Mid-KI jetzt richtig mitspielt) Türme schwächer, weil die Wege länger sind und nur Grundangriffe Türme treffen
  };
}
MAPS.rift = buildRift();
// Vulkan-Krater (19.11.2026): gleicher Aufbau wie der Smaragd-Riss (3 Lanes, Dschungel, Bosse),
// aber Asche-Boden, verkohlte Bäume und Lava-Becken, die Schaden machen
// 23.11.: nach der Skizze des Nutzers zum „Glutkrater“ umgebaut (Krater in der Mitte, geteilte Mid-Lane, Buff-Lager)
MAPS.volcano = buildRift({ id: 'volcano', name: 'Glutkrater', theme: 'volcano', lava: true, layout: 'glut' });
// Kristallwüste (23.11.2026, nach der Skizze des Nutzers): Wüsten-Schlucht mit Kristallen und Ruinen, 3 Lanes,
// trockener Fluss mit Treibsand, Kristallhöhlen als Tunnel, Sandsturm alle 5 Minuten
MAPS.desert = buildRift({ id: 'desert', name: 'Kristallwüste', theme: 'desert', layout: 'desert' });
// Dschungeltempel (23.11.2026, nach der Skizze des Nutzers): verlorener Tempel im Dschungel, Tempelplatz mit Altar in der Mitte,
// Fluss mit Becken, Ruinen, viele versteckte Pfade im Gebüsch, Monsun-Regen alle 5 Minuten
MAPS.temple = buildRift({ id: 'temple', name: 'Dschungeltempel', theme: 'temple', layout: 'temple' });
// Sturmarchipel (23.11.2026, nach der Skizze des Nutzers): Inseln mit Klippen und Nadelwald, Seekanäle mit Steinbrücken,
// 4 Sturm-Schreine (Buff zum Einsammeln) und das Sturm-Monument in der Mitte (Sturmwächter besiegen = Sturmmacht fürs Team)
MAPS.archipel = buildRift({ id: 'archipel', name: 'Sturmarchipel', theme: 'archipel', layout: 'archipel' });
// Frostfjord (23.11.2026, nach der Skizze des Nutzers): verschneite Fjord-Landschaft, vereister Fluss quer durch die Mitte (Glatteis),
// Lawinen auf Top- und Bot-Lane
MAPS.fjord = buildRift({ id: 'fjord', name: 'Frostfjord', theme: 'fjord', layout: 'fjord' });

// ===================== Battle Royale: „Insel der Legenden“ (23.11.2026, nach der Skizze des Nutzers) =====================
// Runde Insel, 170 m breit (Radius 85 m). Norden = +z, Osten = +x. Orte wie auf der Skizze:
// Frostgipfel (N), Sturmklippen (NW), Kristallwald (W), Sumpflager (W/SW), Wüstenruinen (SW), Zentraler Krater (Mitte),
// Verlassene Fabrik (O), Tempelbezirk (O/SO), Hafenstadt (S). Zwei Flüsse mit Brücken, Straßen-Ring um den Krater,
// Höhlen-Tunnel, Sprungplattformen, Beute-Zonen und Gefahren-Zonen (Mini-Boss + viele Truhen). Kein Respawn (Entscheidung des Nutzers).
export const ISLAND_PLACES = [
  { id: 'frost', name: 'Frostgipfel', biome: 'fjord', x: 28, z: 60, r: 27 },
  { id: 'cliffs', name: 'Sturmklippen', biome: 'cliffs', x: -48, z: 52, r: 23 },
  { id: 'crystal', name: 'Kristallwald', biome: 'crystal', x: -48, z: 21, r: 20 },
  { id: 'swamp', name: 'Sumpflager', biome: 'swamp', x: -58, z: -10, r: 20 },
  { id: 'desert', name: 'Wüstenruinen', biome: 'desert', x: -44, z: -48, r: 27 },
  { id: 'crater', name: 'Zentraler Krater', biome: 'volcano', x: 0, z: 0, r: 21 },
  { id: 'factory', name: 'Verlassene Fabrik', biome: 'factory', x: 58, z: 24, r: 20 },
  { id: 'temple', name: 'Tempelbezirk', biome: 'temple', x: 58, z: -17, r: 20 },
  { id: 'harbor', name: 'Hafenstadt', biome: 'harbor', x: 26, z: -50, r: 23 },
];
export const ISLAND_BIOMES = ['volcano', 'desert', 'temple', 'fjord', 'cliffs', 'crystal', 'swamp', 'factory', 'harbor', 'forest'];
// Gebiet an einem Punkt: der nächste Ort (relativ zu seiner Größe), sonst Wiese/Wald
// Große Insel (27.11.2026, Wunsch des Nutzers): dieselbe Insel, alles um den Faktor S weiter auseinander
let PLACES_NOW = ISLAND_PLACES;
export function setIslandScale(S) { PLACES_NOW = S === 1 ? ISLAND_PLACES : ISLAND_PLACES.map((q) => ({ ...q, x: q.x * S, z: q.z * S, r: q.r * S })); }
export function islandPlace(x, z) {
  let best = null, bk = 1;
  for (const q of PLACES_NOW) { const k = Math.hypot(x - q.x, z - q.z) / q.r; if (k < bk) { bk = k; best = q; } }
  return best;
}
export const islandBiome = (x, z) => islandPlace(x, z)?.biome || 'forest';
function buildIsland(S = 1, big = false) {
  setIslandScale(S);
  const R = Math.round(85 * S), A = S * S; // A: Fläche wächst mit S²
  const n = (k, f = A) => Math.round(k * f); // Anzahl hochrechnen
  const sc = (pts) => pts.map(([x, z]) => [+(x * S).toFixed(2), +(z * S).toFixed(2)]);
  let seed = 9173; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const P = Object.fromEntries(ISLAND_PLACES.map((q) => [q.id, { ...q, x: q.x * S, z: q.z * S, r: q.r * S }]));
  const obstacles = [], ponds = [], brush = [], camps = [], chests = [], healPacks = [], decor = [], plazas = [];
  const taken = []; // belegte Kreise [x, z, r]
  const free = (x, z, rad) => Math.hypot(x, z) < R - 4 && !taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + rad);
  const put = (x, z, rad) => { taken.push([x, z, rad]); };
  const place = (n, gen, rad, fn) => { let k = 0, t = 0; while (k < n && t++ < 600) { const [x, z] = gen(); if (free(x, z, rad)) { put(x, z, rad); fn(+x.toFixed(2), +z.toFixed(2)); k++; } } };
  const around = (q, dMin, dMax) => () => { const a = rnd() * Math.PI * 2, d = dMin + rnd() * (dMax - dMin); return [q.x + Math.cos(a) * d, q.z + Math.sin(a) * d]; };
  const anywhere = () => { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * (R - 6); return [Math.cos(a) * d, Math.sin(a) * d]; };
  const ob = (kind, x, z, r, extra = {}) => obstacles.push({ kind, x: +x.toFixed(2), z: +z.toFixed(2), r, ...extra });

  // --- Flüsse (nur über Brücken passierbar) ---
  const rivers = [
    // West-Fluss: aus den Bergen nördlich, am Kristallwald vorbei, endet südlich des Kraters in einem See
    { pts: sc([[-20, 66], [-17, 40], [-24, 26], [-29, 14], [-29, 6], [-26, -6], [-20, -17], [-16, -27]]), bridges: [1, 4, 6], lake: [-15 * S, -31 * S] },
    // Ost-Fluss: von der Ostküste an der Fabrik vorbei, am Tempelbezirk entlang in den Hafen
    { pts: sc([[80, -2], [53, -2], [40, -5], [33, -13], [34, -23], [37, -33]]), bridges: big ? [0, 1, 3, 4] : [1, 3], lake: null },
  ];
  const channels = [], bridges = [];
  for (const rv of rivers) {
    for (let i = 0; i < rv.pts.length - 1; i++) {
      const a = rv.pts[i], b = rv.pts[i + 1];
      // Brücke in der Mitte des Abschnitts, wenn dieser Abschnitt eine Brücke hat (Index = Abschnitt)
      const gap = rv.bridges.includes(i) ? 0.5 : big && rv.pts === rivers[0].pts && [0, 2, 5].includes(i) ? 0.5 : null; // große Insel: mehr Brücken
      channels.push({ a, b, gap });
      const L0 = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(L0 / 1.4) + 1), dx = (b[0] - a[0]) / L0, dz = (b[1] - a[1]) / L0;
      let gx = null, gz = null;
      if (gap != null) { gx = a[0] + (b[0] - a[0]) * gap; gz = a[1] + (b[1] - a[1]) * gap; bridges.push({ x: +gx.toFixed(2), z: +gz.toFixed(2), a: Math.atan2(dz, dx) }); }
      for (let k = 0; k < n; k++) {
        const x = a[0] + (b[0] - a[0]) * (k / (n - 1)), z = a[1] + (b[1] - a[1]) * (k / (n - 1));
        if (gx != null && Math.hypot(x - gx, z - gz) < 2.0) continue;
        ob('sea', x, z, 1.25, { wall: true });
        put(x, z, 2.4);
      }
      if (gx != null) put(gx, gz, 3.2); // Brücken-Zugang frei halten
    }
    if (rv.lake) { ponds.push({ x: rv.lake[0], z: rv.lake[1], rx: 4.2, rz: 3.2 }); put(rv.lake[0], rv.lake[1], 4.5); }
  }

  // --- Zentraler Krater (nicht begehbar, Lava-See) mit Straßen-Ring ---
  const crater = { x: 0, z: 0, r: +(11 * S).toFixed(1) };
  ob('crater', 0, 0, crater.r); put(0, 0, crater.r + 3);

  // --- Höhlen-Tunnel (kurz im Eingang stehen bleiben → am anderen Ende heraus) ---
  const cavePairs = [[[-55, 40], [53, 45]], [[-46, 12], [-55, -50]], [[0, -16], [0, 16]], ...(big ? [[[66, 5], [-8, -66]]] : [])].map((pr) => sc(pr)); // Klippen↔Frostgipfel, Kristallwald↔Wüste, unter dem Krater durch
  const caves = cavePairs.map(([a, b], i) => ({ id: i, a: { x: a[0], z: a[1] }, b: { x: b[0], z: b[1] } }));
  for (const c of caves) for (const p of [c.a, c.b]) { put(p.x, p.z, 3.4); for (const o of caveRockSpots(p)) ob('caverock', o.x, o.z, 0.85); }

  // --- Sprungplattformen: drauflaufen → man fliegt zum Zielpunkt ---
  const jumpPads = [
    { x: -3, z: 56, tx: -4, tz: 30 }, { x: -38, z: 41, tx: -18, tz: 24 }, { x: -16, z: -20, tx: -33, tz: -36 },
    { x: 13, z: -20, tx: 22, tz: -38 }, { x: 27, z: 21, tx: 47, tz: 33 },
    ...(big ? [{ x: 50, z: -38, tx: 60, tz: -10 }, { x: -60, z: 12, tx: -66, tz: -12 }, { x: 8, z: 46, tx: 30, tz: 44 }] : []),
  ].map((j, i) => ({ id: i, x: +(j.x * S).toFixed(2), z: +(j.z * S).toFixed(2), tx: +(j.tx * S).toFixed(2), tz: +(j.tz * S).toFixed(2) }));
  for (const j of jumpPads) { put(j.x, j.z, 2.2); put(j.tx, j.tz, 2.2); }

  // --- Orte ---
  const F = P.frost;
  ob('peak', F.x + 2 * S, F.z + 10 * S, 4.2); put(F.x + 2 * S, F.z + 10 * S, 5); ob('peak', F.x - 12, F.z + 6, 3.4); put(F.x - 12, F.z + 6, 4.2); ob('peak', F.x + 16, F.z + 2, 3.6); put(F.x + 16, F.z + 2, 4.4);
  place(n(7, S), around(F, 6 * S, 22 * S), 2.6, (x, z) => ob('peak', x, z, 1.6 + rnd() * 1.2));
  place(n(9, S), around(F, 4 * S, 24 * S), 1.8, (x, z) => ob('pine', x, z, 1.0));
  place(n(3, S), around(F, 4 * S, 18 * S), 3.4, (x, z) => ponds.push({ x, z, rx: 3.2, rz: 2.4, ice: true }));
  const C = P.cliffs;
  place(n(14, S), around(C, 4 * S, 20 * S), 2.4, (x, z) => ob('cliffwall', x, z, 1.4));
  place(n(8, S), around(C, 3 * S, 20 * S), 1.8, (x, z) => ob('pine', x, z, 1.0));
  const K = P.crystal;
  place(n(14, S), around(K, 2 * S, 17 * S), 1.8, (x, z) => ob('bigcrystal', x, z, 1.0));
  place(n(9, S), around(K, 3 * S, 18 * S), 1.8, (x, z) => ob('tree', x, z, 1.0));
  const W = P.swamp;
  place(n(6, S), around(W, 2 * S, 16 * S), 3.6, (x, z) => ponds.push({ x, z, rx: 3.0 + rnd(), rz: 2.4 + rnd() * 0.8, swamp: true }));
  place(n(5, S), around(W, 3 * S, 15 * S), 2.4, (x, z) => ob('hut', x, z, 1.5));
  place(n(8, S), around(W, 2 * S, 18 * S), 1.6, (x, z) => ob('tree', x, z, 0.9));
  const D = P.desert;
  place(n(12, S), around(D, 3 * S, 24 * S), 2.4, (x, z) => ob('canyon', x, z, 1.2));
  place(n(8, S), around(D, 2 * S, 20 * S), 1.6, (x, z) => ob('ruin', x, z, 0.75));
  place(n(3, S), around(D, 4 * S, 20 * S), 3.6, (x, z) => ponds.push({ x, z, rx: 3.0, rz: 2.6, sand: true }));
  place(n(4, S), around(P.crater, 13.5 * S, 19 * S), 2.2, (x, z) => ob('rock', x, z, 1.1));
  place(n(2, S), around(P.crater, 14 * S, 20 * S), 3.0, (x, z) => ponds.push({ x, z, rx: 2.2, rz: 2.2, lava: true }));
  const Fa = P.factory;
  ob('factory', Fa.x + 2, Fa.z + 2, 3.6); put(Fa.x + 2, Fa.z + 2, 4.6);
  ob('factory', Fa.x - 9, Fa.z - 4, 3.0); put(Fa.x - 9, Fa.z - 4, 4.0);
  for (const [dx, dz] of [[6, 9], [9, 6], [-4, 8]]) { ob('chimney', Fa.x + dx, Fa.z + dz, 0.9); put(Fa.x + dx, Fa.z + dz, 1.6); }
  place(n(10, S), around(Fa, 5 * S, 16 * S), 1.4, (x, z) => ob('crate', x, z, 0.65));
  plazas.push({ x: Fa.x, z: Fa.z, r: 13 });
  const T = P.temple;
  ob('pyramid', T.x + 3, T.z - 2, 4.6); put(T.x + 3, T.z - 2, 5.6);
  place(n(8, S), around(T, 7 * S, 17 * S), 1.8, (x, z) => ob(rnd() < 0.5 ? 'ruin' : 'ruinwall', x, z, 0.9));
  place(n(9, S), around(T, 6 * S, 19 * S), 1.8, (x, z) => ob('tree', x, z, 1.0));
  place(n(2, S), around(T, 8 * S, 15 * S), 3.2, (x, z) => ponds.push({ x, z, rx: 2.8, rz: 2.2 }));
  plazas.push({ x: T.x + 3, z: T.z - 2, r: 8 });
  const H = P.harbor;
  const hb = H.z - 21 * S - (S - 1) * 6; // Hafenbecken bis an die Küste
  ponds.push({ x: H.x + 2, z: hb, rx: 15 * S, rz: 6 * S, harbor: true }); put(H.x + 2, hb, 9 * S); // Hafenbecken an der Südküste
  for (const [dx, dz] of [[-12, 6], [-6, 8], [0, 9], [7, 7], [13, 4], [-14, -1], [-8, 1], [9, 0], [15, -4], [-10, -7], [3, -6], [10, -9]]) {
    const x = H.x + dx, z = H.z + dz; if (!free(x, z, 1.9)) continue; put(x, z, 2.2); ob('house', x, z, 1.6, { roof: Math.floor(rnd() * 4), rot: rnd() * 0.4 - 0.2 });
  }
  for (const [dx, dz, a] of [[-6, -14, 0], [6, -15, 0], [0, -17, 1.57]]) decor.push({ kind: 'pier', x: H.x + dx * S, z: hb + (dz + 21) * S, a });
  for (const [dx, dz] of [[-10, -21], [12, -22]]) decor.push({ kind: 'boat', x: H.x + dx * S, z: hb + (dz + 21) * S, a: rnd() * 6 });
  plazas.push({ x: H.x, z: H.z, r: 16 });
  if (big) { // große Insel: zweites Viertel der Hafenstadt + Lagerhallen der Fabrik + Dorf auf der Wiese
    for (const [dx, dz] of [[-24, 4], [-20, 9], [22, 8], [26, 2], [20, -3]]) { const x = H.x + dx, z = H.z + dz; if (!free(x, z, 1.9)) continue; put(x, z, 2.2); ob('house', x, z, 1.6, { roof: Math.floor(rnd() * 4), rot: rnd() * 0.4 - 0.2 }); }
    for (const [dx, dz] of [[14, -12], [-16, 10]]) { const x = Fa.x + dx, z = Fa.z + dz; if (!free(x, z, 3.4)) continue; ob('factory', x, z, 2.8); put(x, z, 3.8); }
    for (const [cx, cz] of [[-70, 60], [72, 55], [-15, 95], [95, -55]]) for (let i = 0; i < 4; i++) { const x = cx + (rnd() - 0.5) * 12, z = cz + (rnd() - 0.5) * 12; if (Math.hypot(x, z) > R - 8 || !free(x, z, 1.9)) continue; put(x, z, 2.2); ob('house', x, z, 1.6, { roof: Math.floor(rnd() * 4), rot: rnd() * 0.4 - 0.2 }); }
  }

  // --- Wiesen und Wald zwischen den Orten ---
  place(n(46), anywhere, 2.0, (x, z) => { if (!islandPlace(x, z)) ob(rnd() < 0.75 ? 'tree' : 'rock', x, z, 1.0); else taken.pop(); });
  // Gebüsch zum Verstecken
  place(n(34), anywhere, 2.6, (x, z) => brush.push({ x, z, rx: 1.6 + rnd() * 0.8, rz: 1.3 + rnd() * 0.6 }));

  // --- Gefahren-Zonen: Mini-Boss + Truhen; Beute-Zonen: mehrere Truhen ---
  const danger = [[-41, 48, 'klippenboss'], [30, 54, 'frostboss'], [8, -16, 'kraterboss'], [63, 15, 'fabrikboss'], [35, -42, 'hafenboss'], [-40, -52, 'wuestenboss'], ...(big ? [[-62, -8, 'kraterboss'], [56, -22, 'klippenboss']] : [])].map(([x, z, t]) => [x * S, z * S, t]);
  const minibosses = [];
  for (const [x, z, type] of danger) {
    let bx = x, bz = z;
    for (let t = 0; t < 80 && !free(bx, bz, 2.2); t++) { bx = x + (rnd() - 0.5) * (4 + t * 0.2); bz = z + (rnd() - 0.5) * (4 + t * 0.2); }
    put(bx, bz, 2.2); minibosses.push({ x: +bx.toFixed(2), z: +bz.toFixed(2), type });
    place(big ? 4 : 3, () => [bx + (rnd() - 0.5) * 12, bz + (rnd() - 0.5) * 12], 1.3, (cx, cz) => chests.push({ x: cx, z: cz, rich: true }));
  }
  const lootZones = [[-12, 66], [-10, 47], [-36, 30], [-46, 6], [-68, -18], [-27, -42], [14, 30], [42, 18], [74, -16]].map(([x, z]) => [x * S, z * S]);
  for (const [x, z] of lootZones) place(big ? 3 : 2, () => [x + (rnd() - 0.5) * 10, z + (rnd() - 0.5) * 10], 1.3, (cx, cz) => chests.push({ x: cx, z: cz }));
  place(n(14), anywhere, 1.3, (x, z) => chests.push({ x, z }));
  place(n(26, big ? A : 1), anywhere, 1.4, (x, z) => healPacks.push({ x, z }));
  // Monster-Lager überall verteilt (passend zum Gebiet), sie streifen in ihrem Revier umher
  const monsterFor = (b) => ({ fjord: ['luchs', 'luchs', 'kroete'], volcano: ['kroete', 'motte'], desert: ['kroete', 'kroete', 'luchs'], crystal: ['motte', 'motte', 'luchs'], swamp: ['kroete', 'motte'], temple: ['motte', 'luchs'] }[b] || ['kroete', 'luchs', 'motte']);
  place(n(30, big ? 1.8 : 1), anywhere, 3.0, (x, z) => { const l = monsterFor(islandBiome(x, z)); camps.push({ x, z, type: l[Math.floor(rnd() * l.length)] }); });

  // --- Straßen: Ring um den Krater und Wege zu allen Orten ---
  const roads = [];
  const RR = 22 * S;
  const ring = []; for (let i = 0; i <= 32; i++) { const a = (i / 32) * Math.PI * 2; ring.push([+(Math.cos(a) * RR).toFixed(2), +(Math.sin(a) * RR).toFixed(2)]); } roads.push(ring);
  for (const q of Object.values(P)) {
    if (q.id === 'crater') continue;
    const a = Math.atan2(q.z, q.x), d = Math.hypot(q.x, q.z);
    roads.push([[+(Math.cos(a) * RR).toFixed(2), +(Math.sin(a) * RR).toFixed(2)], [+(q.x * 0.6 + Math.cos(a + 1.3) * 4 * S).toFixed(2), +(q.z * 0.6 + Math.sin(a + 1.3) * 4 * S).toFixed(2)], [q.x, q.z]].filter(() => d > 0));
  }
  roads.push([[P.cliffs.x, P.cliffs.z], [-12 * S, 64 * S], [P.frost.x - 8 * S, P.frost.z]], [[P.crystal.x, P.crystal.z], [P.swamp.x, P.swamp.z], [P.desert.x, P.desert.z]], [[P.desert.x, P.desert.z], [0, -60 * S], [P.harbor.x, P.harbor.z]], [[P.factory.x, P.factory.z], [P.temple.x, P.temple.z]], [[P.temple.x, P.temple.z], [P.harbor.x + 8 * S, P.harbor.z + 6 * S]]);

  setIslandScale(1);
  return {
    id: big ? 'island_big' : 'island', name: big ? 'Insel der Legenden (groß)' : 'Insel der Legenden', theme: 'island', shape: 'circle', radius: R, hx: R + 4, hz: R + 4, worldSize: 2 * (R + 22), lane: false, royale: true, forestScale: big ? 0.22 : 0.32,
    islandScale: S, zoneTime: big ? 1.4 : 1, // große Insel: Sturm lässt sich mehr Zeit (längere Wege)
    noFountain: true, lava: true, biomes: true, crater, caves, channels, bridges, jumpPads, decor, plazas, minibosses,
    spawns: { blue: { x: -70, z: 0, facing: 0 }, red: { x: 70, z: 0, facing: Math.PI } }, // werden beim Start pro Team gesetzt
    obstacles, ponds, brush, camps: camps.map((c, i) => ({ ...c, id: 'c' + i })), chests: chests.map((c, i) => ({ ...c, id: i })), healPacks, roads,
  };
}
MAPS.island = buildIsland();
MAPS.island_big = buildIsland(1.6, true); // ca. 270 m statt 170 m, 2,6× so viel Fläche

// Karten für Klassisch/Rangliste (Auswahl vor dem Match)
export const CLASSIC_MAPS = [
  { id: 'rift', icon: '🌿', name: 'Smaragd-Riss', text: 'Wald, Teiche, Gebüsch' },
  { id: 'volcano', icon: '🌋', name: 'Glutkrater', text: 'Krater, geteilte Mid, Lava-Regen alle 5 Min · 🔥 Feuer-Heimvorteil', img: 'img/maps/glutkrater.webp' },
  { id: 'temple', icon: '🛕', name: 'Dschungeltempel', text: 'Tempel-Altar in der Mitte, Fluss, Monsun · 🌿 Pflanzen-Vorteil', img: 'img/maps/dschungeltempel.webp' },
  { id: 'archipel', icon: '🌊', name: 'Sturmarchipel', text: 'Inseln, Brücken, Sturm-Schreine, Monument · 🌬️ Luft-Vorteil', img: 'img/maps/sturmarchipel.webp' },
  { id: 'fjord', icon: '❄️', name: 'Frostfjord', text: 'Vereister Fjord (Glatteis), Lawinen · 🧊 Eis-Vorteil', img: 'img/maps/frostfjord.webp' },
  { id: 'desert', icon: '🏜️', name: 'Kristallwüste', text: 'Canyon, Treibsand, Höhlen-Tunnel, Sandsturm · 🪨 Boden-Vorteil', img: 'img/maps/kristallwueste.webp' },
];

// Brücken-Arena (19.11.2026, Idee wie ARAM in LoL): eine einzige lange Lane über eine Steinbrücke,
// zufällige Kreaturen, schnelle Kämpfe (10–15 Min). Je Team 2 Lane-Türme + 1 Nexus-Turm + Nexus,
// keine Heilung an der Basis (nur nach dem Tod), dafür Heilpakete auf der Brücke.
function buildBridge() {
  const mid = [[-41, 0], [-20, 0], [0, 0], [20, 0], [41, 0]];
  const structures = [];
  for (const [team, f] of [['blue', 1], ['red', -1]]) {
    const t = team[0];
    structures.push({ key: `${t}M1`, team, kind: 'tower', x: -15 * f, z: 2.3 * f, lane: 'mid' });
    structures.push({ key: `${t}M2`, team, kind: 'tower', x: -26 * f, z: -2.3 * f, needs: `${t}M1`, lane: 'mid' });
    structures.push({ key: `${t}N1`, team, kind: 'tower', x: -33.5 * f, z: 2.6 * f, needs: `${t}M2` });
    structures.push({ key: `${t}X`, team, kind: 'nexus', x: -38.5 * f, z: 0, needs: `${t}N1` });
  }
  const sym = (list) => [...list, ...list.map((o) => ({ ...o, x: -o.x, z: -o.z }))];
  return {
    id: 'bridge', name: 'Brücken-Arena', shape: 'rect', hx: 46, hz: 7, worldSize: 130, lane: true, rift: true, bridge: true,
    noFountain: true, // an der Basis heilt man nicht (nur beim Wiederbeleben)
    shoreX: 30, // bis hier geht die Brücke, dahinter beginnen die Ufer mit den Basen
    spawns: { blue: { x: -43.5, z: 0, facing: 0 }, red: { x: 43.5, z: 0, facing: Math.PI } },
    lanes: { mid }, structures,
    obstacles: sym([{ kind: 'crystal', x: -4, z: 4.6, r: 0.8 }, { kind: 'rock', x: -11.5, z: -5, r: 0.9 }, { kind: 'rock', x: -21.5, z: 5, r: 0.9 }]),
    ponds: [],
    brush: sym([{ x: -7, z: -5.1, rx: 2.2, rz: 1.3 }, { x: -18.5, z: 5.1, rx: 2.2, rz: 1.3 }]),
    camps: [], bosses: null,
    healPacks: sym([{ x: -9, z: 3.9 }, { x: -21.5, z: -3.9 }]),
    waveEvery: 25, firstWave: 8,
    towerRange: 9.5, towerMul: 2.0,
  };
}
MAPS.bridge = buildBridge();
