import { installApi } from "./api";
import { applyClick, replaceAll, targetCells, type Tool } from "./core/edits";
import { CubistFileError, MAX_FILE_BYTES, parse, SAVE_NAME, serialize } from "./core/fileFormat";
import { History } from "./core/history";
import type { Vec3 } from "./core/mesher";
import { describeChange, meshStats, type MeshStats } from "./core/meshStats";
import { DEFAULT_COLOR } from "./core/palette";
import { starterGrid } from "./core/starter";
import { browserStore, loadAutosave, writeAutosave } from "./core/autosave";
import { VoxelGrid } from "./core/grid";
import { EXPORT_NAMES, exportObj } from "./core/objExport";
import { zipStore } from "./core/zip";
import { createOpenInput, downloadBytes, downloadText } from "./ui/files";
import { createMeshReadout } from "./ui/meshReadout";
import { attachShortcuts } from "./ui/shortcuts";
import { createToast } from "./ui/toast";
import { createToolbar } from "./ui/toolbar";
import { setGhost } from "./view/ghost";
import { attachPointerInput } from "./view/input";
import { setMeshView, updateMeshLines } from "./view/meshLines";
import { setMirrorPlane } from "./view/mirrorPlane";
import { pickAt } from "./view/picking";
import { mountScene } from "./view/scene";
import { refreshVoxelMesh } from "./view/voxelMesh";

const viewport = document.getElementById("viewport");
const uiRoot = document.getElementById("ui");
if (!viewport || !uiRoot) throw new Error("Missing #viewport or #ui element");

// The model from last time (autosaved in this browser), or the starter shape on a first visit.
const store = browserStore();
const restored = store ? loadAutosave(store) : null;
const grid = restored ?? starterGrid();
const view = mountScene(viewport, grid);

const state = { tool: "place" as Tool, color: DEFAULT_COLOR, meshView: false, mirror: false };

/** Face count straight from the built geometry: 6 indices (2 triangles) per face. */
const currentStats = (): MeshStats => meshStats(grid.size, view.voxelMesh.geometry.getIndex()!.count / 6);
let stats = currentStats();

const readout = createMeshReadout(uiRoot);
const history = new History();

const toolbar = createToolbar(uiRoot, state.tool, state.color, {
  onTool(tool) {
    state.tool = tool;
    toolbar.setTool(tool);
  },
  onColor(color) {
    state.color = color;
    toolbar.setColor(color);
  },
  onMeshToggle: () => toggleMeshView(),
  onMirrorToggle: () => toggleMirror(),
  onUndo: () => undo(),
  onRedo: () => redo(),
  onNew: () => newModel(),
  onOpen: () => openInput.pick(),
  onSave: () => save(),
  onExport: () => exportModel(),
});

const toast = createToast(uiRoot);
const blocks = (n: number) => `${n} ${n === 1 ? "block" : "blocks"}`;
if (restored) toast.show(`Restored your model (${blocks(restored.size)})`);

/** New: clears the model, as one edit, so Ctrl+Z brings the old one back. */
function newModel(): void {
  const changes = replaceAll(grid, new VoxelGrid());
  if (!changes.length) {
    toast.show("The model is already empty");
    return;
  }
  history.record(changes);
  afterGridChange();
  toast.show("New model (Ctrl+Z brings the old one back)");
}

let autosaveWarned = false;
/** Keeps the model in this browser so a refresh doesn't lose it. Warns once if the browser won't store it. */
function autosave(): void {
  if (store && writeAutosave(store, grid)) return;
  if (autosaveWarned) return;
  autosaveWarned = true;
  toast.show("Couldn't autosave: this browser's storage is full or turned off", "error");
}

/** Save: downloads the model as model.cubist. */
function save(): void {
  downloadText(SAVE_NAME, serialize(grid));
  toast.show(`Saved ${SAVE_NAME} (${blocks(grid.size)})`);
}

