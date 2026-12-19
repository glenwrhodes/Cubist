import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GRID_SIZE } from "../src/core/grid";
import { starterGrid } from "../src/core/starter";
import { BACKGROUND, buildWorld } from "../src/view/scene";
import { FACE_SHADE } from "../src/view/voxelMesh";

describe("buildWorld", () => {
  const scene = buildWorld(starterGrid());

  it("uses the dark background", () => {
    expect((scene.background as THREE.Color).getHex()).toBe(BACKGROUND);
  });

  it("has a 32-cell floor grid at y = 0", () => {
    const grid = scene.getObjectByName("floor-grid") as THREE.GridHelper;
    expect(GRID_SIZE).toBe(32);
    expect(grid).toBeInstanceOf(THREE.GridHelper);
    expect(grid.position.y).toBe(0);
  });

  it("draws all the voxels as one mesh: 4 vertices and 2 triangles per visible face", () => {
    const meshes = scene.children.filter((c) => c instanceof THREE.Mesh);
    expect(meshes).toHaveLength(1);
    const geo = (meshes[0] as THREE.Mesh).geometry;
    expect(geo.getAttribute("position").count).toBe(28 * 4);
    expect(geo.getIndex()!.count).toBe(28 * 6);
    const box = new THREE.Box3().setFromObject(meshes[0]);
    expect(box.min.toArray()).toEqual([-1, 0, 0]);
    expect(box.max.toArray()).toEqual([4, 2, 3]);
  });

  it("shades tops brightest and sides a step darker", () => {
    expect(FACE_SHADE["+y"]).toBe(1);
    expect(FACE_SHADE["+z"]).toBeLessThan(FACE_SHADE["+y"]);
    expect(FACE_SHADE["+x"]).toBeLessThan(FACE_SHADE["+z"]);
    expect(FACE_SHADE["+x"]).toBe(FACE_SHADE["-x"]);
    expect(FACE_SHADE["+z"]).toBe(FACE_SHADE["-z"]);
  });
});
