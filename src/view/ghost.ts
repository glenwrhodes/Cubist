import * as THREE from "three";
import type { Vec3 } from "../core/mesher";
import { PALETTE } from "../core/palette";

/** The see-through preview cube: a tinted translucent box with a light outline. */
export function createGhost(): THREE.Group {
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
  const ghost = new THREE.Group();
  ghost.name = "ghost";
  ghost.add(fill, outline);
  ghost.visible = false;
  return ghost;
}

/** Shows the ghost in `cell` tinted with palette colour `color`, or hides it when `cell` is null. */
export function setGhost(ghost: THREE.Group, cell: Vec3 | null, color: number): void {
  ghost.visible = cell !== null;
  if (!cell) return;
  ghost.position.set(cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5);
  const fill = ghost.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  fill.material.color.setHex(PALETTE[color]);
}
