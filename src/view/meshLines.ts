import * as THREE from "three";

/** How much the blocks are dimmed while the mesh view is on, so the lines stand out. */
export const MESH_VIEW_DIM = 0.42;

/** The debug overlay: every triangle edge of the voxel mesh, drawn as lines. Hidden by default. */
export function createMeshLines(): THREE.LineSegments {
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
  );
  lines.name = "mesh-lines";
  lines.visible = false;
  return lines;
}

/**
 * Rebuilds the lines from the voxel mesh's actual triangles (its index buffer),
 * so the overlay shows exactly what the mesher built, diagonals included.
 */
export function updateMeshLines(lines: THREE.LineSegments, source: THREE.BufferGeometry): void {
  lines.geometry.dispose();
  lines.geometry = new THREE.WireframeGeometry(source);
}

/** Turns the mesh view on or off: shows the lines and dims the blocks under them. */
export function setMeshView(lines: THREE.LineSegments, voxelMesh: THREE.Mesh, on: boolean): void {
  lines.visible = on;
  (voxelMesh.material as THREE.MeshBasicMaterial).color.setScalar(on ? MESH_VIEW_DIM : 1);
  if (on) updateMeshLines(lines, voxelMesh.geometry);
}
