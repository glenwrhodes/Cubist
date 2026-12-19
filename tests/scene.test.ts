import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { BACKGROUND, GRID_SIZE, buildWorld } from "../src/view/scene";

describe("buildWorld", () => {
  const scene = buildWorld();

  it("uses the dark background", () => {
    expect((scene.background as THREE.Color).getHex()).toBe(BACKGROUND);
  });

  it("has a 32-cell floor grid at y = 0", () => {
    const grid = scene.getObjectByName("floor-grid") as THREE.GridHelper;
    expect(GRID_SIZE).toBe(32);
    expect(grid).toBeInstanceOf(THREE.GridHelper);
    expect(grid.position.y).toBe(0);
  });

  it("has exactly one mesh: a unit cube resting on the floor", () => {
    const meshes = scene.children.filter((c) => c instanceof THREE.Mesh);
    expect(meshes).toHaveLength(1);
    const box = new THREE.Box3().setFromObject(meshes[0]);
    expect(box.min.y).toBeCloseTo(0);
    expect(box.max.y).toBeCloseTo(1);
  });
});
