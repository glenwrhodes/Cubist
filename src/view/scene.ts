import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/** Grid is GRID_SIZE cells on each side, centred on the origin in X and Z. */
export const GRID_SIZE = 32;
export const BACKGROUND = 0x1d2230;

/**
 * Builds the world without a renderer: background, lights, floor grid and the
 * starter cube. Kept separate from the renderer so it can be tested in Node.
 */
export function buildWorld(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4058, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(6, 12, 4);
  scene.add(sun);

  const grid = new THREE.GridHelper(GRID_SIZE, GRID_SIZE, 0x5b6488, 0x343b52);
  grid.name = "floor-grid";
  scene.add(grid);

  // One cell-sized cube sitting on the floor in the cell just +X/+Z of the origin.
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial({ color: 0xff8a3d, flatShading: true }),
  );
  cube.name = "starter-cube";
  cube.position.set(0.5, 0.5, 0.5);
  scene.add(cube);

  return scene;
}

/** Mounts a renderer, orbit camera and render loop into `container`. */
export function mountScene(container: HTMLElement): void {
  const scene = buildWorld();

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  camera.position.set(9, 8, 12);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0.5, 0.5, 0.5);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49; // stay above the floor
  controls.minDistance = 3;
  controls.maxDistance = 80;
  controls.update();

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();

  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
    document.body.dataset.ready = "1";
  });
}
