// Fenster im Hauptmenü: Aufgaben, Kristall-Shop (Farbvarianten + Rahmen), Rangliste.
import { save } from '../data/progress.js';
import { CREATURES, KADER_IDS } from '../data/creatures.js';
import {
  refreshQuests, questInfo, rerollQuest, LEAGUES, rankLabel, LP_UP, LP_WIN, LP_LOSS, seasonEnd,
  VARIANTS, FRAMES, ownsVariant, buyVariant, equipVariant, equippedVariant, buyFrame, equipFrame, masteryProgress,
} from '../data/meta.js';
import { ACHIEVEMENTS, ACH_CATS, achProgress, achDone, achCount, achIsFresh, achSeen, checkAchievements } from '../data/achievements.js';

export function createMetaUi(root, { onChange }) {
  const el = document.createElement('div');
  el.className = 'm-save panel meta-panel';
  el.hidden = true;
  root.appendChild(el);
  const close = () => { el.hidden = true; };
  const head = (title) => `<div class="bh"><b>${title}</b><span class="mcry">💎 ${save.crystals}</span><button class="sh-x" aria-label="Schließen">✕</button></div>`;
  const bind = () => el.querySelector('.sh-x').addEventListener('click', close);

  // ---------- Aufgaben ----------
  function quests() {
    const qs = refreshQuests();
    const row = (q, i, daily) => {
      const t = questInfo(q);
      return `<div class="qrow ${q.done ? 'done' : ''}"><div class="qt"><b>${t.text}</b>
        <div class="qbar"><i style="width:${(q.prog / t.goal) * 100}%"></i><span>${q.prog} / ${t.goal}</span></div></div>
        <span class="qr">${q.done ? '✓' : `+${t.reward} 💎`}</span>
        ${daily && !q.done && !qs.rerolled ? `<button class="qre" data-i="${i}" title="Austauschen">🔄</button>` : ''}</div>`;
    };
    el.innerHTML = `${head('📜 Aufgaben')}
      <h4>Heute <small>neue Aufgaben ab Mitternacht · 1× pro Tag austauschen (🔄)</small></h4>${qs.daily.map((q, i) => row(q, i, true)).join('')}
      <h4>Diese Woche <small>neu ab Montag</small></h4>${qs.weekly.map((q, i) => row(q, i, false)).join('')}
      <p class="mut">Kristalle für fertige Aufgaben bekommst du automatisch am Ende des Matches.</p>`;
    bind();
    el.querySelectorAll('.qre').forEach((b) => b.addEventListener('click', () => { rerollQuest(+b.dataset.i); quests(); }));
    el.hidden = false;
  }

  // ---------- Kristall-Shop ----------
  let shopId = null;
  function shop(msg = '') {
    const ids = save.unlocked.filter((id) => KADER_IDS.includes(id));
    if (!ids.includes(shopId)) shopId = ids[0];
    const c = CREATURES[shopId];
    const eq = equippedVariant(shopId);
    const mp = masteryProgress(shopId);
    const vbtn = (k) => {
      const v = VARIANTS[k], own = ownsVariant(shopId, k), on = eq === k;
      const label = on ? '✓ aktiv' : own ? 'Anlegen' : v.price ? `${v.price} 💎` : `🔒 Meisterschaft ${v.mastery}`;
      return `<button class="vb v-${k} ${on ? 'on' : ''}" data-v="${k}" ${!own && (!v.price || save.crystals < v.price) ? 'data-cant="1"' : ''}><span class="sw"></span><b>${v.name}</b><small>${label}</small></button>`;
    };
    const fbtn = (k) => {
      const f = FRAMES[k], own = save.cosm.frames.includes(k), on = save.cosm.frame === k;
      const label = on ? '✓ aktiv' : own ? 'Anlegen' : f.price ? `${f.price} 💎` : `🔒 ${f.desc}`;
      return `<button class="fb ${on ? 'on' : ''}" data-f="${k}" ${!own && (!f.price || save.crystals < f.price) ? 'data-cant="1"' : ''}><span class="fr frame-${k}"></span><b>${f.name}</b><small>${label}</small></button>`;
    };
    el.innerHTML = `${head('🛍️ Kristall-Shop')}
      <p class="mut">Nur Aussehen – macht nicht stärker. Farbvarianten gelten für deine Kreatur in allen Modi.</p>
      <div class="sh-cr">${ids.map((id) => `<button class="${id === shopId ? 'on' : ''}" data-id="${id}"><img src="${CREATURES[id].portrait}" alt=""><small>M${masteryProgress(id).level}</small></button>`).join('')}</div>
      <h4>Farbe für ${c.name} <small>Meisterschaft ${mp.level}${mp.level < 7 ? ` · noch ${mp.need} Punkte bis Stufe ${mp.level + 1}` : ' (max.)'}</small></h4>
      <div class="vrow"><button class="vb v-none ${eq ? '' : 'on'}" data-v=""><span class="sw"></span><b>Normal</b><small>${eq ? 'Anlegen' : '✓ aktiv'}</small></button>${Object.keys(VARIANTS).map(vbtn).join('')}</div>
      <h4>Rahmen für dein Bild im Spiel</h4>
      <div class="vrow"><button class="fb ${save.cosm.frame ? '' : 'on'}" data-f=""><span class="fr"></span><b>Ohne</b><small>${save.cosm.frame ? 'Anlegen' : '✓ aktiv'}</small></button>${Object.keys(FRAMES).map(fbtn).join('')}</div>
      <p class="sv-msg">${msg}</p>`;
    bind();
    el.querySelectorAll('.sh-cr button').forEach((b) => b.addEventListener('click', () => { shopId = +b.dataset.id; shop(); }));
    el.querySelectorAll('.vb').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.v;
      if (!k || ownsVariant(shopId, k)) { equipVariant(shopId, k); shop(); return; }
      if (b.dataset.cant) { shop(VARIANTS[k].price ? 'Dafür reichen deine Kristalle noch nicht.' : 'Diese Farbe gibt es nur über die Meisterschaft.'); return; }
      if (buyVariant(shopId, k)) { onChange?.(); shop(`Gekauft: ${VARIANTS[k].name} für ${c.name} ✓`); }
    }));
    el.querySelectorAll('.fb').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.f;
      if (!k || save.cosm.frames.includes(k)) { equipFrame(k); shop(); return; }
      if (b.dataset.cant) { shop(FRAMES[k].price ? 'Dafür reichen deine Kristalle noch nicht.' : 'Diesen Rahmen gibt es nur über die Meisterschaft.'); return; }
      if (buyFrame(k)) { onChange?.(); shop(`Gekauft: Rahmen ${FRAMES[k].name} ✓`); }
    }));
    el.hidden = false;
  }

  // ---------- Rangliste ----------
  function ranked() {
    const r = save.rank;
    el.innerHTML = `${head('🏆 Rangliste')}
      <div class="rk-now" style="--lc:${LEAGUES[r.tier].color}"><span class="big">${rankLabel()}</span>
        <div class="qbar"><i style="width:${r.tier === 5 ? 100 : (r.lp / LP_UP) * 100}%"></i><span>${r.tier === 5 ? r.lp + ' Punkte' : r.lp + ' / ' + LP_UP + ' LP'}</span></div>
        <small>Diese Saison: ${r.games} Matches, ${r.wins} Siege · beste Liga ${rankLabel(r.seasonBest, r.seasonBestDiv)} · Saisonende in ${seasonEnd()} Tagen</small></div>
      <p class="mut">Sieg +${LP_WIN} LP, Niederlage −${LP_LOSS} LP. Bei ${LP_UP} LP steigst du auf; fällst du unter 0, steigst du ab (nach einem Aufstieg schützt dich das nächste verlorene Match). Ein Match vorzeitig zu verlassen zählt als Niederlage. Je höher die Liga, desto klüger die KI – ab Platin bekommt sie auch etwas mehr Gold und Erfahrung.</p>
      <div class="rk-list">${LEAGUES.map((l, i) => `<div class="${i === r.tier ? 'on' : ''}" style="--lc:${l.color}"><b>${l.icon} ${l.name}</b><small>KI ${Math.round(l.diff * 100)} %${l.bonus ? ` · +${l.bonus * 100} %` : ''} · Saison: +${l.reward} 💎</small></div>`).join('')}</div>
      <p class="mut">Jeden Monat ist eine Saison: Du bekommst Kristalle für die beste Liga, die du erreicht hast, und startest danach eine Liga tiefer.</p>`;
    bind();
    el.hidden = false;
  }

  // ---------- Erfolge ----------
  let achCat = null;
  function achievements() {
    checkAchievements();
    const cnt = achCount();
    const cat = achCat || ACH_CATS[0].id;
    const list = ACHIEVEMENTS.filter((a) => a.cat === cat);
    const doneIn = (c) => ACHIEVEMENTS.filter((a) => a.cat === c && achDone(a.id)).length;
    const row = (a) => {
      const p = achProgress(a), d = achDone(a.id), fresh = achIsFresh(a.id);
      return `<div class="qrow ach ${d ? 'got' : ''} ${fresh ? 'fresh' : ''}"><span class="ai">${a.icon}</span><div class="qt"><b>${a.name}${fresh ? ' <em>NEU</em>' : ''}</b><small>${a.text}</small>
        ${a.goal > 1 && !d ? `<div class="qbar"><i style="width:${(p / a.goal) * 100}%"></i><span>${p} / ${a.goal}</span></div>` : ''}</div>
        <span class="qr">${d ? '✓' : `+${a.reward} 💎`}</span></div>`;
    };
    el.innerHTML = `${head(`🏅 Erfolge <small class="ac">${cnt.done} / ${cnt.all}</small>`)}
      <div class="ach-tabs">${ACH_CATS.map((c) => `<button data-c="${c.id}" class="${c.id === cat ? 'on' : ''}">${c.icon} ${c.name} <small>${doneIn(c.id)}/${ACHIEVEMENTS.filter((a) => a.cat === c.id).length}</small></button>`).join('')}</div>
      ${list.map(row).join('')}
      <p class="mut">Kristalle für geschaffte Erfolge bekommst du sofort – am Ende des Matches oder hier im Menü.</p>`;
    bind();
    el.querySelectorAll('.ach-tabs button').forEach((b) => b.addEventListener('click', () => { achCat = b.dataset.c; achievements(); }));
    el.hidden = false;
    if (ACHIEVEMENTS.some((a) => achIsFresh(a.id))) setTimeout(() => { achSeen(); onChange?.(); }, 50); // „NEU“ gesehen → Zähler am Knopf weg
  }

  return { quests, shop, ranked, achievements, close };
}
