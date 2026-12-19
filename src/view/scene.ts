import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GRID_SIZE, type VoxelGrid } from "../core/grid";
import { createVoxelMesh } from "./voxelMesh";

export const BACKGROUND = 0x1d2230;

/**
 * Builds the world without a renderer: background, floor grid and the voxel
 * mesh. Kept separate from the renderer so it can be tested in Node.
 */
export function buildWorld(voxels: VoxelGrid): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);

  const floor = new THREE.GridHelper(GRID_SIZE, GRID_SIZE, 0x5b6488, 0x343b52);
  floor.name = "floor-grid";
  scene.add(floor);

  scene.add(createVoxelMesh(voxels));
  return scene;
}

/** Mounts a renderer, orbit camera and render loop into `container`. */
export function mountScene(container: HTMLElement, voxels: VoxelGrid): void {
  const scene = buildWorld(voxels);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  camera.position.set(7.5, 6.5, 10);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(1, 0.5, 1);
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
