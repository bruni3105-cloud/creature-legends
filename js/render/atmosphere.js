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
  // 08.12. (Nutzer: „wenn der Regen kommt, sieht man den Regen nicht“): deutlich größere, dichtere Tropfen,
  // Spritzer am Boden und dazu eine Regen-Schicht über dem Bild (Striche, dunkler Schleier, ab und zu ein Blitz)
  const makeRain = () => {
    const ps = new B.ParticleSystem('rain', 1400, scene);
    ps.particleTexture = effects.tex; ps.emitter = motesAt;
    ps.minEmitBox = new B.Vector3(-18, 10, -14); ps.maxEmitBox = new B.Vector3(18, 13, 18);
    ps.color1 = new B.Color4(0.8, 0.88, 1, 0.75); ps.color2 = new B.Color4(0.7, 0.8, 0.95, 0.6); ps.colorDead = new B.Color4(0.7, 0.8, 0.9, 0);
    ps.minSize = 0.09; ps.maxSize = 0.14; ps.minScaleY = 7; ps.maxScaleY = 11;
    ps.minLifeTime = 0.45; ps.maxLifeTime = 0.6;
    ps.direction1 = new B.Vector3(0.4, -1, 0.2); ps.direction2 = new B.Vector3(0.6, -1, 0.3);
    ps.minEmitPower = 20; ps.maxEmitPower = 24; ps.gravity = new B.Vector3(0, -10, 0);
    ps.billboardMode = B.ParticleSystem.BILLBOARDMODE_STRETCHED;
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; ps.emitRate = 0; ps.start();
    return ps;
  };
  const makeSplash = () => { // kleine Spritzer am Boden rund um die Kamera
    const ps = new B.ParticleSystem('splash', 500, scene);
    ps.particleTexture = effects.tex; ps.emitter = motesAt;
    ps.minEmitBox = new B.Vector3(-14, 0.05, -10); ps.maxEmitBox = new B.Vector3(14, 0.1, 14);
    ps.color1 = new B.Color4(0.85, 0.92, 1, 0.8); ps.color2 = new B.Color4(0.75, 0.85, 1, 0.6); ps.colorDead = new B.Color4(0.8, 0.9, 1, 0);
    ps.minSize = 0.12; ps.maxSize = 0.22; ps.minLifeTime = 0.18; ps.maxLifeTime = 0.3;
    ps.direction1 = new B.Vector3(-0.5, 1, -0.5); ps.direction2 = new B.Vector3(0.5, 1.6, 0.5);
    ps.minEmitPower = 1; ps.maxEmitPower = 2; ps.gravity = new B.Vector3(0, -9, 0);
    ps.blendMode = B.ParticleSystem.BLENDMODE_STANDARD; ps.emitRate = 0; ps.start();
    return ps;
  };
  let splash = null;
  // Regen-Schicht über dem Spielbild (unter den Knöpfen): wird nur gezeichnet, solange es regnet
  let rc = null, rctx = null, drops = [], flashT = 0, nextFlash = 4;
  const overlay = (k, dt) => {
    if (!rc) {
      rc = document.createElement('canvas'); rc.id = 'rainfx';
      rc.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none';
      const hud = document.getElementById('hud'); hud ? hud.parentNode.insertBefore(rc, hud) : document.body.appendChild(rc);
      rctx = rc.getContext('2d');
    }
    if (k <= 0) { if (rc.style.display !== 'none') rc.style.display = 'none'; return; }
    rc.style.display = 'block';
    const w = Math.round(window.innerWidth), h = Math.round(window.innerHeight);
    if (rc.width !== w || rc.height !== h) { rc.width = w; rc.height = h; drops = []; }
    const want = Math.round(150 * k * Math.max(0.5, Math.min(1.2, (w * h) / 330000)));
    while (drops.length < want) drops.push({ x: Math.random() * w * 1.2, y: Math.random() * h, l: 14 + Math.random() * 22, v: 900 + Math.random() * 600, a: 0.25 + Math.random() * 0.35 });
    if (drops.length > want) drops.length = want;
    rctx.clearRect(0, 0, w, h);
    rctx.fillStyle = `rgba(14, 28, 44, ${0.26 * k})`; rctx.fillRect(0, 0, w, h); // dunkler, nasser Himmel
    rctx.lineWidth = 1.4; rctx.lineCap = 'round';
    const sx = -0.28; // schräg im Wind
    for (const d of drops) {
      d.y += d.v * dt; d.x += d.v * dt * sx;
      if (d.y > h + 20) { d.y = -d.l - Math.random() * 60; d.x = Math.random() * w * 1.25; }
      rctx.strokeStyle = `rgba(210, 228, 255, ${d.a * k})`;
      rctx.beginPath(); rctx.moveTo(d.x, d.y); rctx.lineTo(d.x - d.l * sx, d.y - d.l); rctx.stroke();
    }
    nextFlash -= dt; // ab und zu ein Wetterleuchten
    if (nextFlash <= 0 && k > 0.8) { flashT = 0.22; nextFlash = 6 + Math.random() * 7; }
    if (flashT > 0) { flashT -= dt; rctx.fillStyle = `rgba(230, 240, 255, ${Math.max(0, flashT / 0.22) * 0.35})`; rctx.fillRect(0, 0, w, h); }
  };

  let pipe = null;
  const disposePipe = () => { if (pipe) { pipe.dispose(); pipe = null; } };

  return {
    // Kartenstimmung: im Vulkan-Krater aufsteigende Glutfunken statt Pollen/Glühwürmchen
    setTheme(theme) {
      desert = theme === 'desert'; fogBase = null; stormK = 0; raining = false; rainK = 0; if (rain) { rain.dispose(); rain = null; } if (splash) { splash.dispose(); splash = null; } if (rc) overlay(0, 0);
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
        rain.emitRate = rainK * 2200 * Math.max(0.4, effects.particleScale || 1);
        if (!splash) { try { splash = makeSplash(); } catch (e) { splash = null; } }
        if (splash) splash.emitRate = rainK * 420 * Math.max(0.4, effects.particleScale || 1);
        overlay(rainK, dt);
        if (fogBase === null && rainK > 0) { fogBase = scene.fogDensity; fogColBase = scene.fogColor.clone(); }
        if (fogBase !== null && !desert) { scene.fogDensity = fogBase * (1 + rainK * 0.9); B.Color3.LerpToRef(fogColBase, rainCol, rainK * 0.6, scene.fogColor); }
        if (rainK <= 0 && !raining) { rain.dispose(); rain = null; if (splash) { splash.dispose(); splash = null; } overlay(0, dt); }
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
