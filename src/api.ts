import type { VoxelGrid } from "./core/grid";
import { FACE_NORMALS, type Face, type Vec3 } from "./core/mesher";
import { projectToClient } from "./view/picking";
import type { Viewport } from "./view/scene";

/**
 * Read-only hooks on `window.cubist`, so scripted (headless) takes can aim the
 * real mouse and check results. Nothing here changes the model.
 */
export interface CubistApi {
  readonly voxelCount: number;
  /** Palette index at a cell, or undefined if empty. */
  getVoxel(x: number, y: number, z: number): number | undefined;
  /** The cell the preview cube is showing, or null when hidden. */
  readonly preview: Vec3 | null;
  /** Client (x, y) of the centre of one face of cell (x, y, z); null if off screen. */
  faceScreenPos(x: number, y: number, z: number, face: Face): { x: number; y: number } | null;
  /** Client (x, y) of the centre of floor cell (x, z); null if off screen. */
  floorScreenPos(x: number, z: number): { x: number; y: number } | null;
}

declare global {
  interface Window {
    cubist: CubistApi;
  }
}

export function installApi(grid: VoxelGrid, view: Viewport, getPreview: () => Vec3 | null): void {
  const api: CubistApi = {
    get voxelCount() {
      return grid.size;
    },
    getVoxel: (x, y, z) => grid.get(x, y, z),
    get preview() {
      return getPreview();
    },
    faceScreenPos(x, y, z, face) {
      const n = FACE_NORMALS[face];
      if (!n) throw new Error(`Unknown face "${face}" (use +x, -x, +y, -y, +z or -z)`);
      return projectToClient(view.camera, view.canvas, [x + 0.5 + n[0] / 2, y + 0.5 + n[1] / 2, z + 0.5 + n[2] / 2]);
    },
    floorScreenPos: (x, z) => projectToClient(view.camera, view.canvas, [x + 0.5, 0, z + 0.5]),
  };
  Object.defineProperty(window, "cubist", { value: Object.freeze(api), writable: false, configurable: false });
}
