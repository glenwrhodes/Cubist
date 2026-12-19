import { VoxelGrid } from "./grid";
import type { Vec3 } from "./mesher";
import { fill, fillCells } from "./fill";
import { placeCell, type Hit } from "./raycast";

export type Tool = "place" | "paint" | "fill";
export const TOOLS: readonly Tool[] = ["place", "paint", "fill"];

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
 * preview shows: the empty cell to place into, or the block to repaint (for
 * Fill, the block its region grows from).
 */
export function targetCell(grid: VoxelGrid, tool: Tool, hit: Hit): Vec3 | null {
  return tool === "place" ? placeCell(grid, hit) : hoveredVoxel(hit);
}

/** What a click does: the cell it targets, and whether it fills an empty cell or acts on a block. */
interface ClickAction {
  cell: Vec3;
  /** "place" fills an empty cell; the others act on a block. */
  kind: "place" | "paint" | "fill" | "remove";
}

function clickAction(grid: VoxelGrid, tool: Tool, button: number, hit: Hit): ClickAction | null {
  const cell = button === 2 ? hoveredVoxel(hit) : button === 0 ? targetCell(grid, tool, hit) : null;
  if (!cell) return null;
  return { cell, kind: button === 2 ? "remove" : tool };
}

/**
 * The cells a click acts on: its target, plus (with `mirror`) the target's
 * reflection when the same action makes sense there. A mirrored place only
 * fills an empty cell, and a mirrored paint, fill or remove only touches a
 * block. Nothing at all happens when the click itself has no target.
 */
export function clickCells(grid: VoxelGrid, tool: Tool, button: number, hit: Hit, mirror = false): Vec3[] {
  const action = clickAction(grid, tool, button, hit);
  if (!action) return [];
  const cells = [action.cell];
  if (mirror) {
    const m = mirrorCell(action.cell);
    const filled = grid.has(m[0], m[1], m[2]);
    if (action.kind === "place" ? !filled && VoxelGrid.inBounds(m[0], m[1], m[2]) : filled) cells.push(m);
  }
  return cells;
}

/**
 * Every cell the preview shows for a left-click: the target first, then its
 * mirror copy. For Fill, every block the fill covers (both sides with Mirror),
 * the hovered block first.
 */
export function targetCells(grid: VoxelGrid, tool: Tool, hit: Hit, mirror = false): Vec3[] {
  const cells = clickCells(grid, tool, 0, hit, mirror);
  return tool === "fill" ? fillCells(grid, cells) : cells;
}

/**
 * Applies a click to the grid and returns what changed (empty if nothing did),
 * as one list so the whole click undoes in one step. Left-click places,
 * paints or fills with `color` depending on `tool`; right-click always removes
 * the block under the pointer. With `mirror`, the reflected cell gets the same
 * edit (for Fill, the region grown from the reflected block is filled too).
 */
export function applyClick(grid: VoxelGrid, tool: Tool, button: number, hit: Hit, color: number, mirror = false): Change[] {
  const cells = clickCells(grid, tool, button, hit, mirror);
  if (tool === "fill" && button === 0) return fill(grid, cells, color);
  const after = button === 2 ? undefined : color;
  return cells.flatMap((c) => setCell(grid, c, after));
}

/**
 * Makes `grid` match `next` (an opened file) and returns what changed, so
 * opening a file is one ordinary edit that undoes in one step.
 */
export function replaceAll(grid: VoxelGrid, next: VoxelGrid): Change[] {
  const changes: Change[] = [];
  for (const { x, y, z } of [...grid.voxels()]) {
    if (!next.has(x, y, z)) changes.push(...setCell(grid, [x, y, z], undefined));
  }
  for (const { x, y, z, color } of next.voxels()) changes.push(...setCell(grid, [x, y, z], color));
  return changes;
}

function setCell(grid: VoxelGrid, cell: Vec3, after: number | undefined): Change[] {
  const [x, y, z] = cell;
  const before = grid.get(x, y, z);
  if (before === after) return [];
  if (after === undefined) grid.remove(x, y, z);
  else if (!grid.set(x, y, z, after)) return [];
  return [{ cell, before, after }];
}
