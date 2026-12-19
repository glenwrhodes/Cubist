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
const FACE_CORNERS: Record<Face, readonly Vec3[]> = {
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
      const [nx, ny, nz] = FACE_NORMALS[face];
      if (grid.has(x + nx, y + ny, z + nz)) continue;
      const c = FACE_CORNERS[face];
      const at = (i: number): Vec3 => [x + c[i][0], y + c[i][1], z + c[i][2]];
      quads.push({ face, color, corners: [at(0), at(1), at(2), at(3)] });
    }
  }
  return quads;
}
