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

/** Brightness by corner AO value (0 = boxed in … 3 = open), also in sRGB. */
export const AO_SHADE = [0.6, 0.74, 0.87, 1.0] as const;

/**
 * Width of the darker line round each face, as a fraction of a block, and how
 * dark it is (a linear-light multiplier: 0.64 is about 82% brightness on screen).
 */
export const EDGE_WIDTH = 0.045;
export const EDGE_SHADE = 0.64;

/**
 * Builds one indexed geometry from the quads. Face and AO shading are baked
 * into the vertex colours; `faceUv` (0–1 across each face) drives the edge line.
 */
export function buildVoxelGeometry(quads: Quad[]): THREE.BufferGeometry {
  const positions = new Float32Array(quads.length * 4 * 3);
  const colors = new Float32Array(quads.length * 4 * 3);
  const faceUvs = new Float32Array(quads.length * 4 * 2);
  const indices = new Uint32Array(quads.length * 6);
  const base = new THREE.Color();
  const c = new THREE.Color();
  const UV = [0, 0, 1, 0, 1, 1, 0, 1];

  quads.forEach((q, i) => {
    // base is linear after setHex; shade in sRGB, then convert back for the vertex colour.
    base.setHex(PALETTE[q.color]).convertLinearToSRGB().multiplyScalar(FACE_SHADE[q.face]);
    for (let v = 0; v < 4; v++) {
      const o = (i * 4 + v) * 3;
      positions.set(q.corners[v], o);
      c.copy(base).multiplyScalar(AO_SHADE[q.ao[v]]).convertSRGBToLinear();
      colors[o] = c.r;
      colors[o + 1] = c.g;
      colors[o + 2] = c.b;
    }
    faceUvs.set(UV, i * 8);
    // Split the quad along the diagonal whose corners are lighter in total, so AO
    // gradients don't come out lopsided (the usual voxel AO "flip").
    const b = i * 4;
    const [a0, a1, a2, a3] = q.ao;
    indices.set(
      a0 + a2 >= a1 + a3 ? [b, b + 1, b + 2, b, b + 2, b + 3] : [b, b + 1, b + 3, b + 1, b + 2, b + 3],
      i * 6,
    );
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("faceUv", new THREE.BufferAttribute(faceUvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Unlit vertex-colour material plus a thin darker line round every face, so
 * each block reads on its own even inside a flat wall of one colour. The line
 * is antialiased, and fades out when a block is too small on screen to show it.
 */
export function createVoxelMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    // Push the blocks back a hair in depth, so lines drawn exactly on their faces
    // (the mesh view) win the depth test instead of flickering.
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 faceUv;\nvarying vec2 vFaceUv;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFaceUv = faceUv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFaceUv;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          vec2 e = min(vFaceUv, 1.0 - vFaceUv);
          float d = min(e.x, e.y);
          float w = fwidth(d);
          float line = 1.0 - smoothstep(${EDGE_WIDTH.toFixed(4)} - w, ${EDGE_WIDTH.toFixed(4)} + w, d);
          line *= clamp(${(2 * EDGE_WIDTH).toFixed(4)} / max(w, 1e-5), 0.0, 1.0);
          diffuseColor.rgb *= mix(1.0, ${EDGE_SHADE.toFixed(3)}, line);
        }`,
      );
  };
  return material;
}

/** The whole grid as a single mesh. */
export function createVoxelMesh(grid: VoxelGrid): THREE.Mesh {
  const mesh = new THREE.Mesh(buildVoxelGeometry(meshGrid(grid)), createVoxelMaterial());
  mesh.name = "voxels";
  return mesh;
}

/** Rebuilds the mesh after the grid changes. */
export function refreshVoxelMesh(mesh: THREE.Mesh, grid: VoxelGrid): void {
  const old = mesh.geometry;
  mesh.geometry = buildVoxelGeometry(meshGrid(grid));
  old.dispose();
}
