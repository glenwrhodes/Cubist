import * as THREE from "three";
import { FACE_CORNERS, FACE_NORMALS, FACES, type Vec3 } from "../core/mesher";
import { PALETTE } from "../core/palette";

/** How much bigger than a block the preview is drawn when it wraps blocks (Paint and Fill). */
export const WRAP_SCALE = 1.06;

/** The 12 edges of a unit cube, as pairs of corners. */
const CUBE_EDGES: [Vec3, Vec3][] = (() => {
  const edges: [Vec3, Vec3][] = [];
  for (let i = 0; i < 8; i++) {
    const a: Vec3 = [i & 1, (i >> 1) & 1, (i >> 2) & 1];
    for (let axis = 0; axis < 3; axis++) {
      if (a[axis] !== 0) continue;
      const b: [number, number, number] = [a[0], a[1], a[2]];
      b[axis] = 1;
      edges.push([a, b]);
    }
  }
  return edges;
})();

const cellKey = (c: Vec3) => `${c[0]},${c[1]},${c[2]}`;

/**
 * Geometry for a preview over `cells`, each cube scaled by `scale` about its
 * centre. `fill` is the see-through shell: a cube face is left out where the
 * neighbouring cell is also in the preview, so a big region doesn't turn murky
 * from stacked inside faces. `edges` outlines every cube, so each block a Fill
 * will recolour is marked on its own.
 */
export function ghostGeometry(cells: readonly Vec3[], scale = 1): { fill: THREE.BufferGeometry; edges: THREE.BufferGeometry } {
  const inSet = new Set(cells.map(cellKey));
  const at = (cell: Vec3, corner: Vec3, out: number[]) => {
    for (let i = 0; i < 3; i++) out.push(cell[i] + 0.5 + (corner[i] - 0.5) * scale);
  };

  const fillPos: number[] = [];
  const index: number[] = [];
  const edgePos: number[] = [];
  for (const cell of cells) {
    for (const face of FACES) {
      const n = FACE_NORMALS[face];
      if (inSet.has(cellKey([cell[0] + n[0], cell[1] + n[1], cell[2] + n[2]]))) continue;
      const v = fillPos.length / 3;
      for (const corner of FACE_CORNERS[face]) at(cell, corner, fillPos);
      index.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
    for (const [a, b] of CUBE_EDGES) {
      at(cell, a, edgePos);
      at(cell, b, edgePos);
    }
  }

  const fill = new THREE.BufferGeometry();
  fill.setAttribute("position", new THREE.Float32BufferAttribute(fillPos, 3));
  fill.setIndex(index);
  const edges = new THREE.BufferGeometry();
  edges.setAttribute("position", new THREE.Float32BufferAttribute(edgePos, 3));
  return { fill, edges };
}

/**
 * The preview: see-through cubes over every cell an edit will touch (the
 * target, its mirror copy, or a whole Fill region), drawn as one tinted shell
 * and one set of outlines. Hidden until there's something to show.
 */
export function createGhost(): THREE.Group {
  const { fill: fillGeo, edges: edgeGeo } = ghostGeometry([]);
  const fill = new THREE.Mesh(
    fillGeo,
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
  fill.name = "ghost-fill";
  const outline = new THREE.LineSegments(
    edgeGeo,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
  );
  outline.name = "ghost-outline";
  const ghost = new THREE.Group();
  ghost.name = "ghost";
  ghost.add(fill, outline);
  ghost.visible = false;
  return ghost;
}

/**
 * Shows the preview over `cells`, tinted with palette colour `color`, or hides
 * it when `cells` is empty. With `wrap` (Paint and Fill) the cubes are drawn
 * slightly larger, so they sit over the blocks being changed instead of in
 * empty cells. The geometry is only rebuilt when the cells or `wrap` change,
 * so calling this every frame with the same array is cheap.
 */
export function setGhost(ghost: THREE.Group, cells: readonly Vec3[], color: number, wrap = false): void {
  ghost.visible = cells.length > 0;
  const fill = ghost.getObjectByName("ghost-fill") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  const outline = ghost.getObjectByName("ghost-outline") as THREE.LineSegments;
  fill.material.color.setHex(PALETTE[color]);
  if (ghost.userData.cells === cells && ghost.userData.wrap === wrap) return;
  ghost.userData.cells = cells;
  ghost.userData.wrap = wrap;
  const geo = ghostGeometry(cells, wrap ? WRAP_SCALE : 1);
  fill.geometry.dispose();
  outline.geometry.dispose();
  fill.geometry = geo.fill;
  outline.geometry = geo.edges;
}
