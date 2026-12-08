// Gold und Shop: verdienen, kaufen (nur in der Basis oder wenn besiegt), aufwerten, verkaufen, Empfehlung, KI-Einkauf.
import { CONFIG, ARENA } from '../data/config.js';
import { ITEMS, SLOTS, SELL_BACK, BUILDS, GOLD } from '../data/items.js';
import { emit, recalcStats } from './state.js';

export const hasEconomy = (state) => !!state.lane;

// Gold geben (mit Anzeige)
export function giveGold(state, e, amount, quiet = false) {
  if (!e || e.kind !== 'creature' || amount <= 0) return;
  amount *= e.bonusMul || 1; // Rangliste: Gegner-KI ab Platin mit etwas mehr Gold
  e.gold = (e.gold || 0) + amount;
  e.goldTotal = (e.goldTotal || 0) + amount;
  if (!quiet) emit(state, 'gold', { id: e.id, amount: Math.round(amount) });
}
const teamOf = (state, team) => state.entities.filter((o) => o.kind === 'creature' && o.team === team);

// Grundeinkommen (aus sim.js, jeden Takt)
export function goldTick(state, dt) {
  if (!hasEconomy(state) || state.time < 60) return;
  for (const e of state.entities) if (e.kind === 'creature') { const g = (GOLD.perSec + (e.stats?.fx?.gold || 0)) * dt; e.gold = (e.gold || 0) + g; e.goldTotal = (e.goldTotal || 0) + g; } // Goldfeder: mehr Gold
}

// Wer bekommt Gold, wenn etwas besiegt wird? (aus combat.js → kill)
export function goldOnKill(state, target, attacker) {
  if (!hasEconomy(state)) return;
  const k = target.kind;
  if (k === 'creature') {
    if (attacker && attacker.kind === 'creature' && attacker.team !== target.team) giveGold(state, attacker, GOLD.kill);
    // Mithilfe: wer in den letzten 10 s Schaden gemacht hat und in der Nähe ist
    for (const o of teamOf(state, target.team === 'blue' ? 'red' : 'blue')) {
      if (o === attacker || o.dead) continue;
      const t = target.dmgBy?.[o.id];
      if (t !== undefined && state.time - t < 10 && Math.hypot(o.x - target.x, o.z - target.z) < 16) { giveGold(state, o, GOLD.assist); o.assists = (o.assists || 0) + 1; }
    }
    return;
  }
  if (k === 'melee' || k === 'ranged') {
    if (attacker && attacker.kind === 'creature') giveGold(state, attacker, GOLD.minion[k]);
    return;
  }
  if (k === 'tower') {
    const team = target.team === 'blue' ? 'red' : 'blue';
    for (const o of teamOf(state, team)) giveGold(state, o, GOLD.tower, o !== attacker);
    if (attacker && attacker.kind === 'creature') giveGold(state, attacker, GOLD.towerLast);
    return;
  }
  if (k === 'monster' && attacker && attacker.kind === 'creature') { giveGold(state, attacker, GOLD.monster[target.type] || 50); return; }
  if ((k === 'bossA' || k === 'bossB') && attacker && attacker.team !== 'neutral') {
    for (const o of teamOf(state, attacker.team)) giveGold(state, o, GOLD[k], o !== attacker);
  }
}

// ---------- Kaufen ----------
export function canShop(state, e) {
  if (!hasEconomy(state) || e.kind !== 'creature') return false;
  if (e.dead) return true;
  const sp = ARENA.spawns[e.team];
  return Math.hypot(e.x - sp.x, e.z - sp.z) < CONFIG.fountainRadius + 1.5;
}

// Welche eigenen Teile würden beim Aufwerten verbraucht? → Liste der Platz-Nummern
function usedSlots(e, id) {
  const it = ITEMS[id];
  const items = e.items || [];
  const taken = new Set();
  for (const c of it.from || []) {
    const i = items.findIndex((x, k) => x === c && !taken.has(k));
    if (i >= 0) taken.add(i);
  }
  return [...taken];
}

