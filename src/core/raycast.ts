import { MAX_XZ, MIN_XZ, VoxelGrid } from "./grid";
import type { Vec3 } from "./mesher";

/** What a ray hit first: a voxel (and which face), or an empty floor cell. */
export type Hit =
  | { kind: "voxel"; cell: Vec3; normal: Vec3 }
  | { kind: "floor"; cell: Vec3 };

/**
 * Walks the ray cell by cell (Amanatides & Woo) and returns the first filled
 * cell it enters, with the face it came in through. If it reaches the floor
 * (y = 0) first, returns the floor cell there, or null if that's off the grid.
 */
export function raycastGrid(grid: VoxelGrid, origin: Vec3, dir: Vec3, maxDist = 256): Hit | null {
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (len === 0) return null;
  const d = [dir[0] / len, dir[1] / len, dir[2] / len];

  const tFloor = d[1] < 0 && origin[1] >= 0 ? -origin[1] / d[1] : Infinity;

  const cell = origin.map(Math.floor);
  const step = d.map(Math.sign);
  const tMax = [0, 1, 2].map((i) =>
    d[i] === 0
      ? Infinity
      : (step[i] > 0 ? cell[i] + 1 - origin[i] : origin[i] - cell[i]) / Math.abs(d[i]),
  );
  const tDelta = d.map((v) => (v === 0 ? Infinity : 1 / Math.abs(v)));

  let normal: number[] | null = null; // null while still in the starting cell
  let t = 0;
  while (t <= maxDist && t <= tFloor) {
    if (normal && grid.has(cell[0], cell[1], cell[2])) {
      return { kind: "voxel", cell: [cell[0], cell[1], cell[2]], normal: [normal[0], normal[1], normal[2]] };
    }
    const axis = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : tMax[1] < tMax[2] ? 1 : 2;
    t = tMax[axis];
    cell[axis] += step[axis];
    tMax[axis] += tDelta[axis];
    normal = [0, 0, 0];
    normal[axis] = -step[axis];
  }

  if (tFloor > maxDist) return null;
  const x = Math.floor(origin[0] + d[0] * tFloor);
  const z = Math.floor(origin[2] + d[2] * tFloor);
  if (x < MIN_XZ || x > MAX_XZ || z < MIN_XZ || z > MAX_XZ) return null;
  return { kind: "floor", cell: [x, 0, z] };
}

/** The empty cell a left-click would fill: on the floor, or next to the face that was hit. */
export function placeCell(grid: VoxelGrid, hit: Hit): Vec3 | null {
  if (hit.kind === "floor") return hit.cell;
  const c: Vec3 = [hit.cell[0] + hit.normal[0], hit.cell[1] + hit.normal[1], hit.cell[2] + hit.normal[2]];
  return VoxelGrid.inBounds(c[0], c[1], c[2]) && !grid.has(c[0], c[1], c[2]) ? c : null;
}

/** The cell a right-click would empty: the voxel that was hit (nothing for the floor). */
export function removeCell(hit: Hit): Vec3 | null {
  return hit.kind === "voxel" ? hit.cell : null;
}
