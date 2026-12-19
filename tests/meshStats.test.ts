import { describe, expect, it } from "vitest";
import { VoxelGrid } from "../src/core/grid";
import { meshGrid } from "../src/core/mesher";
import { describeChange, meshStats } from "../src/core/meshStats";

const statsOf = (g: VoxelGrid) => meshStats(g.size, meshGrid(g).length);

describe("meshStats", () => {
  it("compares the faces built with six per block", () => {
    expect(meshStats(6, 28)).toEqual({ blocks: 6, faces: 28, sixPerBlock: 36, hidden: 8, triangles: 56 });
    expect(meshStats(0, 0)).toEqual({ blocks: 0, faces: 0, sixPerBlock: 0, hidden: 0, triangles: 0 });
  });
});

describe("describeChange", () => {
  it("a lone block adds six faces", () => {
    const g = new VoxelGrid();
    const before = statsOf(g);
    g.set(0, 0, 0, 1);
    expect(describeChange(before, statsOf(g))).toBe("+1 block: +6 faces");
  });

  it("a block against another adds six but hides two (one from each)", () => {
    const g = new VoxelGrid();
    g.set(0, 0, 0, 1);
    const before = statsOf(g);
    g.set(1, 0, 0, 1);
    const after = statsOf(g);
    expect(after.faces - before.faces).toBe(4);
    expect(describeChange(before, after)).toBe("+1 block: +6 faces \u2212 2 hidden = +4");
  });

  it("a block dropped into a corner hides more", () => {
    const g = new VoxelGrid();
    g.set(0, 0, 0, 1);
    g.set(1, 0, 1, 1);
    const before = statsOf(g);
    g.set(1, 0, 0, 1); // touches both
    expect(describeChange(before, statsOf(g))).toBe("+1 block: +6 faces \u2212 4 hidden = +2");
  });

  it("removing a touching block uncovers its neighbour's face", () => {
    const g = new VoxelGrid();
    g.set(0, 0, 0, 1);
    g.set(1, 0, 0, 1);
    const before = statsOf(g);
    g.remove(1, 0, 0);
    expect(describeChange(before, statsOf(g))).toBe("\u22121 block: \u22126 faces + 2 uncovered = \u22124");
  });

  it("says nothing for a repaint", () => {
    expect(describeChange(meshStats(3, 14), meshStats(3, 14))).toBeNull();
  });
});
