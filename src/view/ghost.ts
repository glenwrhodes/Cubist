import * as THREE from "three";
import type { Vec3 } from "../core/mesher";
import { PALETTE } from "../core/palette";

/** One see-through preview cube: a tinted translucent box with a light outline. */
function createGhostCube(): THREE.Group {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const fill = new THREE.Mesh(
    box,
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.6, // high enough to read as the block colour over the dark background
      depthWrite: false,
      // Draw over neighbouring faces that sit in the same plane.
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(box),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
  );
  const cube = new THREE.Group();
  cube.add(fill, outline);
  return cube;
}

/**
 * The preview: a group of see-through cubes, one per cell an edit will touch
 * (the target, and its mirror copy when Mirror is on). Starts with one hidden
 * cube; more are added as needed, sharing its geometry and materials.
 */
export function createGhost(): THREE.Group {
  const ghost = new THREE.Group();
  ghost.name = "ghost";
  ghost.add(createGhostCube());
  ghost.visible = false;
  return ghost;
}

/**
 * Shows one preview cube in each of `cells`, tinted with palette colour
 * `color`, or hides the preview when `cells` is empty. With `wrap` (the paint
 * tool) the cubes are drawn slightly larger, so they sit over the blocks being
 * repainted instead of in empty cells.
 */
export function setGhost(ghost: THREE.Group, cells: readonly Vec3[], color: number, wrap = false): void {
  ghost.visible = cells.length > 0;
  // Object3D.clone shares geometry and materials, so every cube follows one colour.
  while (ghost.children.length < cells.length) ghost.add(ghost.children[0].clone());
  ghost.children.forEach((cube, i) => {
    const cell = cells[i];
    cube.visible = cell !== undefined;
    if (!cell) return;
    cube.position.set(cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5);
    cube.scale.setScalar(wrap ? 1.06 : 1);
  });
  const fill = ghost.children[0].children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  fill.material.color.setHex(PALETTE[color]);
}
