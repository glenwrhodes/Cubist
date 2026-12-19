import { installApi } from "./api";
import type { Vec3 } from "./core/mesher";
import { placeCell, removeCell } from "./core/raycast";
import { starterGrid } from "./core/starter";
import { setGhost } from "./view/ghost";
import { attachPointerInput } from "./view/input";
import { pickAt } from "./view/picking";
import { mountScene } from "./view/scene";
import { refreshVoxelMesh } from "./view/voxelMesh";

const viewport = document.getElementById("viewport");
if (!viewport) throw new Error("Missing #viewport element");

const grid = starterGrid();
const view = mountScene(viewport, grid);

/** Palette index for new blocks. Fixed to orange until the palette arrives. */
const color = 1;

let pointer: { x: number; y: number } | null = null;
let preview: Vec3 | null = null;

const pick = (x: number, y: number) => pickAt(view.camera, view.canvas, grid, x, y);

// Re-aim the preview every frame, so it follows the camera as well as the pointer.
view.onFrame(() => {
  const hit = pointer ? pick(pointer.x, pointer.y) : null;
  preview = hit ? placeCell(grid, hit) : null;
  setGhost(view.ghost, preview, color);
});

attachPointerInput(view.canvas, {
  move: (x, y) => (pointer = { x, y }),
  leave: () => (pointer = null),
  click(button, x, y) {
    const hit = pick(x, y);
    if (!hit) return;
    let changed = false;
    if (button === 0) {
      const c = placeCell(grid, hit);
      changed = !!c && grid.set(c[0], c[1], c[2], color);
    } else if (button === 2) {
      const c = removeCell(hit);
      changed = !!c && grid.remove(c[0], c[1], c[2]);
    }
    if (changed) refreshVoxelMesh(view.voxelMesh, grid);
  },
});

installApi(grid, view, () => preview);
