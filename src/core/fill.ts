import type { Change } from "./edits";
import type { VoxelGrid } from "./grid";
import { FACE_NORMALS, FACES, type Vec3 } from "./mesher";

const key = (c: Vec3) => `${c[0]},${c[1]},${c[2]}`;

/**
 * The paint-bucket region: `start` and every block of the same colour joined
 * to it face to face (blocks that only touch at an edge or corner don't count).
 * Empty if there's no block at `start`.
 */
export function fillRegion(grid: VoxelGrid, start: Vec3): Vec3[] {
  const color = grid.get(start[0], start[1], start[2]);
  if (color === undefined) return [];
  const seen = new Set([key(start)]);
  const region: Vec3[] = [];
  const queue: Vec3[] = [start];
  while (queue.length) {
    const c = queue.pop()!;
    region.push(c);
    for (const face of FACES) {
      const n = FACE_NORMALS[face];
      const next: Vec3 = [c[0] + n[0], c[1] + n[1], c[2] + n[2]];
      const k = key(next);
      if (seen.has(k) || grid.get(next[0], next[1], next[2]) !== color) continue;
      seen.add(k);
      queue.push(next);
    }
  }
  return region;
}

/**
 * Every block a fill from `starts` (the clicked block, and its mirror block
 * when Mirror is on) covers: the regions grown from each, with a block in more
 * than one region (a shape that crosses the mirror plane) listed once. The
 * first start comes first. This is what the Fill preview outlines.
 */
export function fillCells(grid: VoxelGrid, starts: readonly Vec3[]): Vec3[] {
  const cells = new Map<string, Vec3>();
  for (const s of starts) for (const c of fillRegion(grid, s)) if (!cells.has(key(c))) cells.set(key(c), c);
  return [...cells.values()];
}

/**
 * Recolours every block in `fillCells(grid, starts)` with `color`, and returns
 * the changes as one list. All regions are found before anything is painted.
 */
export function fill(grid: VoxelGrid, starts: readonly Vec3[], color: number): Change[] {
  const changes: Change[] = [];
  for (const cell of fillCells(grid, starts)) {
    const before = grid.get(cell[0], cell[1], cell[2]);
    if (before === color) continue;
    grid.set(cell[0], cell[1], cell[2], color);
    changes.push({ cell, before, after: color });
  }
  return changes;
}
