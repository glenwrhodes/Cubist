import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GRID_SIZE, type VoxelGrid } from "../core/grid";
import { createGhost } from "./ghost";
import { createMeshLines } from "./meshLines";
import { createMirrorPlane } from "./mirrorPlane";
import { createVoxelMesh } from "./voxelMesh";

export const BACKGROUND = 0x1d2230;

export interface World {
  scene: THREE.Scene;
  voxelMesh: THREE.Mesh;
  ghost: THREE.Group;
  meshLines: THREE.LineSegments;
  mirrorPlane: THREE.Group;
}

/**
 * Builds the world without a renderer: background, floor grid, voxel mesh, the
 * (hidden) preview cube, the (hidden) mesh-view lines and the (hidden) mirror
 * plane. Kept separate from the renderer so it can be tested in Node.
 */
export function buildWorld(voxels: VoxelGrid): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKGROUND);

  const floor = new THREE.GridHelper(GRID_SIZE, GRID_SIZE, 0x5b6488, 0x343b52);
  floor.name = "floor-grid";
  scene.add(floor);

  const voxelMesh = createVoxelMesh(voxels);
  const meshLines = createMeshLines();
  const ghost = createGhost();
  const mirrorPlane = createMirrorPlane();
  scene.add(voxelMesh, meshLines, mirrorPlane, ghost);
  return { scene, voxelMesh, ghost, meshLines, mirrorPlane };
}

export interface Viewport extends World {
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** Runs `fn` every frame, before rendering. */
  onFrame(fn: () => void): void;
}

/** Mounts a renderer, orbit camera and render loop into `container`. */
export function mountScene(container: HTMLElement, voxels: VoxelGrid): Viewport {
  const world = buildWorld(voxels);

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

  const frameFns: (() => void)[] = [];
  renderer.setAnimationLoop(() => {
    controls.update();
    for (const fn of frameFns) fn();
    renderer.render(world.scene, camera);
    document.body.dataset.ready = "1";
  });

  return { ...world, camera, canvas: renderer.domElement, onFrame: (fn) => frameFns.push(fn) };
}
