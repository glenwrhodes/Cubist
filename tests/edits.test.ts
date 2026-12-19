import { describe, expect, it } from "vitest";
import { applyClick, mirrorCell, targetCell, targetCells } from "../src/core/edits";
import { VoxelGrid } from "../src/core/grid";
import type { Hit } from "../src/core/raycast";

const LEFT = 0;
const RIGHT = 2;
const floorHit: Hit = { kind: "floor", cell: [2, 0, 3] };
const topOfOrigin: Hit = { kind: "voxel", cell: [0, 0, 0], normal: [0, 1, 0] };

function withBlock(color = 4): VoxelGrid {
  const g = new VoxelGrid();
  g.set(0, 0, 0, color);
  return g;
}

describe("applyClick", () => {
  it("place: fills the floor cell or the cell against the face, in the chosen colour", () => {
    const g = withBlock();
    expect(applyClick(g, "place", LEFT, floorHit, 7)).toEqual([{ cell: [2, 0, 3], before: undefined, after: 7 }]);
    expect(applyClick(g, "place", LEFT, topOfOrigin, 9)).toEqual([{ cell: [0, 1, 0], before: undefined, after: 9 }]);
    expect(g.get(0, 1, 0)).toBe(9);
    expect(g.get(0, 0, 0)).toBe(4); // the block that was clicked is untouched
  });

  it("paint: recolours the clicked block instead of adding one", () => {
    const g = withBlock(4);
    expect(applyClick(g, "paint", LEFT, topOfOrigin, 0)).toEqual([{ cell: [0, 0, 0], before: 4, after: 0 }]);
    expect(g.get(0, 0, 0)).toBe(0);
    expect(g.size).toBe(1);
  });

  it("paint: does nothing on the floor, or when the colour is already the same", () => {
    const g = withBlock(4);
    expect(applyClick(g, "paint", LEFT, floorHit, 0)).toEqual([]);
    expect(applyClick(g, "paint", LEFT, topOfOrigin, 4)).toEqual([]);
    expect(g.size).toBe(1);
  });

  it("right-click removes the block under the pointer with either tool", () => {
    for (const tool of ["place", "paint"] as const) {
      const g = withBlock(4);
      expect(applyClick(g, tool, RIGHT, topOfOrigin, 1)).toEqual([{ cell: [0, 0, 0], before: 4, after: undefined }]);
      expect(g.size).toBe(0);
      expect(applyClick(g, tool, RIGHT, floorHit, 1)).toEqual([]);
    }
  });
});

describe("targetCell (where the preview shows)", () => {
  it("is the empty cell for place and the block itself for paint", () => {
    const g = withBlock();
    expect(targetCell(g, "place", topOfOrigin)).toEqual([0, 1, 0]);
    expect(targetCell(g, "paint", topOfOrigin)).toEqual([0, 0, 0]);
    expect(targetCell(g, "paint", floorHit)).toBeNull();
  });
});

describe("mirror", () => {
  const floorAt = (x: number, z: number): Hit => ({ kind: "floor", cell: [x, 0, z] });
  const topOf = (x: number, y: number, z: number): Hit => ({ kind: "voxel", cell: [x, y, z], normal: [0, 1, 0] });

  it("reflects across x = 0: x goes to -1 - x, y and z stay", () => {
    expect(mirrorCell([-4, 2, 3])).toEqual([3, 2, 3]);
    expect(mirrorCell([3, 2, 3])).toEqual([-4, 2, 3]);
    expect(mirrorCell([-1, 0, 0])).toEqual([0, 0, 0]); // neighbours across the plane
    expect(mirrorCell([-16, 0, 0])).toEqual([15, 0, 0]); // grid edge to grid edge
  });

  it("place: fills the cell and its reflection, as one list of changes", () => {
    const g = new VoxelGrid();
    expect(applyClick(g, "place", LEFT, floorAt(-4, 3), 2, true)).toEqual([
      { cell: [-4, 0, 3], before: undefined, after: 2 },
      { cell: [3, 0, 3], before: undefined, after: 2 },
    ]);
    expect(g.size).toBe(2);
  });

  it("place: never overwrites a block already sitting in the mirrored cell", () => {
    const g = new VoxelGrid();
    g.set(3, 0, 3, 7);
    expect(applyClick(g, "place", LEFT, floorAt(-4, 3), 2, true)).toEqual([{ cell: [-4, 0, 3], before: undefined, after: 2 }]);
    expect(g.get(3, 0, 3)).toBe(7);
  });

  it("paint and remove: also act on the mirrored block, but only if there is one", () => {
    const g = new VoxelGrid();
    g.set(-2, 0, 0, 4);
    g.set(1, 0, 0, 5);
    expect(applyClick(g, "paint", LEFT, topOf(-2, 0, 0), 9, true)).toEqual([
      { cell: [-2, 0, 0], before: 4, after: 9 },
      { cell: [1, 0, 0], before: 5, after: 9 },
    ]);
    expect(applyClick(g, "place", RIGHT, topOf(1, 0, 0), 0, true)).toEqual([
      { cell: [1, 0, 0], before: 9, after: undefined },
      { cell: [-2, 0, 0], before: 9, after: undefined },
    ]);
    // A lone block: paint and remove touch only it, and don't create a copy.
    g.set(-6, 0, 0, 4);
    expect(applyClick(g, "paint", LEFT, topOf(-6, 0, 0), 9, true)).toHaveLength(1);
    expect(applyClick(g, "paint", RIGHT, topOf(-6, 0, 0), 9, true)).toHaveLength(1);
    expect(g.size).toBe(0);
  });

  it("does nothing when the click itself has no target, even if the mirror side would", () => {
    const g = new VoxelGrid();
    g.set(2, 0, 0, 4);
    g.set(2, 1, 0, 4); // covers the top of (2, 0, 0), so there's nowhere to place
    expect(applyClick(g, "place", LEFT, topOf(2, 0, 0), 1, true)).toEqual([]);
    expect(g.size).toBe(2);
  });

  it("off: behaves exactly as before", () => {
    const g = new VoxelGrid();
    expect(applyClick(g, "place", LEFT, floorAt(-4, 3), 2, false)).toHaveLength(1);
    expect(g.has(3, 0, 3)).toBe(false);
  });

  it("targetCells lists what the preview shows: the target, then the copy only where it would land", () => {
    const g = new VoxelGrid();
    expect(targetCells(g, "place", floorAt(-4, 3), true)).toEqual([[-4, 0, 3], [3, 0, 3]]);
    expect(targetCells(g, "place", floorAt(-4, 3), false)).toEqual([[-4, 0, 3]]);
    g.set(3, 0, 3, 1);
    expect(targetCells(g, "place", floorAt(-4, 3), true)).toEqual([[-4, 0, 3]]);
    expect(targetCells(g, "paint", topOf(3, 0, 3), true)).toEqual([[3, 0, 3]]);
    expect(targetCells(g, "paint", floorAt(0, 0), true)).toEqual([]);
  });
});
