import * as THREE from "three";
import type { VoxelGrid } from "../core/grid";
import { meshGrid, type Face, type Quad } from "../core/mesher";
import { PALETTE } from "../core/palette";

/**
 * Brightness per face direction, applied in sRGB so the steps look even:
 * tops brightest, Z sides a step down, X sides another, bottoms darkest.
 * X faces share one value (and Z faces another) so mirrored shapes look the same.
 */
export const FACE_SHADE: Record<Face, number> = {
  "+y": 1.0,
  "+z": 0.86,
  "-z": 0.86,
  "+x": 0.74,
  "-x": 0.74,
  "-y": 0.55,
};

/** Builds one indexed geometry from the quads, with the shading baked into vertex colours. */
export function buildVoxelGeometry(quads: Quad[]): THREE.BufferGeometry {
  const positions = new Float32Array(quads.length * 4 * 3);
  const colors = new Float32Array(quads.length * 4 * 3);
  const indices = new Uint32Array(quads.length * 6);
  const c = new THREE.Color();

  quads.forEach((q, i) => {
    const s = FACE_SHADE[q.face];
    c.setHex(PALETTE[q.color]);
    // c is linear here; shade in sRGB, then convert back for the vertex colour.
    c.convertLinearToSRGB().multiplyScalar(s).convertSRGBToLinear();
    for (let v = 0; v < 4; v++) {
      const o = (i * 4 + v) * 3;
      positions.set(q.corners[v], o);
      colors[o] = c.r;
      colors[o + 1] = c.g;
      colors[o + 2] = c.b;
    }
    const b = i * 4;
    indices.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/** The whole grid as a single mesh. Unlit: the face shading is already in the colours. */
export function createVoxelMesh(grid: VoxelGrid): THREE.Mesh {
  const mesh = new THREE.Mesh(
    buildVoxelGeometry(meshGrid(grid)),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  mesh.name = "voxels";
  return mesh;
}

/** Rebuilds the mesh after the grid changes. */
export function refreshVoxelMesh(mesh: THREE.Mesh, grid: VoxelGrid): void {
  const old = mesh.geometry;
  mesh.geometry = buildVoxelGeometry(meshGrid(grid));
  old.dispose();
}
