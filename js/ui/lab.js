// Balance-Labor (Test-Werkzeug): startet automatische KI-gegen-KI-Duelle und zeigt die Siegquoten.
import { createLab, summarize, LAB_LEVELS } from '../game/balance-lab.js';
import { CREATURES, ROLES } from '../data/creatures.js';
import { ELEMENTS, ELEMENT_TUNING } from '../data/elements.js';

const SCALES = [
  { v: 1, label: '100 %', text: '×2 / ×0,5 (früher)' },
  { v: 0.5, label: '50 %', text: '×1,5 / ×0,75 (wie jetzt)' },
  { v: 0, label: 'Aus', text: 'kein Elementvorteil' },
];
const SIZES = [
  { v: 20, label: 'Schnell', text: '900 Duelle' },
  { v: 60, label: 'Genau', text: '2.700 Duelle' },
];
const pct = (r) => `${Math.round(r * 100)} %`;
const img = (id, cls = '') => `<img class="${cls}" src="${CREATURES[id].portrait}" alt="">`;

export function createLabScreen(root, { onClose }) {
  const el = document.createElement('div');
  el.id = 'lab';
  el.className = 'panel';
  el.hidden = true;
  root.appendChild(el);

  const opt = { level: 1, scale: ELEMENT_TUNING.game, games: 20 };
  let lab = null, summary = null, view = 'list', timer = 0;

  const chips = (name, list, cur) => list.map((o) => `<button data-${name}="${o.v ?? o.level}" class="${(o.v ?? o.level) === cur ? 'on' : ''}"><b>${o.label}</b><small>${o.text}</small></button>`).join('');

  function render() {
    const running = lab && !lab.finished;
    el.innerHTML = `
      <div class="lab-left">
        <div class="book-head"><b>🧪 Balance-Labor</b><small>KI gegen KI, ohne Grafik</small><button id="lab-close" class="round" aria-label="Schließen">✕</button></div>
        <div class="lab-opt"><span>Stufe</span><div class="lab-chips">${chips('level', LAB_LEVELS, opt.level)}</div></div>
        <div class="lab-opt"><span>Elementvorteil</span><div class="lab-chips">${chips('scale', SCALES, opt.scale)}</div></div>
        <div class="lab-opt"><span>Umfang</span><div class="lab-chips">${chips('games', SIZES, opt.games)}</div></div>
        <button id="lab-run" class="lab-go" ${running ? 'disabled' : ''}>${running ? 'Läuft …' : '▶ Test starten'}</button>
        <div class="lab-prog"><i style="width:${lab ? (lab.done / lab.total) * 100 : 0}%"></i></div>
        <p class="lab-note">${noteText()}</p>
      </div>
      <div class="lab-right">${summary ? resultsHtml() : `<p class="lab-empty">Jede Kreatur kämpft gegen jede andere, abwechselnd von beiden Startseiten.<br>Ziel: Jede Kreatur gewinnt <b>45–55 %</b> ihrer Duelle.<br><br>Der Test ändert nichts am Spiel – er misst nur.</p>`}</div>`;
    el.querySelector('#lab-close').addEventListener('click', close);
    el.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { opt.level = +b.dataset.level; render(); }));
    el.querySelectorAll('[data-scale]').forEach((b) => b.addEventListener('click', () => { opt.scale = +b.dataset.scale; render(); }));
    el.querySelectorAll('[data-games]').forEach((b) => b.addEventListener('click', () => { opt.games = +b.dataset.games; render(); }));
    el.querySelector('#lab-run').addEventListener('click', start);
    el.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
  }

  function noteText() {
    if (lab && !lab.finished) return `${lab.done} von ${lab.total} Duellen …`;
    if (!summary) return 'Tipp: „Schnell“ für einen Überblick (Werte schwanken um etwa ±5 %), „Genau“ für verlässliche Zahlen.';
    const s = summary;
    return `${s.rows.length} Kreaturen · ⌀ ${s.avgTime.toFixed(0)} s pro Duell · ${pct(s.timeoutShare)} durch Zeitablauf entschieden`;
  }

  function resultsHtml() {
    const s = summary, r = lab.results;
    const tabs = `<div class="lab-tabs"><button data-view="list" class="${view === 'list' ? 'on' : ''}">Siegquoten</button><button data-view="grid" class="${view === 'grid' ? 'on' : ''}">Wer gegen wen</button></div>`;
    const head = `<div class="lab-sum">
      <span class="${s.rows.every((x) => x.light === 'ok') ? 'ok' : 'warn'}">${s.rows.filter((x) => x.light === 'ok').length}/${s.rows.length} im Zielbereich</span>
      <span class="${s.lopsided > s.pairs * 0.25 ? 'warn' : 'ok'}">${s.lopsided} von ${s.pairs} Duellen sehr einseitig</span>
    </div>`;
    if (view === 'grid') {
      const ids = s.rows.map((x) => x.id);
      return `${tabs}${head}<div class="lab-grid" style="--n:${ids.length}">
        <i></i>${ids.map((id) => img(id, 'g-h')).join('')}
        ${ids.map((a) => `${img(a, 'g-h')}${ids.map((b) => {
          if (a === b) return '<i class="g-x"></i>';
          const p = r.pair[a][b], v = p.n ? p.w / p.n : 0.5;
          return `<i class="g-c" style="--v:${v}">${Math.round(v * 100)}</i>`;
        }).join('')}`).join('')}
      </div><p class="lab-note">Zeile gegen Spalte: Siegquote in Prozent. Grün = Zeile gewinnt meist, Rot = Zeile verliert meist.</p>`;
    }
    return `${tabs}${head}<div class="lab-list">${s.rows.map((x) => `
      <div class="lab-row ${x.light}">
        ${img(x.id)}
        <div class="lab-name"><b>${x.name}</b><small style="color:${ELEMENTS[x.element].color}">${ELEMENTS[x.element].name}</small><small>${ROLES[x.role].name}</small></div>
        <div class="lab-bar"><i style="width:${x.rate * 100}%"></i><em></em><span>${pct(x.rate)}</span></div>
        <div class="lab-vs"><small>schwer gegen</small>${img(x.worst.id)}<small>${pct(x.worst.rate)}</small></div>
      </div>`).join('')}</div>
      <p class="lab-note">Grün = 45–55 % · Orange = zu stark · Blau = zu schwach · Strich = 50 %. Bei „Schnell“ schwanken die Werte um etwa ±5 %.</p>`;
  }

  function start() {
    lab = createLab({ games: opt.games, level: opt.level, elementScale: opt.scale });
    summary = null;
    render();
    const tick = () => {
      const done = lab.run(25);
      const bar = el.querySelector('.lab-prog i');
      if (bar) bar.style.width = `${(lab.done / lab.total) * 100}%`;
      const note = el.querySelector('.lab-note');
      if (note && !done) note.textContent = noteText();
      if (done) { summary = summarize(lab.results); render(); timer = 0; return; }
      timer = setTimeout(tick, 0);
    };
    timer = setTimeout(tick, 30);
  }

  function close() {
    if (timer) { clearTimeout(timer); timer = 0; if (lab && !lab.finished) lab = null; }
    el.hidden = true;
    onClose?.();
  }

  return { open() { render(); el.hidden = false; } };
}
