// Kreaturen-Buch: alle 120 Kreaturen mit ihren Entwicklungsketten (Bilder aus deinem Paket).
import { ROSTER } from '../data/roster.js';
import { formsOf } from '../data/evolutions.js';
import { ELEMENTS } from '../data/elements.js';
import { ROLES, KADER_IDS } from '../data/creatures.js';
import { CONFIG } from '../data/config.js';

// Grundformen aller 120 Kreaturen liegen in einem Sammelbild (12 × 10 Felder)
const atlas = (id, cls = '') => {
  const k = id - 1, c = k % 12, r = Math.floor(k / 12);
  return `<i class="atl ${cls}" style="background-position:${(c / 11) * 100}% ${(r / 9) * 100}%"></i>`;
};

const MOVE = { walk: 'läuft', fly: 'fliegt', hover: 'schwebt', slither: 'gleitet' };

export function createBook(root, { onClose }) {
  const el = document.createElement('div');
  el.id = 'book';
  el.className = 'panel';
  el.hidden = true;
  root.appendChild(el);
  let filter = 'all';
  let sel = 1;

  function render() {
    const list = ROSTER.filter((r) => filter === 'all' || (filter === 'kader' ? KADER_IDS.includes(r.id) : r.element === filter));
    const c = ROSTER.find((r) => r.id === sel);
    const forms = formsOf(sel);
    el.innerHTML = `
      <div class="book-left">
        <div class="book-head"><b>📖 Kreaturen-Buch</b><small>${ROSTER.length} Kreaturen · ${ROSTER.length * 3} Entwicklungen</small><button id="book-close" class="round" aria-label="Schließen">✕</button></div>
        <div class="chips">
          <button data-f="all" class="${filter === 'all' ? 'on' : ''}">Alle</button>
          <button data-f="kader" class="${filter === 'kader' ? 'on' : ''}">Kader</button>
          ${Object.entries(ELEMENTS).map(([k, e]) => `<button data-f="${k}" class="${filter === k ? 'on' : ''}" style="--el:${e.color}">${e.name}</button>`).join('')}
        </div>
        <div class="book-grid">
          ${list.map((r) => `<button class="bk ${r.id === sel ? 'on' : ''}" data-id="${r.id}" style="--el:${ELEMENTS[r.element].color}">
            ${atlas(r.id)}<span>${r.name}</span></button>`).join('')}
        </div>
      </div>
      <div class="book-info">
        <h3>#${String(c.id).padStart(3, '0')} ${c.name} ${KADER_IDS.includes(c.id) ? '<span class="badge">spielbar</span>' : ''}</h3>
        <p class="tags"><span style="--el:${ELEMENTS[c.element].color}">${ELEMENTS[c.element].name}</span><span>${ROLES[c.role]?.name || c.role}</span><span>${c.rarity}</span><span>${MOVE[c.movement]}</span></p>
        <div class="chain big">${forms.map((f, i) => `${i ? '<span class="arr">›</span>' : ''}<figure>${i ? `<img src="${f.img}" alt="${f.name}">` : atlas(c.id, 'big')}<figcaption>${f.name}<small>${i ? 'Stufe ' + i + ' · Lv ' + CONFIG.futureEvolveLevels[i - 1] : 'Grundform'}</small></figcaption></figure>`).join('')}</div>
        <ul>
          <li><b>Talent – ${c.talent}:</b> ${c.talentText}</li>
          <li><b>Spezial – ${c.special}:</b> ${c.specialText}</li>
        </ul>
        <p class="hint">Die Bilder sind Konzeptbilder – Vorlage für die späteren 3D-Modelle.</p>
      </div>`;
    el.querySelector('#book-close').addEventListener('click', () => { el.hidden = true; onClose?.(); });
    el.querySelectorAll('.chips button').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; render(); }));
    el.querySelectorAll('.bk').forEach((b) => b.addEventListener('click', () => {
      const scroll = el.querySelector('.book-grid').scrollTop;
      sel = +b.dataset.id; render();
      el.querySelector('.book-grid').scrollTop = scroll;
    }));
  }

  return { open(id) { if (id) sel = id; render(); el.hidden = false; } };
}
