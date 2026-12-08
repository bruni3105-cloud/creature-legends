// Shop-Fenster: 6 Plätze (+ Meister-Teile ab Level 9), Empfehlung, alle Teile, Kaufen/Verkaufen. Schnellkauf-Knopf neben dem Rückruf.
import { ITEMS, BUILDS, SLOTS, SELL_BACK } from '../data/items.js';
import { quote, recommend, canShop } from '../game/shop.js';

const $ = (sel, root) => root.querySelector(sel);
const fmt = (n) => Math.floor(n).toLocaleString('de-DE');

export function createShopUi(root, { onBuy, onSell, onOpen, onClose }) {
  const el = document.createElement('div');
  el.id = 'shop';
  el.className = 'panel';
  el.hidden = true;
  root.appendChild(el);

  // Gold-Anzeige + Schnellkauf (immer sichtbar im 3v3)
  const bar = document.createElement('div');
  bar.id = 'gold-bar';
  bar.hidden = true;
  bar.innerHTML = `<button id="quick-buy" hidden></button><button id="btn-gold">💰 <b>0</b></button>`;
  root.appendChild(bar);

  let me = null, state = null, sel = null, key = '';

  const big = Object.keys(ITEMS).filter((k) => ITEMS[k].tier === 2 && !ITEMS[k].boots);
  const boots = Object.keys(ITEMS).filter((k) => ITEMS[k].boots);
  const small = Object.keys(ITEMS).filter((k) => ITEMS[k].tier === 1 && !ITEMS[k].boots);
  const master = Object.keys(ITEMS).filter((k) => ITEMS[k].master);

  function card(id) {
    const it = ITEMS[id];
    const star = it.master ? '<i class="star">★</i>' : (BUILDS[me.def.role] || []).includes(id) ? '<i class="star">★</i>' : '';
    return `<button class="it ${sel === id ? 'on' : ''}" data-id="${id}"><span class="ic">${it.icon}</span>${star}<b>${it.name}</b><small data-price="${id}"></small></button>`;
  }

  function render() {
    if (!me) return;
    const items = me.items || [];
    if (!sel) sel = recommend(state, me)?.id || big[0];
    const it = ITEMS[sel];
    const from = it.from ? it.from.map((c) => `<span class="comp ${items.includes(c) ? 'have' : ''}">${ITEMS[c].icon} ${ITEMS[c].name}</span>`).join('<span class="plus">+</span>') : '';
    const ownedIdx = items.indexOf(sel);
    const mine = master.filter((k) => items.includes(ITEMS[k].from[0]) || items.includes(k)); // Meister-Teile zu deinen großen Teilen
    el.innerHTML = `
      <div class="sh-head"><b>Shop</b><span class="sh-gold">💰 <b data-gold></b></span><span class="sh-where" data-where></span><button class="sh-x" aria-label="Schließen">✕</button></div>
      <div class="sh-body">
        <div class="sh-left">
          <div class="sh-slots">${Array.from({ length: SLOTS }, (_, i) => items[i]
            ? `<button class="slot ${ownedIdx === i ? 'on' : ''}" data-slot="${i}" data-id="${items[i]}">${ITEMS[items[i]].icon}</button>`
            : '<span class="slot empty"></span>').join('')}</div>
          <div class="sh-rec" data-rec></div>
          ${mine.length ? `<h4>Meister-Teile ★ <small>ab Level 9 · dein großes Teil + 💰 1.100</small></h4><div class="sh-grid">${mine.map(card).join('')}</div>` : ''}
          <h4>Große Teile <small>★ = empfohlen für ${roleName(me)}</small></h4>
          <div class="sh-grid">${big.map(card).join('')}</div>
          <h4>Stiefel</h4>
          <div class="sh-grid">${boots.map(card).join('')}</div>
          <h4>Kleine Teile</h4>
          <div class="sh-grid">${small.map(card).join('')}</div>
        </div>
        <div class="sh-info">
          <div class="sh-title"><span class="ic">${it.icon}</span><div><b>${it.name}</b><small>${it.master ? 'Meister-Teil (ab Level 9)' : it.tier === 2 ? (it.boots ? 'Stiefel' : 'Großes Teil') : 'Kleines Teil'}</small></div></div>
          <p class="stats">${it.desc}</p>
          ${it.fxDesc ? `<p class="fx">✦ ${it.fxDesc}</p>` : ''}
          ${from ? `<p class="from">Aufwerten aus:<br>${from} <span class="plus">+</span> <span class="comp">💰 ${it.cost - it.from.reduce((s, c) => s + ITEMS[c].cost, 0)}</span></p>` : ''}
          ${it.tier === 2 && ITEMS[sel + 'M'] ? `<p class="from">Ab Level 9 aufwertbar zu: ${ITEMS[sel + 'M'].icon} ${ITEMS[sel + 'M'].name}</p>` : ''}
          ${!it.from ? `<p class="from">Wird aufgewertet zu: ${Object.keys(ITEMS).filter((k) => ITEMS[k].from?.includes(sel)).map((k) => ITEMS[k].icon + ' ' + ITEMS[k].name).join(', ')}</p>` : ''}
          <div class="sh-buy">${ownedIdx >= 0 ? '<p class="owned">✓ Schon in deinen Plätzen</p>' : `<button class="wide primary" data-buy="${sel}"></button>`}
          ${ownedIdx >= 0 ? `<button class="wide" data-sell="${ownedIdx}">Verkaufen (+${Math.floor(it.cost * SELL_BACK)})</button>` : ''}</div>
          <p class="note" data-reason></p>
        </div>
      </div>`;
    $('.sh-x', el).addEventListener('click', () => api.close());
    el.querySelectorAll('.it, .slot[data-id]').forEach((b) => b.addEventListener('click', () => { sel = b.dataset.id; render(); }));
    $('[data-buy]', el)?.addEventListener('click', (ev) => { if (!ev.currentTarget.disabled) onBuy(sel); });
    $('[data-sell]', el)?.addEventListener('click', (ev) => { if (!ev.currentTarget.disabled) { onSell(+ev.currentTarget.dataset.sell); } });
    key = '';
    refresh();
  }

  // Nur Zahlen und Knöpfe auffrischen (ohne alles neu zu bauen – sonst gehen Fingertipps verloren)
  function refresh() {
    if (!me || el.hidden) return;
    const shop = canShop(state, me);
    const k = (me.items || []).join() + '|' + shop + '|' + (me.level >= 9) + '|' + Object.keys(ITEMS).map((id) => quote(state, me, id).ok ? 1 : 0).join('');
    $('[data-gold]', el).textContent = fmt(me.gold || 0);
    if (k === key) return;
    if (key && key.split('|')[0] !== k.split('|')[0]) { key = ''; render(); return; } // Teile haben sich geändert
    key = k;
    $('[data-where]', el).textContent = shop ? '' : 'Kaufen nur in der Basis oder wenn du besiegt bist';
    el.querySelectorAll('[data-price]').forEach((s) => {
      const q = quote(state, me, s.dataset.price);
      s.textContent = (me.items || []).includes(s.dataset.price) ? '✓' : fmt(q.price);
      s.parentElement.classList.toggle('cant', !q.ok);
    });
    const q = quote(state, me, sel);
    const b = $('[data-buy]', el);
    if (b) { b.textContent = `Kaufen · 💰 ${fmt(q.price)}`; b.disabled = !q.ok; }
    const sb = $('[data-sell]', el);
    if (sb) sb.disabled = !shop;
    $('[data-reason]', el).textContent = !b ? '' : q.ok ? (ITEMS[sel].master ? `Dein ${ITEMS[ITEMS[sel].from[0]].name} wird verstärkt.` : q.used.length ? 'Deine passenden kleinen Teile werden eingebaut.' : '') : q.reason;
    const r = recommend(state, me);
    const rec = $('[data-rec]', el);
    rec.innerHTML = r ? `<span>Empfohlen</span><button class="rec ${r.ok ? '' : 'cant'}" data-id="${r.id}">${ITEMS[r.id].icon} ${ITEMS[r.id].name} · 💰 ${fmt(r.price)}</button>${r.toward ? `<small>für ${ITEMS[r.toward].icon} ${ITEMS[r.toward].name}</small>` : ''}`
      : '<span>Alles empfohlene gekauft ✓</span>';
    $('.rec', rec)?.addEventListener('click', () => { if (r.ok) onBuy(r.id); else { sel = r.id; render(); } });
  }

  function roleName(e) { return { T: 'Tanks', S: 'Schützen', A: 'Assassinen', K: 'Kontrolle', U: 'Unterstützer' }[e.def.role] || 'dich'; }

  // Schnellkauf + Goldanzeige
  const qb = $('#quick-buy', bar);
  let qbId = null;
  qb.addEventListener('click', () => { if (qbId) onBuy(qbId); });
  $('#btn-gold', bar).addEventListener('click', () => api.open());

  const api = {
    get isOpen() { return !el.hidden; },
    open() { if (!me) return; sel = null; el.hidden = false; render(); onOpen?.(); },
    close() { el.hidden = true; onClose?.(); },
    update(st, e) {
      state = st;
      if (me !== e) { me = e; sel = null; if (!el.hidden) render(); }
      const on = !!st.lane;
      bar.hidden = !on;
      if (!on) { if (!el.hidden) api.close(); return; }
      $('#btn-gold b', bar).textContent = fmt(e.gold || 0);
      // Schnellkauf nur in der Basis / wenn besiegt und bezahlbar
      const r = canShop(st, e) ? recommend(st, e) : null;
      const show = r && r.ok;
      qb.hidden = !show;
      if (show && qbId !== r.id) { qbId = r.id; qb.innerHTML = `<span>${ITEMS[r.id].icon}</span><small>${ITEMS[r.id].name}<br>💰 ${fmt(r.price)}</small>`; }
      if (!show) qbId = null;
      refresh();
    },
  };
  return api;
}
