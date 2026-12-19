import { TOOLS, type Tool } from "./core/edits";
import type { VoxelGrid } from "./core/grid";
import { FACE_NORMALS, type Face, type Vec3 } from "./core/mesher";
import type { MeshStats } from "./core/meshStats";
import { PALETTE } from "./core/palette";
import type { Hit } from "./core/raycast";
import { OPEN_INPUT_SELECTOR } from "./ui/files";
import type { Toast } from "./ui/toast";
import type { Toolbar } from "./ui/toolbar";
import { pickAt, projectToClient } from "./view/picking";
import type { Viewport } from "./view/scene";

type Point = { x: number; y: number };

/**
 * Read-only hooks on `window.cubist`, so scripted (headless) takes can aim the
 * real mouse and check results. Nothing here changes the model or the UI.
 */
export interface CubistApi {
  readonly voxelCount: number;
  /** Palette index at a cell, or undefined if empty. */
  getVoxel(x: number, y: number, z: number): number | undefined;
  /** The cell the (first) preview cube is showing, or null when hidden. */
  readonly preview: Vec3 | null;
  /**
   * Every cell the preview shows: the target first, then its mirror copy when
   * Mirror is on and the copy would change something. Empty when hidden.
   */
  readonly previews: Vec3[];
  /** The selected tool: "place", "paint" or "fill". */
  readonly tool: Tool;
  /** The selected palette index (0–15). */
  readonly color: number;
  /**
   * Client (x, y) of a point where a click lands on one face of the block at
   * (x, y, z): the face's centre when that's clickable, otherwise the nearest
   * clickable point on the face (when the centre is behind another block or
   * under a panel). Null if the block doesn't exist or no part of the face can
   * be clicked (off screen, facing away from the camera, or fully hidden).
   */
  faceScreenPos(x: number, y: number, z: number, face: Face): Point | null;
  /** Same as faceScreenPos, for empty floor cell (x, z). */
  floorScreenPos(x: number, z: number): Point | null;
  /** Client (x, y) of the centre of palette swatch `color`. */
  swatchScreenPos(color: number): Point;
  /** Client (x, y) of the centre of a tool button ("place", "paint" or "fill"). */
  toolScreenPos(tool: Tool): Point;
  /** Whether the mesh view (triangle lines and read-out) is on. */
  readonly meshView: boolean;
  /** The read-out's numbers (kept up to date whether or not the mesh view is on). */
  readonly meshStats: MeshStats;
  /** Client (x, y) of the centre of the Mesh toggle button. */
  meshToggleScreenPos(): Point;
  /** Whether mirror mode is on: the plane at x = 0 shows, and edits also act on the reflected cell (x → -1 - x). */
  readonly mirror: boolean;
  /** Client (x, y) of the centre of the Mirror toggle button. */
  mirrorToggleScreenPos(): Point;
  /** How many edits can be undone. */
  readonly undoDepth: number;
  /** How many undone edits can be redone. */
  readonly redoDepth: number;
  /** Client (x, y) of the centre of the Undo button (it's disabled when undoDepth is 0). */
  undoScreenPos(): Point;
  /** Client (x, y) of the centre of the Redo button (it's disabled when redoDepth is 0). */
  redoScreenPos(): Point;
  /** Every block as [x, y, z, colour], sorted by y, then z, then x (the order a saved file lists them). */
  voxels(): [number, number, number, number][];
  /** Client (x, y) of the centre of the Save button (it downloads model.cubist). */
  saveScreenPos(): Point;
  /** Client (x, y) of the centre of the New button (it empties the model, as one undoable edit). */
  newScreenPos(): Point;
  /**
   * Whether this page started from the autosaved model (the model is kept in
   * this browser's localStorage after every change) rather than the starter shape.
   */
  readonly restoredFromAutosave: boolean;
  /** Client (x, y) of the centre of the Export (OBJ) button (it downloads model.zip with model.obj, model.mtl and the palette texture model.png). */
  exportScreenPos(): Point;
  /**
   * Client (x, y) of the centre of the Open button. Clicking it (or Ctrl+O)
   * shows the system file picker; in Playwright, catch it with
   * `page.waitForEvent("filechooser")` and `chooser.setFiles(path)`. Add a
   * lasting `page.on("filechooser", ...)` listener first: Playwright only
   * intercepts the picker while someone listens, and a picker that appears
   * while it's switching that back on is lost (headless Chrome cancels it).
   */
  openScreenPos(): Point;
  /**
   * CSS selector of the hidden file input Open reads from. Setting a file on
   * it (Playwright: `page.setInputFiles(selector, path)`) opens that file just
   * as picking it would, with no system file picker.
   */
  readonly openInputSelector: string;
  /** The short message showing now ("Saved model.cubist (14 blocks)", or why a file couldn't open), or null. */
  readonly message: string | null;
  /** Whether the message showing now is an error. */
  readonly messageIsError: boolean;
}

declare global {
  interface Window {
    cubist: CubistApi;
  }
}

