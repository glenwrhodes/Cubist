import { describe, expect, it } from "vitest";
import { applyClick, type Change, type Tool } from "../src/core/edits";
import { VoxelGrid } from "../src/core/grid";
import { History } from "../src/core/history";
import type { Hit } from "../src/core/raycast";

const floor = (x: number, z: number): Hit => ({ kind: "floor", cell: [x, 0, z] });
const top = (x: number, y: number, z: number): Hit => ({ kind: "voxel", cell: [x, y, z], normal: [0, 1, 0] });

/** Applies a click and records it, like the app does. */
function edit(g: VoxelGrid, h: History, tool: Tool, button: number, hit: Hit, color: number, mirror = false) {
  h.record(applyClick(g, tool, button, hit, color, mirror));
}

const snapshot = (g: VoxelGrid) => [...g.voxels()].sort((a, b) => a.x - b.x || a.y - b.y || a.z - b.z);

describe("History", () => {
  it("undoes and redoes a mirrored click (both blocks) in one step", () => {
    const g = new VoxelGrid();
    const h = new History();
    edit(g, h, "place", 0, floor(-4, 3), 2, true);
    expect([g.get(-4, 0, 3), g.get(3, 0, 3)]).toEqual([2, 2]);
    expect(h.undoDepth).toBe(1);
    h.undo(g);
    expect(g.size).toBe(0);
    h.redo(g);
    expect([g.get(-4, 0, 3), g.get(3, 0, 3)]).toEqual([2, 2]);

    // A mirrored repaint undoes back to each block's own old colour.
    g.set(3, 0, 3, 5);
    edit(g, h, "paint", 0, top(-4, 0, 3), 9, true);
    expect([g.get(-4, 0, 3), g.get(3, 0, 3)]).toEqual([9, 9]);
    h.undo(g);
    expect([g.get(-4, 0, 3), g.get(3, 0, 3)]).toEqual([2, 5]);
  });

  it("undoes three placed blocks one by one, then redoes them", () => {
    const g = new VoxelGrid();
    const h = new History();
    edit(g, h, "place", 0, floor(0, 0), 1);
    edit(g, h, "place", 0, top(0, 0, 0), 2);
    edit(g, h, "place", 0, top(0, 1, 0), 3);
    const built = snapshot(g);
    expect(h.undoDepth).toBe(3);

    for (const size of [2, 1, 0]) {
      expect(h.undo(g)).not.toBeNull();
      expect(g.size).toBe(size);
    }
    expect(h.undo(g)).toBeNull(); // nothing left
    expect([h.undoDepth, h.redoDepth]).toEqual([0, 3]);

    for (const size of [1, 2, 3]) {
      h.redo(g);
      expect(g.size).toBe(size);
    }
    expect(h.redo(g)).toBeNull();
    expect(snapshot(g)).toEqual(built);
  });

  it("undoes a repaint back to the old colour, and a removal back to the old block", () => {
    const g = new VoxelGrid();
    const h = new History();
    edit(g, h, "place", 0, floor(0, 0), 4);
    edit(g, h, "paint", 0, top(0, 0, 0), 9);
    expect(g.get(0, 0, 0)).toBe(9);
    h.undo(g);
    expect(g.get(0, 0, 0)).toBe(4);
    h.redo(g);
    expect(g.get(0, 0, 0)).toBe(9);

    edit(g, h, "place", 2, top(0, 0, 0), 0); // right-click removes
    expect(g.size).toBe(0);
    h.undo(g);
    expect(g.get(0, 0, 0)).toBe(9);
  });

  it("a new edit after undoing clears the redo stack", () => {
    const g = new VoxelGrid();
    const h = new History();
    edit(g, h, "place", 0, floor(0, 0), 1);
    edit(g, h, "place", 0, floor(2, 0), 1);
    h.undo(g);
    expect(h.redoDepth).toBe(1);
    edit(g, h, "place", 0, floor(5, 5), 1);
    expect(h.redoDepth).toBe(0);
    expect(h.redo(g)).toBeNull();
    expect(g.has(2, 0, 0)).toBe(false);
  });

  it("ignores edits that changed nothing", () => {
    const g = new VoxelGrid();
    const h = new History();
    edit(g, h, "paint", 0, floor(0, 0), 1); // painting the floor does nothing
    expect(h.undoDepth).toBe(0);
  });

  it("undoes a multi-cell edit in one step, in reverse order", () => {
    const g = new VoxelGrid();
    const h = new History();
    // The same cell changed twice in one edit: undo must end at the first 'before'.
    const changes: Change[] = [
      { cell: [0, 0, 0], before: undefined, after: 1 },
      { cell: [1, 0, 0], before: undefined, after: 1 },
      { cell: [0, 0, 0], before: 1, after: 2 },
    ];
    for (const c of changes) g.set(c.cell[0], c.cell[1], c.cell[2], c.after!);
    h.record(changes);
    h.undo(g);
    expect(g.size).toBe(0);
    h.redo(g);
    expect(g.get(0, 0, 0)).toBe(2);
    expect(g.get(1, 0, 0)).toBe(1);
  });

  it("keeps only the most recent edits beyond its limit", () => {
    const g = new VoxelGrid();
    const h = new History(3);
    for (let x = 0; x < 5; x++) edit(g, h, "place", 0, floor(x, 0), 1);
    expect(h.undoDepth).toBe(3);
    while (h.undo(g));
    expect(g.size).toBe(2); // the two oldest can't be undone
  });
});
