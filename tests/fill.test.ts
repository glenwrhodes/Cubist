import { describe, expect, it } from "vitest";
import { applyClick, targetCells } from "../src/core/edits";
import { fill, fillCells, fillRegion } from "../src/core/fill";
import { VoxelGrid } from "../src/core/grid";
import { History } from "../src/core/history";
import type { Vec3 } from "../src/core/mesher";
import type { Hit } from "../src/core/raycast";

const YELLOW = 2, BLUE = 7, PINK = 9;
const sorted = (cells: Vec3[]) => cells.map((c) => c.join(",")).sort();
const topOf = (x: number, y: number, z: number): Hit => ({ kind: "voxel", cell: [x, y, z], normal: [0, 1, 0] });

/** A 3-wide, 2-high yellow wall at x = -6…-4, z = 5, with a blue block on its left end. */
function wall(): VoxelGrid {
  const g = new VoxelGrid();
  for (let x = -6; x <= -4; x++) for (let y = 0; y < 2; y++) g.set(x, y, 5, YELLOW);
  g.set(-6, 2, 5, BLUE);
  return g;
}

describe("fillRegion", () => {
  it("is the clicked block and every same-colour block joined to it by faces", () => {
    const g = wall();
    expect(fillRegion(g, [-5, 0, 5])).toHaveLength(6);
    expect(fillRegion(g, [-6, 2, 5])).toEqual([[-6, 2, 5]]); // the blue block stands alone
  });

  it("doesn't jump across edges, corners, gaps or other colours", () => {
    const g = wall();
    g.set(-3, 2, 5, YELLOW); // touches the wall only at an edge (diagonal)
    g.set(-2, 0, 5, YELLOW); // one cell gap
    g.set(-6, 3, 5, YELLOW); // on top of the blue block
    expect(sorted(fillRegion(g, [-5, 0, 5]))).toEqual(sorted(fillRegion(wall(), [-5, 0, 5])));
  });

  it("is empty when there's no block", () => {
    expect(fillRegion(wall(), [0, 0, 0])).toEqual([]);
  });
});

describe("fill", () => {
  it("recolours the whole region as one list of changes, leaving other blocks alone", () => {
    const g = wall();
    const changes = fill(g, [[-4, 1, 5]], PINK);
    expect(changes).toHaveLength(6);
    expect(changes.every((c) => c.before === YELLOW && c.after === PINK)).toBe(true);
    for (let x = -6; x <= -4; x++) for (let y = 0; y < 2; y++) expect(g.get(x, y, 5)).toBe(PINK);
    expect(g.get(-6, 2, 5)).toBe(BLUE);
    expect(g.size).toBe(7);
  });

  it("does nothing when the region is already that colour", () => {
    const g = wall();
    expect(fill(g, [[-5, 0, 5]], YELLOW)).toEqual([]);
  });

  it("fills a separate region per start, and a region two starts share only once", () => {
    const g = wall();
    for (let x = 3; x <= 5; x++) g.set(x, 0, 5, YELLOW); // the other side of the plane
    expect(fill(g, [[-5, 0, 5], [4, 0, 5]], PINK)).toHaveLength(9);

    // A bar across the plane: both starts land in it, each block changes once.
    const bar = new VoxelGrid();
    for (let x = -2; x <= 1; x++) bar.set(x, 0, 0, YELLOW);
    expect(fill(bar, [[-2, 0, 0], [1, 0, 0]], PINK)).toHaveLength(4);
  });
});

describe("fillCells and the Fill preview", () => {
  it("lists every block the fill covers, the hovered block first", () => {
    const g = wall();
    const cells = fillCells(g, [[-5, 1, 5]]);
    expect(cells[0]).toEqual([-5, 1, 5]);
    expect(sorted(cells)).toEqual(sorted(fillRegion(g, [-5, 0, 5])));
    expect(fillCells(g, [[-6, 2, 5]])).toEqual([[-6, 2, 5]]); // a lone block: just itself
  });

  it("with Mirror, covers both sides; a region on the plane is listed once", () => {
    const g = wall();
    for (let x = 3; x <= 5; x++) for (let y = 0; y < 2; y++) g.set(x, y, 5, YELLOW);
    expect(targetCells(g, "fill", topOf(-5, 1, 5), true)).toHaveLength(12);
    expect(targetCells(g, "fill", topOf(-5, 1, 5), false)).toHaveLength(6);
    const bar = new VoxelGrid();
    for (let x = -2; x <= 1; x++) bar.set(x, 0, 0, YELLOW);
    expect(targetCells(bar, "fill", topOf(-2, 0, 0), true)).toHaveLength(4);
  });

  it("is exactly the set of blocks a click then recolours", () => {
    const g = wall();
    for (let x = 3; x <= 5; x++) g.set(x, 0, 5, YELLOW);
    const shown = targetCells(g, "fill", topOf(-4, 1, 5), true);
    const changed = applyClick(g, "fill", 0, topOf(-4, 1, 5), PINK, true).map((c) => c.cell);
    expect(sorted(changed)).toEqual(sorted(shown));
  });

  it("shows nothing over the floor", () => {
    expect(targetCells(wall(), "fill", { kind: "floor", cell: [0, 0, 0] }, true)).toEqual([]);
  });
});

describe("Fill tool clicks", () => {
  it("left-click fills from the clicked block; floor clicks do nothing", () => {
    const g = wall();
    expect(applyClick(g, "fill", 0, topOf(-6, 1, 5), PINK)).toHaveLength(6);
    expect(applyClick(g, "fill", 0, { kind: "floor", cell: [0, 0, 0] }, PINK)).toEqual([]);
  });

  it("with Mirror, also fills the region grown from the mirrored block", () => {
    const g = wall();
    for (let x = 3; x <= 5; x++) for (let y = 0; y < 2; y++) g.set(x, y, 5, YELLOW);
    // Mirror block of (-5, 1, 5) is (4, 1, 5), in the right-hand wall.
    expect(applyClick(g, "fill", 0, topOf(-5, 1, 5), PINK, true)).toHaveLength(12);
    expect(g.get(4, 0, 5)).toBe(PINK);
    // No block in the mirror cell: only one side is filled.
    const lone = wall();
    expect(applyClick(lone, "fill", 0, topOf(-5, 1, 5), PINK, true)).toHaveLength(6);
  });

  it("right-click still removes the block (and its mirror) with Fill selected", () => {
    const g = wall();
    expect(applyClick(g, "fill", 2, topOf(-6, 2, 5), PINK)).toEqual([{ cell: [-6, 2, 5], before: BLUE, after: undefined }]);
  });

  it("a fill undoes in one step, back to each block's own colour", () => {
    const g = wall();
    const h = new History();
    h.record(applyClick(g, "fill", 0, topOf(-6, 1, 5), BLUE));
    expect(h.undoDepth).toBe(1);
    // Now blue: the wall joins the blue block on top, so the next fill takes all seven.
    h.record(applyClick(g, "fill", 0, topOf(-6, 2, 5), PINK));
    expect(g.get(-6, 2, 5)).toBe(PINK);
    h.undo(g);
    expect(g.get(-6, 2, 5)).toBe(BLUE);
    expect(g.get(-5, 0, 5)).toBe(BLUE);
    h.undo(g);
    expect(g.get(-5, 0, 5)).toBe(YELLOW);
    expect(g.get(-6, 2, 5)).toBe(BLUE);
  });
});
