import { VoxelGrid } from "./grid";

/** A small hard-coded shape to show on load: a T of four blocks, one stacked, one apart. */
export function starterGrid(): VoxelGrid {
  const grid = new VoxelGrid();
  grid.set(0, 0, 0, 0); // red
  grid.set(1, 0, 0, 2); // yellow, touching red
  grid.set(0, 0, 1, 7); // blue, touching red
  grid.set(-1, 0, 0, 4); // green, touching red
  grid.set(1, 1, 0, 1); // orange, stacked on yellow
  grid.set(3, 0, 2, 8); // purple, on its own
  return grid;
}
