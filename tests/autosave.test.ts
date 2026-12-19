import { describe, expect, it } from "vitest";
import { AUTOSAVE_KEY, loadAutosave, writeAutosave, type KeyValueStore } from "../src/core/autosave";
import { VoxelGrid } from "../src/core/grid";
import { starterGrid } from "../src/core/starter";

const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const list = (g: VoxelGrid) => [...g.voxels()].map((v) => [v.x, v.y, v.z, v.color].join(",")).sort();

describe("autosave", () => {
  it("keeps the model between visits, as a normal .cubist file", () => {
    const store = memoryStore();
    const g = starterGrid();
    g.set(-5, 3, 2, 9);
    expect(writeAutosave(store, g)).toBe(true);
    expect(JSON.parse(store.data.get(AUTOSAVE_KEY)!).format).toBe("cubist");
    expect(list(loadAutosave(store)!)).toEqual(list(g));
  });

  it("a first visit has nothing to restore", () => {
    expect(loadAutosave(memoryStore())).toBeNull();
  });

  it("restores an empty model as empty (after New), not as the starter shape", () => {
    const store = memoryStore();
    writeAutosave(store, new VoxelGrid());
    expect(loadAutosave(store)!.size).toBe(0);
  });

  it("ignores a damaged entry instead of failing", () => {
    const store = memoryStore();
    store.setItem(AUTOSAVE_KEY, "{ not json");
    expect(loadAutosave(store)).toBeNull();
  });

  it("reports when the browser refuses to store it (full or turned off)", () => {
    const full: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("quota", "QuotaExceededError");
      },
    };
    expect(writeAutosave(full, starterGrid())).toBe(false);
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new DOMException("denied", "SecurityError");
      },
      setItem: () => {},
    };
    expect(loadAutosave(blocked)).toBeNull();
  });
});
