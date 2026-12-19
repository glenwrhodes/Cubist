import { describe, expect, it } from "vitest";
import { VoxelGrid } from "../src/core/grid";
import { placeCell, raycastGrid, removeCell } from "../src/core/raycast";

const down = [0, -1, 0] as const;

describe("raycastGrid", () => {
  it("hits the floor cell under an empty spot", () => {
    const hit = raycastGrid(new VoxelGrid(), [2.5, 10, -3.5], down);
    expect(hit).toEqual({ kind: "floor", cell: [2, 0, -4] });
  });

  it("hits the top of a voxel, placing above it and removing it", () => {
    const g = new VoxelGrid();
    g.set(2, 0, -4, 3);
    const hit = raycastGrid(g, [2.5, 10, -3.5], down)!;
    expect(hit).toEqual({ kind: "voxel", cell: [2, 0, -4], normal: [0, 1, 0] });
    expect(placeCell(g, hit)).toEqual([2, 1, -4]);
    expect(removeCell(hit)).toEqual([2, 0, -4]);
  });

  it("returns the nearest voxel along the ray, with the side it entered", () => {
    const g = new VoxelGrid();
    g.set(0, 0, 0, 0);
    g.set(3, 0, 0, 0);
    const hit = raycastGrid(g, [10.5, 0.5, 0.5], [-1, 0, 0])!;
    expect(hit).toEqual({ kind: "voxel", cell: [3, 0, 0], normal: [1, 0, 0] });
    expect(placeCell(g, hit)).toEqual([4, 0, 0]);
  });

  it("works for slanted rays like a camera's", () => {
    const g = new VoxelGrid();
    g.set(0, 0, 0, 0);
    // From above and in front, aimed at the middle of the top face.
    const hit = raycastGrid(g, [0.5, 8, 6], [0, -7, -5.5])!;
    expect(hit).toEqual({ kind: "voxel", cell: [0, 0, 0], normal: [0, 1, 0] });
    // Aimed lower, at the middle of the front (+z) face.
    const side = raycastGrid(g, [0.5, 8, 6], [0, -7.5, -5])!;
    expect(side).toEqual({ kind: "voxel", cell: [0, 0, 0], normal: [0, 0, 1] });
  });

  it("returns null when pointing at the sky or off the edge of the grid", () => {
    expect(raycastGrid(new VoxelGrid(), [0, 5, 0], [0, 1, 0])).toBeNull();
    expect(raycastGrid(new VoxelGrid(), [100.5, 10, 0.5], down)).toBeNull();
  });

  it("won't place outside the grid", () => {
    const g = new VoxelGrid();
    g.set(0, 31, 0, 0);
    const hit = raycastGrid(g, [0.5, 40, 0.5], down)!;
    expect(hit.kind).toBe("voxel");
    expect(placeCell(g, hit)).toBeNull();
  });

  it("removes nothing when the floor is hit", () => {
    const hit = raycastGrid(new VoxelGrid(), [0.5, 3, 0.5], down)!;
    expect(removeCell(hit)).toBeNull();
  });
});
