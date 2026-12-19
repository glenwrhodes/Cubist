import { VoxelGrid } from "./grid";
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

/**
 * A cell's reflection across the mirror plane x = 0. The plane runs between
 * cells -1 and 0, so x maps to -1 - x and no cell is its own reflection.
 */
export function mirrorCell([x, y, z]: Vec3): Vec3 {
  return [-1 - x, y, z];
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

/** What a click does: the cell it targets, and whether it fills or empties cells. */
interface ClickAction {
  cell: Vec3;
  /** "fill" places into empty cells; "paint" and "remove" act on blocks. */
  kind: "fill" | "paint" | "remove";
}

function clickAction(grid: VoxelGrid, tool: Tool, button: number, hit: Hit): ClickAction | null {
  const cell = button === 2 ? hoveredVoxel(hit) : button === 0 ? targetCell(grid, tool, hit) : null;
  if (!cell) return null;
  return { cell, kind: button === 2 ? "remove" : tool === "place" ? "fill" : "paint" };
}

/**
 * The cells a click acts on: its target, plus (with `mirror`) the target's
 * reflection when the same action makes sense there. A mirrored place only
 * fills an empty cell, and a mirrored paint or remove only touches a block.
 * Nothing at all happens when the click itself has no target.
 */
export function clickCells(grid: VoxelGrid, tool: Tool, button: number, hit: Hit, mirror = false): Vec3[] {
  const action = clickAction(grid, tool, button, hit);
  if (!action) return [];
  const cells = [action.cell];
  if (mirror) {
    const m = mirrorCell(action.cell);
    const filled = grid.has(m[0], m[1], m[2]);
    if (action.kind === "fill" ? !filled && VoxelGrid.inBounds(m[0], m[1], m[2]) : filled) cells.push(m);
  }
  return cells;
}

/** Every cell the preview shows for a left-click: the target first, then its mirror copy. */
export function targetCells(grid: VoxelGrid, tool: Tool, hit: Hit, mirror = false): Vec3[] {
  return clickCells(grid, tool, 0, hit, mirror);
}

/**
 * Applies a click to the grid and returns what changed (empty if nothing did),
 * as one list so the whole click undoes in one step. Left-click places or
 * paints with `color` depending on `tool`; right-click always removes the
 * block under the pointer. With `mirror`, the reflected cell gets the same edit.
 */
export function applyClick(grid: VoxelGrid, tool: Tool, button: number, hit: Hit, color: number, mirror = false): Change[] {
  const after = button === 2 ? undefined : color;
  return clickCells(grid, tool, button, hit, mirror).flatMap((c) => setCell(grid, c, after));
}

function setCell(grid: VoxelGrid, cell: Vec3, after: number | undefined): Change[] {
  const [x, y, z] = cell;
  const before = grid.get(x, y, z);
  if (before === after) return [];
  if (after === undefined) grid.remove(x, y, z);
  else if (!grid.set(x, y, z, after)) return [];
  return [{ cell, before, after }];
}
