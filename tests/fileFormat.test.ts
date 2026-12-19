import { describe, expect, it } from "vitest";
import { replaceAll } from "../src/core/edits";
import { CubistFileError, FILE_VERSION, parse, serialize } from "../src/core/fileFormat";
import { VoxelGrid } from "../src/core/grid";
import { History } from "../src/core/history";
import { starterGrid } from "../src/core/starter";

const list = (g: VoxelGrid) => [...g.voxels()].map((v) => [v.x, v.y, v.z, v.color].join(",")).sort();
const file = (body: object) => JSON.stringify({ format: "cubist", version: 1, ...body });
const reason = (text: string) => {
  try {
    parse(text);
  } catch (e) {
    expect(e).toBeInstanceOf(CubistFileError);
    return (e as Error).message;
  }
  throw new Error("expected parse to fail");
};

describe("serialize / parse", () => {
  it("round-trips a model, edge cells and every colour included", () => {
    const g = starterGrid();
    g.set(-16, 31, -16, 15);
    g.set(15, 0, 15, 12);
    const back = parse(serialize(g));
    expect(list(back)).toEqual(list(g));
  });

  it("writes readable JSON: format, version, size, palette, one block per line", () => {
    const g = new VoxelGrid();
    g.set(1, 0, 0, 2);
    g.set(0, 0, 0, 7);
    const text = serialize(g);
    const data = JSON.parse(text);
    expect(data.format).toBe("cubist");
    expect(data.version).toBe(FILE_VERSION);
    expect(data.size).toBe(32);
    expect(data.palette).toHaveLength(16);
    expect(data.palette[0]).toBe("#e8433f");
    expect(data.voxels).toEqual([[0, 0, 0, 7], [1, 0, 0, 2]]); // sorted
    expect(text).toContain("\n    [0, 0, 0, 7],\n    [1, 0, 0, 2]\n");
  });

  it("round-trips an empty model", () => {
    expect(parse(serialize(new VoxelGrid())).size).toBe(0);
  });

  it("explains broken files in a few words", () => {
    expect(reason("hello")).toBe("it isn't a Cubist file");
    expect(reason(JSON.stringify({ voxels: [] }))).toBe("it isn't a Cubist file");
    expect(reason("[1, 2, 3]")).toBe("it isn't a Cubist file");
    expect(reason(JSON.stringify({ format: "cubist", voxels: [] }))).toBe("the file has no valid version");
    expect(reason(file({ version: 2, voxels: [] }))).toBe("it was saved by a newer Cubist (file version 2)");
    expect(reason(file({}))).toBe("the file has no block list");
    expect(reason(file({ voxels: [[0, 0, 0]] }))).toBe("block 1 isn't four whole numbers");
    expect(reason(file({ voxels: [[0, 0, 0, 1], [0.5, 0, 0, 1]] }))).toBe("block 2 isn't four whole numbers");
    expect(reason(file({ voxels: [[0, 0, 0, 16]] }))).toBe("block 1 has no colour 16");
    expect(reason(file({ voxels: [[16, 0, 0, 1]] }))).toBe("block 1 (16, 0, 0) is outside the grid");
    expect(reason(file({ voxels: [[0, -1, 0, 1]] }))).toBe("block 1 (0, -1, 0) is outside the grid");
  });
});

describe("replaceAll (Open)", () => {
  it("makes the grid match the file and undoes in one step", () => {
    const g = starterGrid();
    const before = list(g);
    const next = new VoxelGrid();
    next.set(0, 0, 0, 9); // same cell as the starter's red block, new colour
    next.set(5, 5, 5, 3); // a new cell
    const h = new History();
    h.record(replaceAll(g, next));
    expect(list(g)).toEqual(list(next));
    expect(h.undoDepth).toBe(1);
    h.undo(g);
    expect(list(g)).toEqual(before);
    h.redo(g);
    expect(list(g)).toEqual(list(next));
  });

  it("changes nothing when the file matches the model", () => {
    const g = starterGrid();
    expect(replaceAll(g, starterGrid())).toEqual([]);
  });
});
