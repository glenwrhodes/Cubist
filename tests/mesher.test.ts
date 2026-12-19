import { describe, expect, it } from "vitest";
import { VoxelGrid } from "../src/core/grid";
import { FACE_NORMALS, meshGrid, type Quad } from "../src/core/mesher";
import { starterGrid } from "../src/core/starter";

function gridOf(cells: [number, number, number][], color = 0): VoxelGrid {
  const g = new VoxelGrid();
  for (const [x, y, z] of cells) g.set(x, y, z, color);
  return g;
}

/** Normal of a quad's first triangle, from its winding. */
function windingNormal(q: Quad): number[] {
  const [a, b, c] = q.corners;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

describe("meshGrid", () => {
  it("gives nothing for an empty grid", () => {
    expect(meshGrid(new VoxelGrid())).toEqual([]);
  });

  it("gives all six faces of a lone voxel, wound to face outwards", () => {
    const quads = meshGrid(gridOf([[2, 3, -4]], 9));
    expect(quads.map((q) => q.face).sort()).toEqual(["+x", "+y", "+z", "-x", "-y", "-z"]);
    for (const q of quads) {
      expect(q.color).toBe(9);
      expect(windingNormal(q)).toEqual([...FACE_NORMALS[q.face]]);
    }
  });

  it("puts faces on the cell boundary", () => {
    const top = meshGrid(gridOf([[2, 3, -4]])).find((q) => q.face === "+y")!;
    for (const [x, y, z] of top.corners) {
      expect(y).toBe(4);
      expect([2, 3]).toContain(x);
      expect([-4, -3]).toContain(z);
    }
  });

  it("drops the faces between touching voxels", () => {
    expect(meshGrid(gridOf([[0, 0, 0], [1, 0, 0]]))).toHaveLength(10);
    const cube2 = gridOf([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]);
    expect(meshGrid(cube2)).toHaveLength(24);
  });

  it("drops shared faces even when the colours differ", () => {
    const g = new VoxelGrid();
    g.set(0, 0, 0, 1);
    g.set(0, 1, 0, 2);
    const quads = meshGrid(g);
    expect(quads).toHaveLength(10);
    expect(quads.filter((q) => q.color === 1).map((q) => q.face)).not.toContain("+y");
    expect(quads.filter((q) => q.color === 2).map((q) => q.face)).not.toContain("-y");
  });

  it("leaves the corners of a lone voxel fully open (ao 3)", () => {
    for (const q of meshGrid(gridOf([[0, 0, 0]]))) expect(q.ao).toEqual([3, 3, 3, 3]);
  });

  it("darkens the corners of a face next to a wall", () => {
    // Block A at the origin, block B one up and one over in +x: B overhangs the
    // edge of A's top face, so A's top corners on the +x side are partly boxed in.
    const g = gridOf([[0, 0, 0], [1, 1, 0]]);
    const top = meshGrid(g).find((q) => q.face === "+y" && q.corners[0][1] === 1 && q.corners.every((c) => c[0] <= 1))!;
    top.corners.forEach((c, i) => expect(top.ao[i]).toBe(c[0] === 1 ? 2 : 3));
  });

  it("counts the diagonal block, and fully boxes in a corner with two side blocks", () => {
    // Top face of the origin block; blocks on the layer above at +x, +z and diagonal +x+z.
    const diag = meshGrid(gridOf([[0, 0, 0], [1, 1, 1]])).find((q) => q.face === "+y" && q.corners[0][0] <= 1 && q.corners[0][1] === 1 && q.corners.every((c) => c[0] <= 1 && c[2] <= 1))!;
    diag.corners.forEach((c, i) => expect(diag.ao[i]).toBe(c[0] === 1 && c[2] === 1 ? 2 : 3));

    const boxed = meshGrid(gridOf([[0, 0, 0], [1, 1, 0], [0, 1, 1]])).find((q) => q.face === "+y" && q.corners.every((c) => c[1] === 1 && c[0] <= 1 && c[2] <= 1))!;
    boxed.corners.forEach((c, i) => {
      const expected = c[0] === 1 && c[2] === 1 ? 0 : c[0] === 1 || c[2] === 1 ? 2 : 3;
      expect(boxed.ao[i]).toBe(expected);
    });
  });

  it("leaves flat outer faces open: AO alone can't separate the blocks of a 2x2x2 cube", () => {
    const cube2 = gridOf([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]);
    // Nothing sits in front of any outer face, so every corner stays at 3. (The face edge lines do the separating.)
    for (const q of meshGrid(cube2)) expect(q.ao).toEqual([3, 3, 3, 3]);
  });

  it("meshes the starter shape: 6 voxels, 4 touching pairs, 28 faces", () => {
    const g = starterGrid();
    expect(g.size).toBe(6);
    expect(meshGrid(g)).toHaveLength(6 * 6 - 4 * 2);
  });
});
