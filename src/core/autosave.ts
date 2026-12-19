import { parse, serialize } from "./fileFormat";
import type { VoxelGrid } from "./grid";

/** Where the model is kept between visits. It holds a normal .cubist file. */
export const AUTOSAVE_KEY = "cubist.autosave";

/** The part of Web Storage autosave uses: localStorage in the app, a Map in the tests. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * The model saved last time, or null if there isn't one (first visit) or it
 * can't be read. A damaged entry is left alone; the next edit overwrites it.
 */
export function loadAutosave(store: KeyValueStore): VoxelGrid | null {
  try {
    const text = store.getItem(AUTOSAVE_KEY);
    return text === null ? null : parse(text);
  } catch {
    return null;
  }
}

/** Saves the model. Returns false if the browser refused (storage full or turned off). */
export function writeAutosave(store: KeyValueStore, grid: VoxelGrid): boolean {
  try {
    store.setItem(AUTOSAVE_KEY, serialize(grid));
    return true;
  } catch {
    return false;
  }
}

/** The page's localStorage, or null where the browser blocks it (reading it can throw). */
export function browserStore(): KeyValueStore | null {
  try {
    const s = window.localStorage;
    s.getItem(AUTOSAVE_KEY);
    return s;
  } catch {
    return null;
  }
}