// Preis unter Berücksichtigung der Teile, die man schon hat; ok = kann man es jetzt kaufen?
export function quote(state, e, id) {
  const it = ITEMS[id];
  const used = usedSlots(e, id);
  const price = it.cost - used.reduce((s, i) => s + ITEMS[e.items[i]].cost, 0);
  const items = e.items || [];
  const slotsAfter = items.length - used.length + 1;
  let reason = null;
  if (it.boots && items.some((x, i) => ITEMS[x].boots && !used.includes(i))) reason = 'Nur ein Paar Stiefel';
  else if (slotsAfter > SLOTS) reason = `Alle ${SLOTS} Plätze belegt`;
  else if (it.minLevel && e.level < it.minLevel) reason = `Erst ab Level ${it.minLevel}`;
  else if (it.from?.length === 1 && !used.length) reason = `Erst ${ITEMS[it.from[0]].name} kaufen`; // Meister-Teil nur aus dem großen Teil
  else if ((e.gold || 0) < price) reason = 'Zu wenig Gold';
  else if (!canShop(state, e)) reason = 'Nur in der Basis';
  return { price, used, ok: !reason, reason };
}

export function buy(state, e, id) {
  if (!ITEMS[id]) return false;
  const q = quote(state, e, id);
  if (!q.ok) return false;
  e.gold -= q.price;
  e.items = (e.items || []).filter((_, i) => !q.used.includes(i));
  e.items.push(id);
  recalcStats(e);
  emit(state, 'buy', { id: e.id, item: id });
  return true;
}

export function sell(state, e, slot) {
  if (!canShop(state, e) || !e.items?.[slot]) return false;
  const id = e.items[slot];
  e.items.splice(slot, 1);
  e.gold = (e.gold || 0) + Math.floor(ITEMS[id].cost * SELL_BACK);
  recalcStats(e);
  emit(state, 'sell', { id: e.id, item: id });
  return true;
}

// Nächster sinnvoller Kauf nach der Empfehlung für die Rolle.
// Gibt { id, price, ok } zurück – ok = jetzt bezahlbar und erlaubt.
export function recommend(state, e) {
  const build = BUILDS[e.def.role] || BUILDS.S;
  const items = e.items || [];
  // erst die Teile der Empfehlung, danach (ab Level 9) ihre Meister-Aufwertungen
  for (const big of [...build, ...build.filter((id) => ITEMS[id + 'M']).map((id) => id + 'M')]) {
    if (items.includes(big) || items.includes(big + 'M')) continue;
    if (ITEMS[big].master && !items.includes(ITEMS[big].from[0])) continue;
    const q = quote(state, e, big);
    if (q.ok) return { id: big, ...q };
    if (ITEMS[big].master) return { id: big, ...q }; // Meister: als Ziel zeigen
    // sonst: ein fehlendes kleines Teil dafür
    const owned = items.slice();
    for (const c of ITEMS[big].from) {
      const i = owned.indexOf(c);
      if (i >= 0) { owned.splice(i, 1); continue; }
      const qc = quote(state, e, c);
      if (qc.ok) return { id: c, ...qc, toward: big };
      return { id: c, ...qc, toward: big }; // noch nicht bezahlbar → trotzdem als Ziel zeigen
    }
    return { id: big, ...q };
  }
  return null; // alles gekauft
}

// KI kauft alles, was die Empfehlung hergibt
export function autoBuy(state, e) {
  for (let n = 0; n < 6; n++) {
    const r = recommend(state, e);
    if (!r || !r.ok || !buy(state, e, r.id)) return;
  }
}

// Werte aller Teile zusammenzählen (für recalcStats)
export function itemTotals(e) {
  const t = { pow: 0, hp: 0, arm: 0, cdr: 0, as: 0, spd: 0, heal: 0, fx: {} };
  for (const id of e.items || []) {
    const it = ITEMS[id];
    for (const [k, v] of Object.entries(it.stats)) t[k] += v;
    if (it.fx) Object.assign(t.fx, it.fx);
  }
  t.cdr = Math.min(0.4, t.cdr);
  return t;
}
