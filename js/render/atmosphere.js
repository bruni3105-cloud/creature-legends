// Farbstimmung wie in einem fertigen Spiel: Tonwerte, Sättigung, dunkler Bildrand,
// auf „Hoch“ zusätzlich Leuchten (Bloom) und Kantenglättung. Dazu schwebende Lichtpünktchen.
const BJ = () => window.BABYLON;

export function createAtmosphere(scene, camera, engine, effects, notify = () => {}) {
  const B = BJ();
  const IP = B.ImageProcessingConfiguration;

  // Bildbearbeitung direkt in den Materialien (kostet fast nichts, auch auf dem Handy)
  const conf = scene.imageProcessingConfiguration;
  try {
    conf.toneMappingEnabled = true;
    const neutral = IP.TONEMAPPING_KHR_PBR_NEUTRAL;
    if (typeof neutral === 'number') { conf.toneMappingType = neutral; conf.exposure = 1.05; }
    else { conf.toneMappingType = IP.TONEMAPPING_ACES; conf.exposure = 1.3; }
    conf.contrast = 1.14;
    const curves = new B.ColorCurves();
    curves.globalSaturation = 18;
    curves.shadowsHue = 210; curves.shadowsDensity = 12; curves.shadowsSaturation = 20; // kühle Schatten
    curves.highlightsHue = 40; curves.highlightsDensity = 10; curves.highlightsSaturation = 15; // warmes Licht
    conf.colorCurves = curves;
    conf.colorCurvesEnabled = true;
    conf.vignetteEnabled = true;
    conf.vignetteWeight = 1.6;
    conf.vignetteStretch = 0.4;
    conf.vignetteColor = new B.Color4(0.02, 0.05, 0.08, 0);
    conf.vignetteCameraFov = camera.fov;
  } catch (e) {
    console.warn('Farbstimmung nicht verfügbar:', e.message);
  }

  // Schwebende Pollen / Glühwürmchen rund um die Kamera
  const motesAt = new B.Vector3(0, 0, 0);
  const motes = new B.ParticleSystem('motes', 70, scene);
  motes.particleTexture = effects.tex;
  motes.emitter = motesAt;
  motes.minEmitBox = new B.Vector3(-13, 0.3, -9);
  motes.maxEmitBox = new B.Vector3(13, 3.2, 12);
  motes.color1 = new B.Color4(1, 0.95, 0.7, 0.75);
  motes.color2 = new B.Color4(0.8, 1, 0.7, 0.55);
  motes.colorDead = new B.Color4(1, 0.9, 0.6, 0);
  motes.minSize = 0.05; motes.maxSize = 0.11;
  motes.minLifeTime = 4; motes.maxLifeTime = 7;
  motes.direction1 = new B.Vector3(-0.15, 0.05, -0.1);
  motes.direction2 = new B.Vector3(0.15, 0.22, 0.1);
  motes.minEmitPower = 0.3; motes.maxEmitPower = 0.6;
  motes.gravity = new B.Vector3(0, 0.02, 0);
  motes.blendMode = B.ParticleSystem.BLENDMODE_ADD;
  motes.emitRate = 10;
  motes.start();

  // Sandsturm (Kristallwüste): dichter Sand-Nebel und viele treibende Körner
  let desert = false, storm = false, stormK = 0, fogBase = null, fogColBase = null, baseRate = 10;
  const sandCol = new B.Color3(0.72, 0.56, 0.36), rainCol = new B.Color3(0.25, 0.32, 0.34);

  // Monsun (Dschungeltempel): Regen-Striche rund um die Kamera
  let rain = null, raining = false, rainK = 0;
  const makeRain = () => {
    const ps = new B.ParticleSystem('rain', 260, scene);
    ps.particleTexture = effects.tex; ps.emitter = motesAt;
    ps.minEmitBox = new B.Vector3(-16, 12, -12); ps.maxEmitBox = new B.Vector3(16, 14, 16);
    ps.color1 = new B.Color4(0.7, 0.8, 0.9, 0.5); ps.color2 = new B.Color4(0.6, 0.72, 0.85, 0.35); ps.colorDead = new B.Color4(0.6, 0.7, 0.8, 0);
    ps.minSize = 0.04; ps.maxSize = 0.07; ps.minScaleY = 6; ps.maxScaleY = 9;
    ps.minLifeTime = 0.5; ps.maxLifeTime = 0.65;
    ps.direction1 = new B.Vector3(0.4, -1, 0.2); ps.direction2 = new B.Vector3(0.6, -1, 0.3);
    ps.minEmitPower = 18; ps.maxEmitPower = 22; ps.gravity = new B.Vector3(0, -10, 0);
    ps.billboardMode = B.ParticleSystem.BILLBOARDMODE_STRETCHED;
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; ps.emitRate = 0; ps.start();
    return ps;
  };

  let pipe = null;
  const disposePipe = () => { if (pipe) { pipe.dispose(); pipe = null; } };

  return {
    // Kartenstimmung: im Vulkan-Krater aufsteigende Glutfunken statt Pollen/Glühwürmchen
    setTheme(theme) {
      desert = theme === 'desert'; fogBase = null; stormK = 0; raining = false; rainK = 0; if (rain) { rain.dispose(); rain = null; }
      if (theme === 'fjord') { // Frostfjord: Schneeflocken
        motes.color1 = new B.Color4(1, 1, 1, 0.85); motes.color2 = new B.Color4(0.9, 0.95, 1, 0.7); motes.colorDead = new B.Color4(0.9, 0.95, 1, 0);
        motes.gravity = new B.Vector3(0.15, -0.5, 0.05); motes.minSize = 0.06; motes.maxSize = 0.13;
        return;
      }
      if (desert) { // Kristallwüste: treibende Sandkörner (vom Wind seitlich getragen)
        motes.color1 = new B.Color4(0.95, 0.82, 0.6, 0.6); motes.color2 = new B.Color4(0.85, 0.7, 0.5, 0.45); motes.colorDead = new B.Color4(0.8, 0.65, 0.45, 0);
        motes.gravity = new B.Vector3(1.2, -0.05, 0.6); motes.minSize = 0.04; motes.maxSize = 0.09;
        return;
      }
      const volc = theme === 'volcano';
      motes.color1 = volc ? new B.Color4(1, 0.55, 0.15, 0.9) : new B.Color4(1, 0.95, 0.7, 0.75);
      motes.color2 = volc ? new B.Color4(1, 0.3, 0.05, 0.7) : new B.Color4(0.8, 1, 0.7, 0.55);
      motes.colorDead = volc ? new B.Color4(0.6, 0.1, 0, 0) : new B.Color4(1, 0.9, 0.6, 0);
      motes.gravity = new B.Vector3(0, volc ? 0.35 : 0.02, 0);
      motes.minSize = volc ? 0.04 : 0.05; motes.maxSize = volc ? 0.09 : 0.11;
    },
    setStorm(on) { storm = !!on && desert; },
    setRain(on) { raining = !!on; if (raining && !rain) { try { rain = makeRain(); } catch (e) { raining = false; } } },
    setQuality(q) {
      baseRate = q.motes ? 10 : 0;
      motes.emitRate = baseRate;
      if (!q.post) { disposePipe(); return; }
      try {
        if (!pipe) {
          const hdr = !!engine.getCaps().textureHalfFloatRender;
          pipe = new B.DefaultRenderingPipeline('post', hdr, scene, [camera]);
          pipe.imageProcessingEnabled = true; // nutzt dieselben Einstellungen wie oben
        }
        pipe.samples = engine.webGLVersion >= 2 ? 4 : 1;
        pipe.fxaaEnabled = engine.webGLVersion < 2;
        pipe.bloomEnabled = true;
        pipe.bloomThreshold = 0.82;
        pipe.bloomWeight = 0.28;
        pipe.bloomKernel = 48;
        pipe.bloomScale = 0.5;
        pipe.sharpenEnabled = true;
        pipe.sharpen.edgeAmount = 0.18;
      } catch (e) {
        console.warn('Nachbearbeitung nicht verfügbar:', e.message);
        disposePipe();
        notify('Leuchteffekt (Bloom) auf diesem Gerät nicht verfügbar');
      }
    },
    update(dt, target) {
      motesAt.set(target.x, 0, target.z);
      if (rain) { // Regen ein-/ausblenden, dazu etwas dunkler/dichter Nebel
        rainK = Math.max(0, Math.min(1, rainK + (raining ? dt : -dt) * 0.7));
        rain.emitRate = rainK * 380 * Math.max(0.4, effects.particleScale || 1);
        if (fogBase === null && rainK > 0) { fogBase = scene.fogDensity; fogColBase = scene.fogColor.clone(); }
        if (fogBase !== null && !desert) { scene.fogDensity = fogBase * (1 + rainK * 0.9); B.Color3.LerpToRef(fogColBase, rainCol, rainK * 0.6, scene.fogColor); }
        if (rainK <= 0 && !raining) { rain.dispose(); rain = null; }
      }
      if (desert || stormK > 0) {
        if (fogBase === null) { fogBase = scene.fogDensity; fogColBase = scene.fogColor.clone(); }
        stormK = Math.max(0, Math.min(1, stormK + (storm ? dt : -dt) * 0.8)); // ein- und ausblenden (gut 1 s)
        scene.fogDensity = fogBase + (0.03 - fogBase) * stormK;
        B.Color3.LerpToRef(fogColBase, sandCol, stormK, scene.fogColor);
        motes.emitRate = baseRate + stormK * 70;
        motes.maxSize = 0.09 + stormK * 0.12;
        motes.gravity.x = 1.2 + stormK * 6; motes.gravity.z = 0.6 + stormK * 3;
      }
    },
  };
}
