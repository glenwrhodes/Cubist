import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GRID_SIZE, VoxelGrid } from "../src/core/grid";
import { starterGrid } from "../src/core/starter";
import { BACKGROUND, buildWorld } from "../src/view/scene";
import { buildVoxelGeometry, FACE_SHADE, refreshVoxelMesh } from "../src/view/voxelMesh";
import { meshGrid } from "../src/core/mesher";
import { MESH_VIEW_DIM, setMeshView } from "../src/view/meshLines";
import { setMirrorPlane } from "../src/view/mirrorPlane";
import { ghostGeometry, setGhost, WRAP_SCALE } from "../src/view/ghost";
import type { Vec3 } from "../src/core/mesher";
import { PALETTE } from "../src/core/palette";

describe("buildWorld", () => {
  const grid = starterGrid();
  const { scene, voxelMesh, ghost } = buildWorld(grid);

  it("uses the dark background", () => {
    expect((scene.background as THREE.Color).getHex()).toBe(BACKGROUND);
  });

  it("has a 32-cell floor grid at y = 0", () => {
    const floor = scene.getObjectByName("floor-grid") as THREE.GridHelper;
    expect(GRID_SIZE).toBe(32);
    expect(floor).toBeInstanceOf(THREE.GridHelper);
    expect(floor.position.y).toBe(0);
  });

  it("draws all the voxels as one mesh: 4 vertices and 2 triangles per visible face", () => {
    const meshes = scene.children.filter((c) => c instanceof THREE.Mesh);
    expect(meshes).toEqual([voxelMesh]);
    const geo = voxelMesh.geometry;
    expect(geo.getAttribute("position").count).toBe(28 * 4);
    expect(geo.getIndex()!.count).toBe(28 * 6);
    const box = new THREE.Box3().setFromObject(voxelMesh);
    expect(box.min.toArray()).toEqual([-1, 0, 0]);
    expect(box.max.toArray()).toEqual([4, 2, 3]);
  });

  it("starts with the preview cube hidden", () => {
    expect(scene.children).toContain(ghost);
    expect(ghost.visible).toBe(false);
  });

  it("preview: a cube over each cell, in the chosen colour; hidden when empty", () => {
    const { ghost: g } = buildWorld(new VoxelGrid());
    const fill = g.getObjectByName("ghost-fill") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    const outline = g.getObjectByName("ghost-outline") as THREE.LineSegments;
    setGhost(g, [[-4, 0, 3], [3, 0, 3]], 2);
    expect(g.visible).toBe(true);
    expect(new THREE.Box3().setFromObject(fill).min.toArray()).toEqual([-4, 0, 3]);
    expect(new THREE.Box3().setFromObject(fill).max.toArray()).toEqual([4, 1, 4]);
    expect(fill.geometry.getIndex()!.count).toBe(2 * 6 * 6); // two separate cubes: all 12 faces
    expect(outline.geometry.getAttribute("position").count).toBe(2 * 12 * 2); // 12 edges each
    expect(fill.material.color.getHex()).toBe(new THREE.Color(PALETTE[2]).getHex());

    // Wrapping (Paint and Fill) draws the cube a little larger than the block.
    setGhost(g, [[0, 0, 0]], 2, true);
    const box = new THREE.Box3().setFromObject(fill);
    expect(box.max.x - box.min.x).toBeCloseTo(WRAP_SCALE);

    setGhost(g, [], 2);
    expect(g.visible).toBe(false);
  });

  it("preview of a region: one shell without inside faces, but every block outlined", () => {
    const wall: Vec3[] = [];
    for (let x = 0; x < 4; x++) for (let y = 0; y < 2; y++) wall.push([x, y, 0]);
    const { fill, edges } = ghostGeometry(wall, WRAP_SCALE);
    // A 4 x 2 x 1 slab has 2*(4*2) + 2*(4*1) + 2*(2*1) = 28 outer faces.
    expect(fill.getIndex()!.count / 6).toBe(28);
    expect(edges.getAttribute("position").count / 2).toBe(8 * 12);
  });

  it("preview only rebuilds its geometry when the cells change", () => {
    const { ghost: g } = buildWorld(new VoxelGrid());
    const fill = g.getObjectByName("ghost-fill") as THREE.Mesh;
    const cells: Vec3[] = [[0, 0, 0]];
    setGhost(g, cells, 1);
    const built = fill.geometry;
    setGhost(g, cells, 5); // same cells, new colour: same geometry
    expect(fill.geometry).toBe(built);
    setGhost(g, [[0, 0, 0]], 5); // a new list: rebuilt
    expect(fill.geometry).not.toBe(built);
  });

  it("rebuilds the mesh when the grid changes", () => {
    grid.set(3, 1, 2, 5); // on top of the purple block: hides its top, adds 5 faces
    refreshVoxelMesh(voxelMesh, grid);
    expect(voxelMesh.geometry.getAttribute("position").count).toBe((28 + 4) * 4);
  });

  it("gives every face 0–1 coordinates for the edge line", () => {
    const uv = voxelMesh.geometry.getAttribute("faceUv");
    expect(uv.itemSize).toBe(2);
    expect(uv.count).toBe(voxelMesh.geometry.getAttribute("position").count);
    expect(Array.from(uv.array.slice(0, 8))).toEqual([0, 0, 1, 0, 1, 1, 0, 1]);
  });

  it("darkens vertex colours at boxed-in corners", () => {
    const g = new VoxelGrid();
    g.set(0, 0, 0, 12); // white block
    g.set(1, 1, 0, 12); // overhangs its +x top edge
    const quads = meshGrid(g);
    const geo = buildVoxelGeometry(quads);
    const qi = quads.findIndex((q) => q.face === "+y" && q.corners.every((c) => c[1] === 1 && c[0] <= 1));
    const col = geo.getAttribute("color");
    const pos = geo.getAttribute("position");
    const open: number[] = [];
    const shaded: number[] = [];
    for (let v = qi * 4; v < qi * 4 + 4; v++) (pos.getX(v) === 1 ? shaded : open).push(col.getX(v));
    expect(open[0]).toBeCloseTo(open[1]);
    expect(shaded[0]).toBeLessThan(open[0]);
  });

  it("mesh view: hidden at first, then one line per triangle edge, with the blocks dimmed", () => {
    const { voxelMesh: mesh, meshLines } = buildWorld(starterGrid());
    expect(meshLines.visible).toBe(false);
    setMeshView(meshLines, mesh, true);
    expect(meshLines.visible).toBe(true);

    // Every triangle edge of the mesh is drawn, once (edges shared by touching faces aren't doubled).
    const pos = mesh.geometry.getAttribute("position");
    const idx = mesh.geometry.getIndex()!;
    const key = (a: number[], b: number[]) => [a.join(","), b.join(",")].sort().join("|");
    const pt = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => [attr.getX(i), attr.getY(i), attr.getZ(i)];
    const meshEdges = new Set<string>();
    for (let t = 0; t < idx.count; t += 3) {
      for (let j = 0; j < 3; j++) meshEdges.add(key(pt(pos, idx.getX(t + j)), pt(pos, idx.getX(t + ((j + 1) % 3)))));
    }
    const linePos = meshLines.geometry.getAttribute("position");
    const lineEdges: string[] = [];
    for (let i = 0; i < linePos.count; i += 2) lineEdges.push(key(pt(linePos, i), pt(linePos, i + 1)));
    expect(new Set(lineEdges).size).toBe(lineEdges.length);
    expect(new Set(lineEdges)).toEqual(meshEdges);
    // Each face is two triangles, so it adds exactly one diagonal (an edge that changes two coordinates).
    const diagonals = lineEdges.filter((k) => {
      const [a, b] = k.split("|").map((p) => p.split(",").map(Number));
      return a.filter((v, i) => v !== b[i]).length === 2;
    });
    expect(diagonals).toHaveLength(28);
    expect((mesh.material as THREE.MeshBasicMaterial).color.r).toBeCloseTo(MESH_VIEW_DIM);
    setMeshView(meshLines, mesh, false);
    expect(meshLines.visible).toBe(false);
    expect((mesh.material as THREE.MeshBasicMaterial).color.r).toBe(1);
  });

  it("mirror plane: hidden at first, a sheet at x = 0 over the whole grid, with a floor line", () => {
    const { scene: sc, mirrorPlane } = buildWorld(starterGrid());
    expect(sc.children).toContain(mirrorPlane);
    expect(mirrorPlane.visible).toBe(false);
    const sheet = mirrorPlane.getObjectByName("mirror-sheet") as THREE.Mesh;
    const box = new THREE.Box3().setFromObject(sheet);
    expect(box.min.toArray()).toEqual([0, 0, -16]);
    expect(box.max.toArray()).toEqual([0, 32, 16]);
    const mat = sheet.material as THREE.MeshBasicMaterial;
    expect(mat.transparent).toBe(true);
    expect(mat.depthWrite).toBe(false);
    // Fades from the floor upwards.
    const col = sheet.geometry.getAttribute("color");
    const alphaAt = (y: number) => {
      const pos = sheet.geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) if (pos.getY(i) === y) return col.getW(i);
      throw new Error(`no vertex at y = ${y}`);
    };
    expect(alphaAt(0)).toBeGreaterThan(alphaAt(32));

    const line = new THREE.Box3().setFromObject(mirrorPlane.getObjectByName("mirror-line")!);
    expect(line.min.x).toBeCloseTo(-0.04);
    expect(line.max.x).toBeCloseTo(0.04);
    expect([line.min.z, line.max.z]).toEqual([-16, 16]);
    expect(line.min.y).toBeGreaterThan(0); // just above the floor grid

    setMirrorPlane(mirrorPlane, true);
    expect(mirrorPlane.visible).toBe(true);
    setMirrorPlane(mirrorPlane, false);
    expect(mirrorPlane.visible).toBe(false);
  });

  it("shades tops brightest and sides a step darker", () => {
    expect(FACE_SHADE["+y"]).toBe(1);
    expect(FACE_SHADE["+z"]).toBeLessThan(FACE_SHADE["+y"]);
    expect(FACE_SHADE["+x"]).toBeLessThan(FACE_SHADE["+z"]);
    expect(FACE_SHADE["+x"]).toBe(FACE_SHADE["-x"]);
    expect(FACE_SHADE["+z"]).toBe(FACE_SHADE["-z"]);
  });
});