/** Export OBJ: downloads model.zip holding model.obj, model.mtl and the palette texture model.png. */
function exportModel(): void {
  if (grid.size === 0) {
    toast.show("Nothing to export: the model is empty", "error");
    return;
  }
  const out = exportObj(grid);
  downloadBytes(EXPORT_NAMES.zip, zipStore([
    { name: EXPORT_NAMES.obj, data: out.obj },
    { name: EXPORT_NAMES.mtl, data: out.mtl },
    { name: EXPORT_NAMES.png, data: out.png },
  ]));
  toast.show(`Exported ${EXPORT_NAMES.zip} (${out.faces} faces, ${out.triangles} triangles)`);
}

/**
 * Open: replaces the model with the file's blocks as one edit, so Ctrl+Z
 * brings the old model back. A file that can't be read leaves the model alone.
 */
const openInput = createOpenInput(uiRoot, async (file) => {
  let next;
  try {
    if (file.size > MAX_FILE_BYTES) throw new CubistFileError("it's far too big for a Cubist file");
    next = parse(await file.text());
  } catch (e) {
    const reason = e instanceof CubistFileError ? e.message : "it couldn't be read";
    toast.show(`Couldn't open ${file.name}: ${reason}`, "error");
    return;
  }
  const changes = replaceAll(grid, next);
  history.record(changes);
  afterGridChange();
  toast.show(`Opened ${file.name} (${blocks(grid.size)})`);
});

function toggleMeshView(): void {
  state.meshView = !state.meshView;
  setMeshView(view.meshLines, view.voxelMesh, state.meshView);
  toolbar.setMeshView(state.meshView);
  readout.setVisible(state.meshView);
  readout.update(stats, null);
}

/** Mirror mode: shows the plane at x = 0, and every edit also acts on the reflected cell. */
function toggleMirror(): void {
  state.mirror = !state.mirror;
  setMirrorPlane(view.mirrorPlane, state.mirror);
  toolbar.setMirror(state.mirror);
}

/** Bumped on every change to the grid, so the preview knows to look again. */
let gridVersion = 0;

/** Everything that follows a change to the grid: an edit, an undo, a redo, Open or New. */
function afterGridChange(): void {
  gridVersion++;
  autosave();
  refreshVoxelMesh(view.voxelMesh, grid);
  const before = stats;
  stats = currentStats();
  readout.update(stats, describeChange(before, stats));
  if (state.meshView) updateMeshLines(view.meshLines, view.voxelMesh.geometry);
  toolbar.setHistory(history.undoDepth, history.redoDepth);
}

function undo(): void {
  if (history.undo(grid)) afterGridChange();
}

function redo(): void {
  if (history.redo(grid)) afterGridChange();
}

attachShortcuts({ undo, redo, mesh: toggleMeshView, mirror: toggleMirror, save, open: () => openInput.pick() });

let pointer: { x: number; y: number } | null = null;
/** The cells the preview shows: the target first, then its mirror copy (or a whole Fill region). */
let previews: Vec3[] = [];
/** What `previews` was worked out from, so a Fill region is only regrown when something changes. */
let previewKey = "";

const pick = (x: number, y: number) => pickAt(view.camera, view.canvas, grid, x, y);

// Re-aim the preview every frame, so it follows the camera as well as the pointer.
view.onFrame(() => {
  const hit = pointer ? pick(pointer.x, pointer.y) : null;
  const key = hit
    ? [state.tool, state.mirror, gridVersion, hit.kind, hit.cell, hit.kind === "voxel" ? hit.normal : ""].join("|")
    : "";
  if (key !== previewKey) {
    previewKey = key;
    previews = hit ? targetCells(grid, state.tool, hit, state.mirror) : [];
  }
  // Paint and Fill act on blocks, so their preview wraps the block instead of sitting in an empty cell.
  setGhost(view.ghost, previews, state.color, state.tool !== "place");
});

attachPointerInput(view.canvas, {
  move: (x, y) => (pointer = { x, y }),
  leave: () => (pointer = null),
  click(button, x, y) {
    const hit = pick(x, y);
    if (!hit) return;
    const changes = applyClick(grid, state.tool, button, hit, state.color, state.mirror);
    if (!changes.length) return;
    history.record(changes);
    afterGridChange();
  },
});

installApi({
  grid, view, toolbar, toast, state, history,
  restoredFromAutosave: restored !== null,
  getPreviews: () => previews,
  getStats: () => stats,
});
