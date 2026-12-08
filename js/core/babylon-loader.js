// Lädt Babylon.js in einer festen Version. Zuerst die mitgelieferte Datei (lib/),
// nur wenn die fehlt oder hängt: jsDelivr, dann unpkg als Ersatz.
export const BABYLON_VERSION = '8.32.1';
const LOCAL = new URL('../../lib/babylon.js', import.meta.url).href;
const LOCAL_LOADERS = new URL('../../lib/babylonjs.loaders.min.js', import.meta.url).href;

const SOURCES = [
  ['Spiel', LOCAL, 45000],
  ['jsDelivr', `https://cdn.jsdelivr.net/npm/babylonjs@${BABYLON_VERSION}/babylon.js`],
  ['unpkg', `https://unpkg.com/babylonjs@${BABYLON_VERSION}/babylon.js`],
];

function loadScript(src, timeoutMs) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    const timer = setTimeout(() => reject(new Error('Zeitüberschreitung')), timeoutMs);
    s.onload = () => { clearTimeout(timer); resolve(); };
    s.onerror = () => { clearTimeout(timer); reject(new Error('blockiert oder nicht erreichbar')); };
    document.head.appendChild(s);
  });
}

export async function loadBabylon(onStatus) {
  const errors = [];
  for (const [name, url, ms] of SOURCES) {
    const t0 = performance.now();
    onStatus?.(name === 'Spiel' ? 'Lade 3D-Engine …' : `Lade 3D-Engine Babylon.js ${BABYLON_VERSION} von ${name} …`);
    try {
      await loadScript(url, ms || 20000);
      if (window.BABYLON && window.BABYLON.Engine) {
        return { source: name, version: window.BABYLON.Engine.Version, ms: Math.round(performance.now() - t0) };
      }
      errors.push(`${name}: Datei geladen, aber Engine fehlt`);
    } catch (e) {
      errors.push(`${name}: ${e.message}`);
    }
  }
  throw new Error(errors.join(' · '));
}

// Lädt die Zusatz-Datei für GLB/glTF-Modelle erst, wenn wirklich ein Modell gebraucht wird.
let gltfPromise = null;
export function ensureGltfLoader() {
  if (window.BABYLON && window.BABYLON.SceneLoader && window.BABYLON.SceneLoader.IsPluginForExtensionAvailable('.glb')) return Promise.resolve();
  if (!gltfPromise) {
    gltfPromise = loadScript(LOCAL_LOADERS, 30000)
      .catch(() => loadScript(`https://cdn.jsdelivr.net/npm/babylonjs-loaders@${BABYLON_VERSION}/babylonjs.loaders.min.js`, 20000)
      .catch(() => loadScript(`https://unpkg.com/babylonjs-loaders@${BABYLON_VERSION}/babylonjs.loaders.min.js`, 20000)));
  }
  return gltfPromise;
}
