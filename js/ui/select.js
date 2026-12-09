// Auswahlbildschirm: eigene Kreatur und Gegner aus dem Kader wählen.
import { CREATURES, KADER_IDS, ROLES } from '../data/creatures.js';
import { ELEMENTS } from '../data/elements.js';
import { CONFIG } from '../data/config.js';
import { CLASSIC_MAPS } from '../data/maps.js';
import { save, isUnlocked as isUnlockedReal, priceOf, unlock } from '../data/progress.js';
import { rankLabel, masteryProgress, rankedAI } from '../data/meta.js';

// Im Training ist jede Kreatur spielbar (zum Ausprobieren vor dem Freischalten)
let trainingMode = false;

// 09.12. (Wunsch des Nutzers): Auswahl nach Typ (Element) geordnet, darin nach Seltenheit; oben Filter für beides
const EL_ORDER = ['F', 'W', 'P', 'L', 'G', 'S', 'E', 'D', 'I', 'K'];
const EL_ICON = { F: '🔥', W: '💧', P: '🌿', L: '🌪️', G: '🪨', S: '👻', E: '⚡', D: '🐉', I: '❄️', K: '🥊' };
const RAR_ORDER = ['Häufig', 'Selten', 'Episch', 'Legendär', 'Mythisch'];
const RAR_LABEL = { Häufig: 'Häufig', Selten: '★ Selten', Episch: '★★ Episch', Legendär: '★★★ Legendär', Mythisch: '✦ Mythisch' };
const rarCls = (r) => (r === 'Häufig' ? 'h' : r === 'Selten' ? 's' : r === 'Episch' ? 'e' : 'l');
let fEl = 'all', fRar = 'all'; // gewählte Filter (bleiben, solange die App offen ist)
const isUnlocked = (id) => trainingMode || isUnlockedReal(id);

