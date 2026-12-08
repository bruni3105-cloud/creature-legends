// MOBA-Kamera wie in LoL: weit weg mit engem Bildwinkel (wirkt wie ein gemaltes Diorama,
// Bäume kippen kaum ins Bild), fester Blickwinkel schräg von oben, folgt der eigenen Kreatur weich.
export function createCamera(scene, canvas) {
  const B = window.BABYLON;
  // alpha -90°: Kamera schaut nach „Norden“ (+z). Oben auf dem Bildschirm = +z, rechts = +x.
  const cam = new B.ArcRotateCamera('mobaCam', -Math.PI / 2, 0.62, 25, new B.Vector3(0, 0, 0), scene);
  cam.fov = 0.52;
  cam.minZ = 1;
  cam.maxZ = 160;
  const target = new B.Vector3(0, 0, 0);
  let shake = 0;

  const api = {
    cam,
    // Querformat-Handy: etwas näher ran, damit die Figuren groß genug sind
    fit() {
      const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
      cam.radius = w / h > 1.6 ? 20.5 : 25.5;
    },
    shake(amount) { shake = Math.max(shake, amount); },
    update(dt, focus) {
      if (focus) {
        // Kreatur etwas unterhalb der Bildmitte – man sieht mehr nach vorne
        target.x += (focus.x - target.x) * Math.min(1, dt * 6);
        target.z += (focus.z + 1.3 - target.z) * Math.min(1, dt * 6);
      }
      shake = Math.max(0, shake - dt * 2.5);
      const s = shake * shake;
      cam.target.set(target.x + (Math.random() - 0.5) * s, 0, target.z + (Math.random() - 0.5) * s);
    },
    snap(focus) { target.x = focus.x; target.z = focus.z + 1.3; },
    // Zuschauen nach dem Tod: Karte mit dem Finger verschieben (Pixel → Meter)
    pan(dxPx, dyPx, limit) {
      const k = (2 * cam.radius * Math.tan(cam.fov / 2)) / Math.max(200, canvas.clientHeight || innerHeight);
      target.x -= dxPx * k; target.z += dyPx * k * 1.5;
      if (limit) { target.x = Math.max(-limit, Math.min(limit, target.x)); target.z = Math.max(-limit, Math.min(limit, target.z)); }
    },
    lookAt(p, limit) { target.x = p.x; target.z = p.z; if (limit) { target.x = Math.max(-limit, Math.min(limit, target.x)); target.z = Math.max(-limit, Math.min(limit, target.z)); } },
  };
  api.fit();
  return api;
}
