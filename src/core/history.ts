import type { Change } from "./edits";
import type { VoxelGrid } from "./grid";

/** How many edits are kept for undo. */
export const HISTORY_LIMIT = 500;

/**
 * Undo/redo built on the diffs that edits return. Each entry is one user edit
 * (a list of cell changes, so a future multi-cell edit undoes in one step).
 */
export class History {
  private undoStack: Change[][] = [];
  private redoStack: Change[][] = [];

  constructor(private readonly limit = HISTORY_LIMIT) {}

  get undoDepth(): number {
    return this.undoStack.length;
  }

  get redoDepth(): number {
    return this.redoStack.length;
  }

  /** Records an edit that has already been applied. A new edit clears the redo stack. */
  record(changes: Change[]): void {
    if (!changes.length) return;
    this.undoStack.push(changes);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  /** Reverts the last edit. Returns its changes, or null if there was nothing to undo. */
  undo(grid: VoxelGrid): Change[] | null {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    for (let i = entry.length - 1; i >= 0; i--) write(grid, entry[i], "before");
    this.redoStack.push(entry);
    return entry;
  }

  /** Re-applies the last undone edit. Returns its changes, or null if there was nothing to redo. */
  redo(grid: VoxelGrid): Change[] | null {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    for (const change of entry) write(grid, change, "after");
    this.undoStack.push(entry);
    return entry;
  }
}

function write(grid: VoxelGrid, change: Change, side: "before" | "after"): void {
  const [x, y, z] = change.cell;
  const value = change[side];
  if (value === undefined) grid.remove(x, y, z);
  else grid.set(x, y, z, value);
}