export function createSelect(root, { onStart, onBook, onBack }) {
  const el = document.createElement('div');
  el.id = 'select';
  el.className = 'panel';
  root.appendChild(el);
  let mode = 'me';
  let modeName = '';
  const pick = { me: 1, foe: 94, lane: 'mid', size: 3, map: 'rift', brMap: (() => { try { return localStorage.getItem('cl-brmap') || 'island'; } catch (e) { return 'island'; } })() };
  let lanes = false, ranked = false;
  // Brücken-Arena: zufällige Kreatur (auch noch gesperrte), einmal neu würfeln erlaubt
  let random = false, royale = false;
  const rand = { me: null, rolled: false, anim: false };
  const roll = (not) => { const pool = KADER_IDS.filter((id) => id !== not); return pool[Math.floor(Math.random() * pool.length)]; };
  try { const s = JSON.parse(localStorage.getItem('cl-pick') || 'null'); if (s && CREATURES[s.me] && CREATURES[s.foe]) Object.assign(pick, s);
    if (!['top', 'mid', 'bot'].includes(pick.lane)) pick.lane = 'mid';
    if (pick.size !== 5) pick.size = 3;
    if (![1, 2, 3].includes(pick.brSize)) pick.brSize = 1;
    if (!['island', 'island_big'].includes(pick.brMap)) pick.brMap = 'island';
    if (pick.map !== 'random' && !CLASSIC_MAPS.some((m) => m.id === pick.map)) pick.map = 'rift'; } catch (e) { /* egal */ }

  function render() {
    if (random) return renderRandom();
    if (!isUnlocked(pick.me) && mode !== 'me') pick.me = save.unlocked[0];
    const cur = CREATURES[pick[mode]];
    const meLocked = !isUnlocked(pick.me);
    const k = cur.kit;
    const keepScroll = el.querySelector('.sel-left')?.scrollTop || 0; // beim Antippen einer Kreatur nicht nach oben springen
    const keepGrid = el.querySelector('.sel-grid')?.scrollTop || 0, keepFilter = el.querySelector('.sel-filter')?.scrollLeft || 0;
    el.innerHTML = `
      <div class="sel-left">
        <div class="sel-mode"><button id="sel-back">‹ Menü</button><span>${modeName}</span>${ranked ? `<span class="sel-rank">${rankLabel()} · KI ${Math.round(rankedAI().difficulty * 100)} %</span>` : ''}<span class="sel-cry">💎 ${save.crystals}</span></div>
        <div class="sel-tabs">
          <button data-m="me" class="${mode === 'me' ? 'on' : ''}"><img src="${CREATURES[pick.me].portrait}" alt=""><span><small>Du spielst</small>${CREATURES[pick.me].name}</span></button>
          <b>vs</b>
          <button data-m="foe" class="${mode === 'foe' ? 'on foe' : 'foe'}"><img src="${CREATURES[pick.foe].portrait}" alt=""><span><small>${lanes ? 'Gegner auf deiner Lane' : 'Gegner (KI)'}</small>${CREATURES[pick.foe].name}</span></button>
        </div>
        ${lanes ? `<div class="sel-lanes sel-maps"><small>Karte</small>${[...CLASSIC_MAPS, { id: 'random', icon: '🎲', name: 'Zufall' }].map((m) => `<button data-map="${m.id}" class="${pick.map === m.id ? 'on' : ''}" title="${m.name}${m.text ? ' – ' + m.text : ''}" aria-label="${m.name}">${pick.map === m.id ? `${m.icon} ${m.name}` : m.icon}</button>`).join('')}${(() => { const sm = CLASSIC_MAPS.find((m) => m.id === pick.map); return sm?.img ? `<button class="sel-mapimg" data-zoom="${sm.img}"><img src="${sm.img}" alt="${sm.name}"><small>${sm.text}</small></button>` : ''; })()}</div>` : ''}
        ${lanes ? `<div class="sel-lanes"><small>Teams</small>${[[3, '3 gegen 3'], [5, '5 gegen 5']].map(([n, t]) => `<button data-size="${n}" class="${pick.size === n ? 'on' : ''}">${t}</button>`).join('')}<i class="br"></i>
          <small>Deine Lane</small>${[['top', 'Top ⬆'], ['mid', 'Mid ⬈'], ['bot', 'Bot ➡']].map(([l, n]) => `<button data-lane="${l}" class="${pick.lane === l ? 'on' : ''}">${n}</button>`).join('')}
          <small class="mut">${pick.size === 5 ? 'Alle 10 Kreaturen spielen mit: Top, Mid, 2 auf Bot und 1 im Dschungel. Die übrigen 8 verteilt die KI.' : 'Die anderen 4 Kreaturen wählt die KI zufällig.'}</small></div>` : ''}
        <div class="sel-filter">
          <button data-fel="all" class="${fEl === 'all' ? 'on' : ''}">Alle</button>${EL_ORDER.filter((e) => KADER_IDS.some((id) => CREATURES[id].element === e)).map((e) => `<button data-fel="${e}" class="el ${fEl === e ? 'on' : ''}" style="--el:${ELEMENTS[e].color}" title="${ELEMENTS[e].name}" aria-label="${ELEMENTS[e].name}">${EL_ICON[e]}${fEl === e ? ` ${ELEMENTS[e].name}` : ''}</button>`).join('')}
          <i class="sep"></i>${['all', ...RAR_ORDER.filter((r) => KADER_IDS.some((id) => CREATURES[id].rarity === r))].map((r) => `<button data-frar="${r}" class="rar rar-${r === 'all' ? 'all' : rarCls(r)} ${fRar === r ? 'on' : ''}">${r === 'all' ? 'Jede Seltenheit' : RAR_LABEL[r]}</button>`).join('')}
        </div>
        <div class="sel-grid">
          ${EL_ORDER.filter((e) => fEl === 'all' || fEl === e).map((e) => {
            const ids = KADER_IDS.filter((id) => CREATURES[id].element === e && (fRar === 'all' || CREATURES[id].rarity === fRar))
              .sort((x, y) => RAR_ORDER.indexOf(CREATURES[x].rarity) - RAR_ORDER.indexOf(CREATURES[y].rarity) || CREATURES[x].name.localeCompare(CREATURES[y].name, 'de'));
            if (!ids.length) return '';
            const groups = RAR_ORDER.map((r) => ids.filter((id) => CREATURES[id].rarity === r)).filter((g) => g.length);
            return `<div class="sel-sec" style="--el:${ELEMENTS[e].color}">${EL_ICON[e]} ${ELEMENTS[e].name}<small>${groups.map((g) => `${g.length} ${RAR_LABEL[CREATURES[g[0]].rarity]}`).join(' · ')}</small></div>` + groups.map((g) => g.map((id, gi) => {
              const c = CREATURES[id];
              const lock = mode === 'me' && !isUnlocked(id);
              return `<button class="sel-card rar-${rarCls(c.rarity)} ${gi === 0 ? 'newrow' : ''} ${pick[mode] === id ? 'on' : ''} ${lanes && pick[mode === 'me' ? 'foe' : 'me'] === id ? 'taken' : ''} ${lock ? 'locked' : ''}" data-id="${id}" style="--el:${ELEMENTS[c.element].color}">
              <img src="${c.portrait}" alt="${c.name}"><b>${c.name}</b><small>${lock ? `🔒 ${priceOf(id)} 💎` : ROLES[c.role].name}</small>${mode === 'me' && !lock ? `<i class="mbadge m${masteryProgress(id).level}">M${masteryProgress(id).level}</i>` : ''}</button>`;
            }).join('')).join('');
          }).join('') || '<p class="sel-empty">Keine Kreatur passt zu diesem Filter.</p>'}
        </div>
      </div>
      <div class="sel-info">
        <h3>${cur.name}</h3>
        <p class="tags"><span style="--el:${ELEMENTS[cur.element].color}">${ELEMENTS[cur.element].name}</span><span>${ROLES[cur.role].name}</span><span class="rar-tag rar-${cur.rarity === 'Häufig' ? 'h' : cur.rarity === 'Selten' ? 's' : cur.rarity === 'Episch' ? 'e' : 'l'}">${cur.rarity === 'Häufig' ? '' : cur.rarity === 'Selten' ? '★ ' : '★★ '}${cur.rarity}</span></p>
        <div class="chain">${cur.forms.map((f, i) => `
          ${i ? '<span class="arr">›</span>' : ''}<figure><img src="${f.img}" alt="${f.name}"><figcaption>${f.name}<small>${lvl(i)}</small></figcaption></figure>`).join('')}
        </div>
        <p class="role">${ROLES[cur.role].desc}</p>
        ${mode === 'me' && !meLocked ? (() => { const mp = masteryProgress(pick.me); return `<div class="mast"><b>Meisterschaft ${mp.level}</b><div class="qbar"><i style="width:${mp.frac * 100}%"></i><span>${mp.level < 7 ? `noch ${mp.need} Punkte bis Stufe ${mp.level + 1}` : 'Höchste Stufe ✓'}</span></div></div>`; })() : ''}
        <ul>
          ${['A', 'Q', 'W', 'E', 'R'].map((s) => `<li><i>${s}</i><b>${k[s].name}</b> ${k[s].desc || ''}${s === 'R' ? ` <small>(ab Level ${CONFIG.rUnlockLevel})</small>` : ''}${cur.kits ? `<br><small>› ${cur.kits.slice(1).map((kk) => kk[s].name).join(' › ')}</small>` : ''}</li>`).join('')}
          <li><i>✦</i><b>${cur.talent.name}</b> ${cur.talent.desc}</li>
        </ul>
        <p class="hint">Entwicklungen auf Level ${CONFIG.evolveLevels.join(', ')} · R ab Level ${CONFIG.rUnlockLevel} · 3D-Figuren sind Platzhalter</p>
        <div class="row2"><button class="wide" id="sel-book">📖 Kreaturen-Buch</button>${meLocked
          ? `<button class="wide primary" id="sel-unlock" ${save.crystals < priceOf(pick.me) ? 'disabled' : ''}>${save.crystals < priceOf(pick.me) ? `🔒 Noch ${priceOf(pick.me) - save.crystals} 💎 sammeln` : `Freischalten · ${priceOf(pick.me)} 💎`}</button>`
          : `<button class="wide primary" id="sel-start">Los geht's</button>`}</div>
      </div>`;
    el.querySelectorAll('.sel-tabs button').forEach((b) => b.addEventListener('click', () => { if (mode === 'me' && b.dataset.m === 'foe' && meLocked) pick.me = save.unlocked[0]; mode = b.dataset.m; render(); }));
    el.querySelectorAll('.sel-lanes button[data-lane]').forEach((b) => b.addEventListener('click', () => { pick.lane = b.dataset.lane; render(); }));
    el.querySelectorAll('.sel-lanes button[data-size]').forEach((b) => b.addEventListener('click', () => { pick.size = +b.dataset.size; render(); }));
    el.querySelector('.sel-mapimg')?.addEventListener('click', (e) => { // Skizze groß ansehen
      const z = document.createElement('div'); z.className = 'map-zoom'; z.innerHTML = `<img src="${e.currentTarget.dataset.zoom}" alt=""><small>Tippen zum Schließen</small>`;
      z.addEventListener('click', () => z.remove()); document.body.appendChild(z);
    });
    el.querySelectorAll('.sel-maps button[data-map]').forEach((b) => b.addEventListener('click', () => { pick.map = b.dataset.map; render(); }));
    { const sl = el.querySelector('.sel-left'); if (sl) sl.scrollTop = keepScroll; }
    { const g = el.querySelector('.sel-grid'), f = el.querySelector('.sel-filter'); if (g) g.scrollTop = keepGrid; if (f) f.scrollLeft = keepFilter; }
    el.querySelectorAll('.sel-filter button[data-fel]').forEach((b) => b.addEventListener('click', () => { fEl = b.dataset.fel; render(); el.querySelector('.sel-grid').scrollTop = 0; }));
    el.querySelectorAll('.sel-filter button[data-frar]').forEach((b) => b.addEventListener('click', () => { fRar = b.dataset.frar; render(); el.querySelector('.sel-grid').scrollTop = 0; }));
    el.querySelectorAll('.sel-card').forEach((b) => b.addEventListener('click', () => {
      const id = +b.dataset.id;
      const other = mode === 'me' ? 'foe' : 'me';
      if (lanes && pick[other] === id) return; // im 3v3 gibt es jede Kreatur nur einmal
      pick[mode] = id;
      if (mode === 'me' && isUnlocked(id)) mode = 'foe'; // gesperrte Kreatur: erst ansehen/freischalten
      render();
    }));
    el.querySelector('#sel-book').addEventListener('click', () => onBook?.());
    el.querySelector('#sel-back').addEventListener('click', () => { el.hidden = true; root.classList.remove('selecting'); onBack?.(); });
    el.querySelector('#sel-unlock')?.addEventListener('click', () => { if (unlock(pick.me)) { mode = 'me'; render(); el.querySelector('.sel-cry')?.classList.add('pop'); } });
    el.querySelector('#sel-start')?.addEventListener('click', () => {
      if (!isUnlocked(pick.me)) return;
      try { localStorage.setItem('cl-pick', JSON.stringify(pick)); } catch (e) { /* egal */ }
      el.hidden = true;
      root.classList.remove('selecting');
      onStart({ ...pick });
    });
  }

  // Brücken-Arena: Auswahl ist Zufall – du siehst deine Kreatur, kannst einmal neu würfeln und die Teamgröße wählen
  function renderRandom() {
    const cur = CREATURES[rand.me];
    const k = cur.kit;
    const rarCls = (c) => (c.rarity === 'Häufig' ? 'h' : c.rarity === 'Selten' ? 's' : c.rarity === 'Episch' ? 'e' : 'l');
    el.innerHTML = `
      <div class="sel-left">
        <div class="sel-mode"><button id="sel-back">‹ Menü</button><span>${modeName}</span><span class="sel-cry">💎 ${save.crystals}</span></div>
        ${royale ? `<div class="sel-lanes"><small>Insel</small>${[['island', '🏝️ Normal · 170 m'], ['island_big', '🗺️ Groß · 270 m']].map(([id, t]) => `<button data-brmap="${id}" class="${pick.brMap === id ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}
        ${royale ? `<div class="sel-lanes"><small>Spielart</small>${[[1, '👤 Solo · 20 Spieler'], [2, '👥 Duo · 10 Teams'], [3, '👥 Trio · 7 Teams']].map(([n, t]) => `<button data-br="${n}" class="${pick.brSize === n ? 'on' : ''}">${t}</button>`).join('')}</div>`
          : `<div class="sel-lanes"><small>Teams</small>${[[3, '3 gegen 3'], [5, '5 gegen 5']].map(([n, t]) => `<button data-size="${n}" class="${pick.size === n ? 'on' : ''}">${t}</button>`).join('')}</div>`}
        <div class="sel-rand ${rand.anim ? 'roll' : ''}" style="--el:${ELEMENTS[cur.element].color}">
          <img src="${cur.portrait}" alt="${cur.name}">
          <div class="t"><small>Zufällig für dich</small><b>${cur.name}</b><i>${ELEMENTS[cur.element].name} · ${ROLES[cur.role].name}${cur.rarity !== 'Häufig' ? ` · ${cur.rarity === 'Selten' ? '★' : '★★'} ${cur.rarity}` : ''}${!isUnlockedReal(rand.me) ? ' · 🔒 noch nicht freigeschaltet' : ''}</i></div>
          <button id="sel-reroll" ${rand.rolled ? 'disabled' : ''}>🎲 ${rand.rolled ? 'Schon gewürfelt' : 'Neu würfeln (1×)'}</button>
        </div>
        ${royale ? `<p class="sel-note br">🌀 <b>Insel der Legenden</b> ${pick.brMap === 'island_big' ? '<b>groß</b> (270 m, 2,6× so viel Fläche: mehr Truhen, Monster, Mini-Bosse, Brücken und Dörfer · Match ca. 10–14 Min)' : '(170 m · Match ca. 8–10 Min)'} mit 9 Orten – Frostgipfel, Sturmklippen, Kristallwald, Sumpflager, Wüstenruinen, Zentraler Krater, Verlassene Fabrik, Tempelbezirk, Hafenstadt · Flüsse mit Brücken, Höhlen-Tunnel, ⬆ Sprungplattformen · 👑 <b>Mini-Bosse</b> bewachen die gefährlichen Orte · <b>20 Spieler</b> · alle starten auf <b>Level 1</b> · Ausrüstung nur aus 🎁 <b>Truhen</b> · Monster geben Erfahrung · <b>kein Wiederbeleben</b> · der lila <b>Sturm</b> zieht sich zusammen · 1 Minute Schonzeit am Anfang · wer zuletzt steht, gewinnt.</p>` : `<p class="sel-note">🌉 Alle auf einer langen Brücke · Start auf <b>Level 3</b> mit mehr Gold · an der Basis heilt man <b>nicht</b>, nur über 💚 <b>Heilpakete</b> und beim Wiederbeleben · kein Rückruf · ab Minute 7 bröckeln die Türme (Matches ca. 10–18 Min) · alle Kreaturen zufällig.</p>`}
      </div>
      <div class="sel-info">
        <h3>${cur.name}</h3>
        <p class="tags"><span style="--el:${ELEMENTS[cur.element].color}">${ELEMENTS[cur.element].name}</span><span>${ROLES[cur.role].name}</span><span class="rar-tag rar-${rarCls(cur)}">${cur.rarity === 'Häufig' ? '' : cur.rarity === 'Selten' ? '★ ' : '★★ '}${cur.rarity}</span></p>
        <div class="chain">${cur.forms.map((f, i) => `${i ? '<span class="arr">›</span>' : ''}<figure><img src="${f.img}" alt="${f.name}"><figcaption>${f.name}<small>${lvl(i)}</small></figcaption></figure>`).join('')}</div>
        <p class="role">${ROLES[cur.role].desc}</p>
        <ul>
          ${['A', 'Q', 'W', 'E', 'R'].map((s) => `<li><i>${s}</i><b>${k[s].name}</b> ${k[s].desc || ''}${s === 'R' ? ` <small>(ab Level ${CONFIG.rUnlockLevel})</small>` : ''}</li>`).join('')}
          <li><i>✦</i><b>${cur.talent.name}</b> ${cur.talent.desc}</li>
        </ul>
        <div class="row2"><button class="wide" id="sel-book">📖 Kreaturen-Buch</button><button class="wide primary" id="sel-start">Los geht's</button></div>
      </div>`;
    rand.anim = false;
    el.querySelectorAll('.sel-lanes button[data-size]').forEach((b) => b.addEventListener('click', () => { pick.size = +b.dataset.size; render(); }));
    el.querySelectorAll('.sel-lanes button[data-br]').forEach((b) => b.addEventListener('click', () => { pick.brSize = +b.dataset.br; render(); }));
    el.querySelectorAll('.sel-lanes button[data-brmap]').forEach((b) => b.addEventListener('click', () => { pick.brMap = b.dataset.brmap; try { localStorage.setItem('cl-brmap', pick.brMap); } catch (e) { /* egal */ } render(); }));
    el.querySelector('#sel-reroll').addEventListener('click', () => { if (rand.rolled) return; rand.me = roll(rand.me); rand.rolled = true; rand.anim = true; render(); });
    el.querySelector('#sel-book').addEventListener('click', () => onBook?.(rand.me));
    el.querySelector('#sel-back').addEventListener('click', () => { el.hidden = true; root.classList.remove('selecting'); onBack?.(); });
    el.querySelector('#sel-start').addEventListener('click', () => {
      try { localStorage.setItem('cl-pick', JSON.stringify(pick)); } catch (e) { /* egal */ } // Teamgröße merken (deine eigene Wahl bleibt)
      el.hidden = true;
      root.classList.remove('selecting');
      onStart({ me: rand.me, foe: null, lane: 'mid', size: pick.size, brSize: pick.brSize, brMap: pick.brMap, random: true });
    });
  }

  function lvl(i) {
    if (i === 0) return 'Start';
    return `Level ${CONFIG.evolveLevels[i - 1]}`;
  }

  render();
  el.hidden = true;
  return {
    open(name = '', opts = {}) { modeName = name; lanes = !!opts.lanes; ranked = !!opts.ranked; trainingMode = !!opts.training; mode = 'me';
      random = !!opts.random; royale = !!opts.royale;
      if (random) { rand.me = roll(); rand.rolled = false; rand.anim = true; render(); el.hidden = false; root.classList.add('selecting'); return; }
      if (!isUnlocked(pick.me)) pick.me = save.unlocked[0];
      if (lanes && pick.me === pick.foe) pick.foe = KADER_IDS.find((id) => id !== pick.me); render(); el.hidden = false; root.classList.add('selecting'); },
    get pick() { return random && rand.me ? { me: rand.me, foe: null, lane: 'mid', size: pick.size, brSize: pick.brSize, brMap: pick.brMap, random: true } : { ...pick }; },
  };
}
