import { describe, expect, it } from "vitest";
import { applyClick, targetCell } from "../src/core/edits";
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
