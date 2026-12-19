import { describe, expect, it } from "vitest";
import { MAX_XZ, MIN_XZ, VoxelGrid } from "../src/core/grid";

describe("VoxelGrid", () => {
  it("stores, reads and removes voxels", () => {
    const g = new VoxelGrid();
    expect(g.set(1, 2, 3, 5)).toBe(true);
    expect(g.get(1, 2, 3)).toBe(5);
    expect(g.has(1, 2, 3)).toBe(true);
    expect(g.size).toBe(1);
    g.set(1, 2, 3, 7); // overwrite recolours, doesn't add
    expect(g.get(1, 2, 3)).toBe(7);
    expect(g.size).toBe(1);
    expect(g.remove(1, 2, 3)).toBe(true);
    expect(g.remove(1, 2, 3)).toBe(false);
    expect(g.get(1, 2, 3)).toBeUndefined();
  });

  it("is 32 cells per side: x and z from -16 to 15, y from 0 to 31", () => {
    expect([MIN_XZ, MAX_XZ]).toEqual([-16, 15]);
    const g = new VoxelGrid();
    expect(g.set(-16, 0, 15, 0)).toBe(true);
    expect(g.set(15, 31, -16, 0)).toBe(true);
    for (const [x, y, z] of [[16, 0, 0], [-17, 0, 0], [0, -1, 0], [0, 32, 0], [0, 0, 16], [0.5, 0, 0]]) {
      expect(g.set(x, y, z, 0)).toBe(false);
    }
    expect(g.size).toBe(2);
  });

  it("lists every voxel with its colour", () => {
    const g = new VoxelGrid();
    g.set(-3, 0, 4, 1);
    g.set(0, 5, 0, 2);
    expect([...g.voxels()]).toEqual(
      expect.arrayContaining([
        { x: -3, y: 0, z: 4, color: 1 },
        { x: 0, y: 5, z: 0, color: 2 },
      ]),
    );
  });
});
