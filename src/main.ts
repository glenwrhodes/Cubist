import { installApi } from "./api";
import { applyClick, targetCell, type Tool } from "./core/edits";
import type { Vec3 } from "./core/mesher";
import { DEFAULT_COLOR } from "./core/palette";
import { starterGrid } from "./core/starter";
import { createToolbar } from "./ui/toolbar";
import { setGhost } from "./view/ghost";
import { attachPointerInput } from "./view/input";
import { pickAt } from "./view/picking";
import { mountScene } from "./view/scene";
import { refreshVoxelMesh } from "./view/voxelMesh";

const viewport = document.getElementById("viewport");
const uiRoot = document.getElementById("ui");
if (!viewport || !uiRoot) throw new Error("Missing #viewport or #ui element");

const grid = starterGrid();
const view = mountScene(viewport, grid);

const state = { tool: "place" as Tool, color: DEFAULT_COLOR };

const toolbar = createToolbar(uiRoot, state.tool, state.color, {
  onTool(tool) {
    state.tool = tool;
    toolbar.setTool(tool);
  },
  onColor(color) {
    state.color = color;
    toolbar.setColor(color);
  },
});

let pointer: { x: number; y: number } | null = null;
let preview: Vec3 | null = null;

const pick = (x: number, y: number) => pickAt(view.camera, view.canvas, grid, x, y);

// Re-aim the preview every frame, so it follows the camera as well as the pointer.
view.onFrame(() => {
  const hit = pointer ? pick(pointer.x, pointer.y) : null;
  preview = hit ? targetCell(grid, state.tool, hit) : null;
  setGhost(view.ghost, preview, state.color, state.tool === "paint");
});

attachPointerInput(view.canvas, {
  move: (x, y) => (pointer = { x, y }),
  leave: () => (pointer = null),
  click(button, x, y) {
    const hit = pick(x, y);
    if (!hit) return;
    const changes = applyClick(grid, state.tool, button, hit, state.color);
    if (changes.length) refreshVoxelMesh(view.voxelMesh, grid);
  },
});

installApi({ grid, view, toolbar, state, getPreview: () => preview });
