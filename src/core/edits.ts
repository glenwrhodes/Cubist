import type { VoxelGrid } from "./grid";
import type { Vec3 } from "./mesher";
import { placeCell, type Hit } from "./raycast";

export type Tool = "place" | "paint";
export const TOOLS: readonly Tool[] = ["place", "paint"];

/** One cell's change. `undefined` means empty. */
export interface Change {
  cell: Vec3;
  before: number | undefined;
  after: number | undefined;
}

/** The block under the pointer, if it's a block (not the floor). */
export function hoveredVoxel(hit: Hit): Vec3 | null {
  return hit.kind === "voxel" ? hit.cell : null;
}

/**
 * The cell a left-click with `tool` would act on, which is also where the
 * preview shows: the empty cell to place into, or the block to repaint.
 */
export function targetCell(grid: VoxelGrid, tool: Tool, hit: Hit): Vec3 | null {
  return tool === "place" ? placeCell(grid, hit) : hoveredVoxel(hit);
}

/**
 * Applies a click to the grid and returns what changed (empty if nothing did).
 * Left-click places or paints with `color` depending on `tool`; right-click
 * always removes the block under the pointer.
 */
export function applyClick(grid: VoxelGrid, tool: Tool, button: number, hit: Hit, color: number): Change[] {
  if (button === 2) {
    const c = hoveredVoxel(hit);
    return c ? setCell(grid, c, undefined) : [];
  }
  if (button !== 0) return [];
  const c = targetCell(grid, tool, hit);
  return c ? setCell(grid, c, color) : [];
}

function setCell(grid: VoxelGrid, cell: Vec3, after: number | undefined): Change[] {
  const [x, y, z] = cell;
  const before = grid.get(x, y, z);
  if (before === after) return [];
  if (after === undefined) grid.remove(x, y, z);
  else if (!grid.set(x, y, z, after)) return [];
  return [{ cell, before, after }];
}
