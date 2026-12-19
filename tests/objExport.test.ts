import { describe, expect, it } from "vitest";
import { VoxelGrid } from "../src/core/grid";
import { meshGrid } from "../src/core/mesher";
import { exportObj, materialName, paletteUv, TEXTURE_CELL, TEXTURE_SIZE } from "../src/core/objExport";
import { PALETTE } from "../src/core/palette";
import { starterGrid } from "../src/core/starter";
import { decodePng } from "./pngDecode";

/** Parses the bits of an OBJ the tests look at. */
function readObj(obj: string) {
  const lines = obj.split("\n");
  const v = lines.filter((l) => l.startsWith("v ")).map((l) => l.slice(2).split(" ").map(Number));
  const vt = lines.filter((l) => l.startsWith("vt ")).map((l) => l.slice(3).split(" ").map(Number));
  const vn = lines.filter((l) => l.startsWith("vn ")).map((l) => l.slice(3).split(" ").map(Number));
  const faces: { material: string; verts: number[]; uvs: number[]; normal: number }[] = [];
  let material = "";
  for (const l of lines) {
    if (l.startsWith("usemtl ")) material = l.slice(7);
    if (!l.startsWith("f ")) continue;
    const refs = l.slice(2).split(" ").map((r) => r.split("/").map(Number));
    faces.push({ material, verts: refs.map((r) => r[0]), uvs: refs.map((r) => r[1]), normal: refs[0][2] });
  }
  return { lines, v, vt, vn, faces };
}

const sub = (a: number[], b: number[]) => a.map((x, i) => x - b[i]);
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

describe("exportObj", () => {
  it("one block: 8 shared corners, 6 quads, 6 normals, linked to the MTL", () => {
    const g = new VoxelGrid();
    g.set(0, 0, 0, 0);
    const out = exportObj(g);
    const { lines, v, vn, faces } = readObj(out.obj);
    expect(lines).toContain("mtllib model.mtl");
    expect(v).toHaveLength(8);
    expect(vn).toHaveLength(6);
    expect(faces).toHaveLength(6);
    expect([out.faces, out.triangles, out.vertices, out.blocks]).toEqual([6, 12, 8, 1]);
    expect(faces.every((f) => f.material === "red" && f.verts.length === 4)).toBe(true);
  });

  it("touching blocks share their corners and skip the hidden faces", () => {
    const g = new VoxelGrid();
    g.set(0, 0, 0, 0);
    g.set(1, 0, 0, 0);
    const { v, faces } = readObj(exportObj(g).obj);
    expect(faces).toHaveLength(10);
    expect(v).toHaveLength(12); // 2 x 8 corners, 4 of them shared
  });

  it("writes exactly the faces the screen draws, with matching counts", () => {
    const g = starterGrid();
    const out = exportObj(g);
    expect(out.faces).toBe(meshGrid(g).length);
    expect(out.faces).toBe(28); // the mesh view's "Faces drawn" for the starter shape
    expect(out.triangles).toBe(56);
  });

  it("winds every face outwards, agreeing with its normal, and references valid corners", () => {
    const { v, vn, faces } = readObj(exportObj(starterGrid()).obj);
    for (const f of faces) {
      expect(f.verts.every((i) => i >= 1 && i <= v.length)).toBe(true);
      const [a, b, c] = f.verts.map((i) => v[i - 1]);
      const n = cross(sub(b, a), sub(c, a));
      const len = Math.hypot(...n);
      expect(n.map((x) => x / len)).toEqual(vn[f.normal - 1]);
    }
  });

  it("groups faces by colour, one usemtl per colour used", () => {
    const { lines, faces } = readObj(exportObj(starterGrid()).obj);
    const used = lines.filter((l) => l.startsWith("usemtl ")).map((l) => l.slice(7));
    expect(used).toEqual(["red", "orange", "yellow", "green", "blue", "purple"]);
    // The lone purple block keeps all six faces.
    expect(faces.filter((f) => f.material === "purple")).toHaveLength(6);
  });

  it("MTL: one material per palette colour, each taking its colour from the texture under a white Kd", () => {
    const { mtl } = exportObj(starterGrid());
    const names = mtl.split("\n").filter((l) => l.startsWith("newmtl ")).map((l) => l.slice(7));
    expect(names).toEqual(PALETTE.map((_, i) => materialName(i)));
    expect(names).toContain("light_grey");
    const blocks = mtl.split("newmtl ").slice(1);
    expect(blocks).toHaveLength(16);
    for (const b of blocks) {
      expect(b).toContain("\nKd 1 1 1\n");
      expect(b).toContain("\nmap_Kd model.png\n");
    }
    expect(mtl).toContain("# Red #e8433f\nnewmtl red\n");
  });

  it("every corner of a face points at the centre of its colour's cell in the texture", () => {
    const { vt, faces } = readObj(exportObj(starterGrid()).obj);
    expect(vt).toHaveLength(16);
    const byName = new Map(PALETTE.map((_, i) => [materialName(i), i]));
    for (const f of faces) {
      const color = byName.get(f.material)!;
      expect(new Set(f.uvs).size).toBe(1); // one UV for the whole face
      const [u, v] = vt[f.uvs[0] - 1];
      expect([u, v]).toEqual(paletteUv(color));
      // That point is inside the colour's cell, half a cell from either edge.
      expect(Math.floor(u * TEXTURE_SIZE.width / TEXTURE_CELL)).toBe(color);
    }
  });

  it("the texture is the palette: each cell is its colour's exact sRGB bytes", () => {
    const { png } = exportObj(starterGrid());
    const img = decodePng(png);
    expect([img.width, img.height]).toEqual([TEXTURE_SIZE.width, TEXTURE_SIZE.height]);
    PALETTE.forEach((c, i) => {
      for (const [dx, dy] of [[0, 0], [TEXTURE_CELL - 1, TEXTURE_CELL - 1], [TEXTURE_CELL / 2, TEXTURE_CELL / 2]]) {
        expect(img.pixel(i * TEXTURE_CELL + dx, dy)).toBe(c);
      }
    });
  });
});