export interface ApiDeps {
  grid: VoxelGrid;
  view: Viewport;
  toolbar: Toolbar;
  toast: Toast;
  restoredFromAutosave: boolean;
  state: { readonly tool: Tool; readonly color: number; readonly meshView: boolean; readonly mirror: boolean };
  history: { readonly undoDepth: number; readonly redoDepth: number };
  getPreviews: () => readonly Vec3[];
  getStats: () => MeshStats;
}

const centreOf = (el: HTMLElement): Point => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

const same = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** Offsets across a face (-0.4 … 0.4 on each axis), nearest the centre first. */
const SAMPLES: [number, number][] = (() => {
  const steps = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => i / 10);
  const pts = steps.flatMap((a) => steps.map((b): [number, number] => [a, b]));
  return pts.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
})();

export function installApi({ grid, view, toolbar, toast, restoredFromAutosave, state, history, getPreviews, getStats }: ApiDeps): void {
  /**
   * Projects a world point, then checks a click there would hit what's
   * expected: the canvas (not a panel), and `expect` according to the picker.
   */
  const clickable = (p: Vec3, expect: (hit: Hit) => boolean): Point | null => {
    const s = projectToClient(view.camera, view.canvas, p);
    if (!s || document.elementFromPoint(s.x, s.y) !== view.canvas) return null;
    const hit = pickAt(view.camera, view.canvas, grid, s.x, s.y);
    return hit && expect(hit) ? s : null;
  };

  /** First clickable point on the square around `centre` that's flat across `axis`, centre first. */
  const firstClickable = (centre: Vec3, axis: number, expect: (hit: Hit) => boolean): Point | null => {
    const [a, b] = [0, 1, 2].filter((i) => i !== axis);
    for (const [da, db] of SAMPLES) {
      const p: [number, number, number] = [centre[0], centre[1], centre[2]];
      p[a] += da;
      p[b] += db;
      const s = clickable(p, expect);
      if (s) return s;
    }
    return null;
  };

  const api: CubistApi = {
    get voxelCount() {
      return grid.size;
    },
    getVoxel: (x, y, z) => grid.get(x, y, z),
    get preview() {
      return getPreviews()[0] ?? null;
    },
    get previews() {
      return getPreviews().map((c): Vec3 => [c[0], c[1], c[2]]);
    },
    get tool() {
      return state.tool;
    },
    get color() {
      return state.color;
    },
    faceScreenPos(x, y, z, face) {
      const n = FACE_NORMALS[face];
      if (!n) throw new Error(`Unknown face "${face}" (use +x, -x, +y, -y, +z or -z)`);
      if (!grid.has(x, y, z)) return null;
      return firstClickable(
        [x + 0.5 + n[0] / 2, y + 0.5 + n[1] / 2, z + 0.5 + n[2] / 2],
        n.findIndex((v) => v !== 0),
        (h) => h.kind === "voxel" && same(h.cell, [x, y, z]) && same(h.normal, n),
      );
    },
    floorScreenPos: (x, z) =>
      firstClickable([x + 0.5, 0, z + 0.5], 1, (h) => h.kind === "floor" && same(h.cell, [x, 0, z])),
    swatchScreenPos(color) {
      if (!Number.isInteger(color) || color < 0 || color >= PALETTE.length) {
        throw new Error(`No swatch ${color} (use 0–${PALETTE.length - 1})`);
      }
      return centreOf(toolbar.swatch(color));
    },
    toolScreenPos(tool) {
      if (!TOOLS.includes(tool)) throw new Error(`Unknown tool "${tool}" (use ${TOOLS.join(", ")})`);
      return centreOf(toolbar.toolButton(tool));
    },
    get meshView() {
      return state.meshView;
    },
    get meshStats() {
      return { ...getStats() };
    },
    meshToggleScreenPos: () => centreOf(toolbar.meshButton()),
    get mirror() {
      return state.mirror;
    },
    mirrorToggleScreenPos: () => centreOf(toolbar.mirrorButton()),
    get undoDepth() {
      return history.undoDepth;
    },
    get redoDepth() {
      return history.redoDepth;
    },
    undoScreenPos: () => centreOf(toolbar.undoButton()),
    redoScreenPos: () => centreOf(toolbar.redoButton()),
    voxels: () =>
      [...grid.voxels()]
        .sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x)
        .map((v): [number, number, number, number] => [v.x, v.y, v.z, v.color]),
    saveScreenPos: () => centreOf(toolbar.saveButton()),
    newScreenPos: () => centreOf(toolbar.newButton()),
    restoredFromAutosave,
    exportScreenPos: () => centreOf(toolbar.exportButton()),
    openScreenPos: () => centreOf(toolbar.openButton()),
    openInputSelector: OPEN_INPUT_SELECTOR,
    get message() {
      return toast.text;
    },
    get messageIsError() {
      return toast.isError;
    },
  };
  Object.defineProperty(window, "cubist", { value: Object.freeze(api), writable: false, configurable: false });
}
