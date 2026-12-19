// Renders /export/model.obj with Three.js's OBJLoader and MTLLoader, as any
// Three.js app would load it, and reports the colour each material ends up with.
import * as THREE from "three";
import { MTLLoader } from "three/addons/loaders/MTLLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";

const W = 1280;
const H = 720;
const hex = (r, g, b) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;

try {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(W, H);
  document.body.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1d2230);
  scene.add(new THREE.GridHelper(32, 32, 0x5b6488, 0x343b52));
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8294, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(5, 10, 7);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 500);
  camera.position.set(7.5, 6.5, 10);
  camera.lookAt(1, 0.5, 1);

  const materials = await new MTLLoader().setPath("/export/").loadAsync("model.mtl");
  materials.preload();
  const model = await new OBJLoader().setMaterials(materials).setPath("/export/").loadAsync("model.obj");
  scene.add(model);

  // Wait for the texture images MTLLoader started loading.
  const maps = Object.values(materials.materials).map((m) => m.map).filter(Boolean);
  await Promise.all(
    maps.map(
      (map) =>
        new Promise((resolve, reject) => {
          const started = performance.now();
          const tick = () => {
            if (map.image && map.image.complete && map.image.naturalWidth) return resolve();
            if (performance.now() - started > 10000) return reject(new Error("texture never loaded"));
            setTimeout(tick, 20);
          };
          tick();
        }),
    ),
  );

  // For each material the model uses: its colour (Kd as Three.js read it, shown
  // as sRGB) and the texture pixel its faces point at. The face colour is the two
  // multiplied.
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const texel = (map, u, v) => {
    const img = map.image;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    const x = Math.min(img.naturalWidth - 1, Math.floor(u * img.naturalWidth));
    const y = Math.min(img.naturalHeight - 1, Math.floor((1 - v) * img.naturalHeight)); // flipY: v = 0 is the bottom row
    const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
    return hex(r, g, b);
  };
  const report = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const uv = o.geometry.getAttribute("uv");
    const groups = o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: uv.count, materialIndex: 0 }];
    for (const g of groups) {
      const m = mats[g.materialIndex];
      report.push({
        name: m.name,
        kd: `#${m.color.getHexString()}`,
        texel: m.map ? texel(m.map, uv.getX(g.start), uv.getY(g.start)) : null,
        mapColorSpace: m.map ? m.map.colorSpace : null,
        triangles: g.count / 3,
      });
    }
  });

  renderer.render(scene, camera);
  window.threeReport = report;
  window.threeRevision = THREE.REVISION;
  document.body.dataset.done = "1";
} catch (e) {
  window.threeError = String(e && e.stack ? e.stack : e);
  document.body.dataset.done = "1";
}
