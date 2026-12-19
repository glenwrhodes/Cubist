/** Cells per side. X and Z run from -16 to 15 (centred on the origin), Y from 0 to 31. */
export const GRID_SIZE = 32;
export const MIN_XZ = -GRID_SIZE / 2;
export const MAX_XZ = GRID_SIZE / 2 - 1;

export interface Voxel {
  x: number;
  y: number;
  z: number;
  /** Palette index. */
  color: number;
}

const key = (x: number, y: number, z: number) => `${x},${y},${z}`;

/** Sparse voxel grid: only filled cells are stored. Cell (x, y, z) spans [x, x+1] in each axis. */
export class VoxelGrid {
  private cells = new Map<string, number>();

  static inBounds(x: number, y: number, z: number): boolean {
    return (
      Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z) &&
      x >= MIN_XZ && x <= MAX_XZ &&
      z >= MIN_XZ && z <= MAX_XZ &&
      y >= 0 && y < GRID_SIZE
    );
  }

  /** Palette index at a cell, or undefined if empty (or out of bounds). */
  get(x: number, y: number, z: number): number | undefined {
    return this.cells.get(key(x, y, z));
  }

  has(x: number, y: number, z: number): boolean {
    return this.cells.has(key(x, y, z));
  }

  /** Fills a cell. Returns false (and does nothing) if the cell is out of bounds. */
  set(x: number, y: number, z: number, color: number): boolean {
    if (!VoxelGrid.inBounds(x, y, z)) return false;
    this.cells.set(key(x, y, z), color);
    return true;
  }

  /** Empties a cell. Returns true if something was removed. */
  remove(x: number, y: number, z: number): boolean {
    return this.cells.delete(key(x, y, z));
  }

  get size(): number {
    return this.cells.size;
  }

  *voxels(): IterableIterator<Voxel> {
    for (const [k, color] of this.cells) {
      const [x, y, z] = k.split(",").map(Number);
      yield { x, y, z, color };
    }
  }
}
