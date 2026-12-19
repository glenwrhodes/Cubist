import * as THREE from "three";
import type { VoxelGrid } from "../core/grid";
import type { Vec3 } from "../core/mesher";
import { raycastGrid, type Hit } from "../core/raycast";

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmp = new THREE.Vector3();

/** What's under a screen point: casts the camera ray through the grid. */
export function pickAt(
  camera: THREE.Camera,
  canvas: HTMLElement,
  grid: VoxelGrid,
  clientX: number,
  clientY: number,
): Hit | null {
  const r = canvas.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const { origin, direction } = raycaster.ray;
  return raycastGrid(grid, [origin.x, origin.y, origin.z], [direction.x, direction.y, direction.z]);
}

/** Screen (client) position of a world point, or null if it's behind the camera or off screen. */
export function projectToClient(
  camera: THREE.Camera,
  canvas: HTMLElement,
  point: Vec3,
): { x: number; y: number } | null {
  camera.updateMatrixWorld();
  tmp.set(point[0], point[1], point[2]).project(camera);
  if (tmp.z < -1 || tmp.z > 1 || Math.abs(tmp.x) > 1 || Math.abs(tmp.y) > 1) return null;
  const r = canvas.getBoundingClientRect();
  return { x: r.left + ((tmp.x + 1) / 2) * r.width, y: r.top + ((1 - tmp.y) / 2) * r.height };
}
