// Vollbild (19.11.2026, Wunsch: „das Spiel über den ganzen Bildschirm spielen“).
// Wo der Browser es erlaubt (Android, iPad, PC), schaltet der Knopf echtes Vollbild an.
// In der Claude-App auf dem iPhone geht das nicht: Der Rand oben (✕, Teilen …) gehört zur App selbst.
export function fsSupported() {
  const d = document.documentElement;
  return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(d.requestFullscreen || d.webkitRequestFullscreen);
}
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

export function toggleFullscreen() {
  const d = document.documentElement;
  if (isFull()) { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); return; }
  if (!fsSupported()) { hint(); return; }
  try {
    const r = (d.requestFullscreen || d.webkitRequestFullscreen).call(d, { navigationUI: 'hide' });
    r?.catch?.(() => hint());
    screen.orientation?.lock?.('landscape').catch(() => {});
  } catch (e) { hint(); }
}

function hint() {
  let el = document.getElementById('fs-hint');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fs-hint';
    el.className = 'panel';
    el.innerHTML = `<b>Vollbild ist hier nicht möglich</b>
      <p>Das Spiel läuft gerade in der Claude-App. Den Rand oben (✕, Teilen, …) zeigt die App selbst – das Spiel kann ihn nicht ausblenden.</p>
      <p>Tipp: iPhone quer halten und die Bildschirm-Drehsperre aus. Später soll das Spiel als eigenes App-Symbol auf dem Home-Bildschirm laufen – dann ohne Rand.</p>
      <button class="wide">Verstanden</button>`;
    el.querySelector('button').addEventListener('click', () => { el.hidden = true; });
    document.body.appendChild(el);
  }
  el.hidden = false;
}
