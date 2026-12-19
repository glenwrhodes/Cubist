import { VoxelGrid } from "./grid";

export type Vec3 = readonly [number, number, number];

/** The six face directions, in a fixed order. */
export const FACES = ["+x", "-x", "+y", "-y", "+z", "-z"] as const;
export type Face = (typeof FACES)[number];

export const FACE_NORMALS: Record<Face, Vec3> = {
  "+x": [1, 0, 0],
  "-x": [-1, 0, 0],
  "+y": [0, 1, 0],
  "-y": [0, -1, 0],
  "+z": [0, 0, 1],
  "-z": [0, 0, -1],
};

/**
 * Corner offsets of each face within a unit cell, counter-clockwise when seen
 * from outside the cell, so triangles (0,1,2) and (0,2,3) face outwards.
 */
export const FACE_CORNERS: Record<Face, readonly Vec3[]> = {
  "+x": [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]],
  "-x": [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  "+y": [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
  "-y": [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  "+z": [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  "-z": [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]],
};

/** One visible square face of a voxel. */
export interface Quad {
  face: Face;
  /** Palette index. */
  color: number;
  /** World-space corners, counter-clockwise seen from outside. */
  corners: [Vec3, Vec3, Vec3, Vec3];
  /**
   * Ambient occlusion per corner, 0 (boxed in) to 3 (open): how many of the
   * blocks touching that corner, on the face's outer side, are empty.
   * Used to darken corners where blocks meet.
   */
  ao: [number, number, number, number];
}

/**
 * Turns the grid into the faces you can see: a face is emitted only when the
 * neighbouring cell on that side is empty, so touching voxels share no faces.
 * Shared by the renderer and the OBJ export.
 */
export function meshGrid(grid: VoxelGrid): Quad[] {
  const quads: Quad[] = [];
  for (const { x, y, z, color } of grid.voxels()) {
    for (const face of FACES) {
      const n = FACE_NORMALS[face];
      if (grid.has(x + n[0], y + n[1], z + n[2])) continue;
      const c = FACE_CORNERS[face];
      const at = (i: number): Vec3 => [x + c[i][0], y + c[i][1], z + c[i][2]];
      const ao = (i: number) => cornerAo(grid, [x + n[0], y + n[1], z + n[2]], n, c[i]);
      quads.push({ face, color, corners: [at(0), at(1), at(2), at(3)], ao: [ao(0), ao(1), ao(2), ao(3)] });
    }
  }
  return quads;
}

/**
 * Classic voxel AO for one face corner. `air` is the empty cell in front of the
 * face; the corner's two side neighbours and its diagonal neighbour are looked
 * up in that layer. Two filled sides box the corner in completely (0).
 */
function cornerAo(grid: VoxelGrid, air: Vec3, normal: Vec3, corner: Vec3): number {
  const axis = normal.findIndex((v) => v !== 0);
  const [a, b] = [0, 1, 2].filter((i) => i !== axis);
  const step = (i: number) => (corner[i] === 1 ? 1 : -1);
  const filled = (da: number, db: number) => {
    const p = [air[0], air[1], air[2]];
    p[a] += da;
    p[b] += db;
    return grid.has(p[0], p[1], p[2]) ? 1 : 0;
  };
  const side1 = filled(step(a), 0);
  const side2 = filled(0, step(b));
  if (side1 && side2) return 0;
  return 3 - side1 - side2 - filled(step(a), step(b));
}
