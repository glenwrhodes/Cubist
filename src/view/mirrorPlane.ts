import * as THREE from "three";
import { GRID_SIZE, MIN_XZ } from "../core/grid";

/** Colour of the mirror sheet and its floor line. */
export const MIRROR_COLOR = 0x6fe3ff;
/** Sheet opacity at the floor and at the top of the grid: it fades upwards so it doesn't read as a wall. */
export const MIRROR_OPACITY = { bottom: 0.13, top: 0.02 };
/** Width of the bright floor line, in cells. */
export const MIRROR_LINE_WIDTH = 0.08;

/**
 * The mirror plane at x = 0 (between cells -1 and 0): a see-through vertical
 * sheet over the whole grid, with a bright line where it meets the floor.
 * Hidden until mirror mode is switched on.
 */
export function createMirrorPlane(): THREE.Group {
  const half = GRID_SIZE / 2;

  // Sheet in the YZ plane, spanning the grid: z from -16 to 16, y from 0 to 32.
  const sheetGeo = new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE);
  sheetGeo.rotateY(Math.PI / 2);
  sheetGeo.translate(0, half, MIN_XZ + half);
  const pos = sheetGeo.getAttribute("position");
  const c = new THREE.Color(MIRROR_COLOR);
  const rgba = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    pos.setX(i, 0); // exactly on the plane (the rotation leaves ~1e-15)
    const t = pos.getY(i) / GRID_SIZE;
    rgba.set([c.r, c.g, c.b, MIRROR_OPACITY.bottom + (MIRROR_OPACITY.top - MIRROR_OPACITY.bottom) * t], i * 4);
  }
  sheetGeo.setAttribute("color", new THREE.BufferAttribute(rgba, 4));
  const sheet = new THREE.Mesh(
    sheetGeo,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false, // blocks behind it still show through
    }),
  );
  sheet.name = "mirror-sheet";
  sheet.renderOrder = -1; // drawn before the other see-through things, so the preview cube shows over it

  // Floor line: a thin flat strip just above the grid lines, so it's wider than a 1px line.
  const lineGeo = new THREE.PlaneGeometry(MIRROR_LINE_WIDTH, GRID_SIZE);
  lineGeo.rotateX(-Math.PI / 2);
  lineGeo.translate(0, 0.004, MIN_XZ + half);
  const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: MIRROR_COLOR }));
  line.name = "mirror-line";

  const group = new THREE.Group();
  group.name = "mirror-plane";
  group.add(sheet, line);
  group.visible = false;
  return group;
}

export function setMirrorPlane(plane: THREE.Group, on: boolean): void {
  plane.visible = on;
}
