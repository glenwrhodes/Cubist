import type { VoxelGrid } from "./grid";
import { FACES, FACE_NORMALS, meshGrid, type Quad } from "./mesher";
import { PALETTE, PALETTE_NAMES } from "./palette";

/** File names in the export: the zip that downloads, and the two files inside it. */
export const EXPORT_NAMES = { zip: "model.zip", obj: "model.obj", mtl: "model.mtl" } as const;

export interface ObjExport {
  obj: string;
  mtl: string;
  blocks: number;
  /** Square faces written (the same count the mesh view shows as "Faces drawn"). */
  faces: number;
  /** Two per face. */
  triangles: number;
  /** Distinct corners, after merging the ones faces share. */
  vertices: number;
}

/** Material name for a palette colour: its display name in lower case, e.g. "light_grey". */
export function materialName(color: number): string {
  return PALETTE_NAMES[color].toLowerCase().replace(/\s+/g, "_");
}

/** One sRGB channel (0–255) as a linear value (0–1), the way MTL Kd is read by Blender. */
export function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/**
 * The model as a Wavefront OBJ plus its MTL: only the visible faces, straight
 * from the mesher the screen uses, as quads with outward winding. Corners
 * shared by neighbouring faces are written once. Faces are grouped by colour,
 * one `usemtl` per palette colour used. One unit per block, Y up, in grid
 * coordinates (x and z from -16 to 16, y from 0 to 32).
 */
export function exportObj(grid: VoxelGrid): ObjExport {
  const quads = meshGrid(grid);
  const byColor = new Map<number, Quad[]>();
  for (const q of quads) {
    const list = byColor.get(q.color);
    if (list) list.push(q);
    else byColor.set(q.color, [q]);
  }

  const vertexIds = new Map<string, number>();
  const vertexLines: string[] = [];
  const vertex = (p: readonly number[]) => {
    const k = `${p[0]} ${p[1]} ${p[2]}`;
    let id = vertexIds.get(k);
    if (id === undefined) {
      id = vertexLines.length + 1;
      vertexIds.set(k, id);
      vertexLines.push(`v ${k}`);
    }
    return id;
  };

  const faceLines: string[] = [];
  for (const color of [...byColor.keys()].sort((a, b) => a - b)) {
    faceLines.push(`usemtl ${materialName(color)}`);
    for (const q of byColor.get(color)!) {
      const n = FACES.indexOf(q.face) + 1;
      faceLines.push(`f ${q.corners.map((c) => `${vertex(c)}//${n}`).join(" ")}`);
    }
  }

  const faces = quads.length;
  const obj = [
    "# Cubist OBJ export",
    `# ${grid.size} blocks, ${faces} faces (${faces * 2} triangles), ${vertexLines.length} vertices`,
    "# 1 unit per block, Y up",
    `mtllib ${EXPORT_NAMES.mtl}`,
    "o cubist_model",
    ...vertexLines,
    ...FACES.map((f) => `vn ${FACE_NORMALS[f].join(" ")}`),
    "s off",
    ...faceLines,
    "",
  ].join("\n");

  const mtl = [
    "# Cubist palette: one material per colour (Kd is linear RGB)",
    ...PALETTE.flatMap((hex, i) => {
      const rgb = [hex >> 16, (hex >> 8) & 0xff, hex & 0xff].map((c) => srgbToLinear(c).toFixed(6));
      return ["", `newmtl ${materialName(i)}`, `Kd ${rgb.join(" ")}`, "Ka 0 0 0", "Ks 0 0 0", "Ns 0", "d 1", "illum 1"];
    }),
    "",
  ].join("\n");

  return { obj, mtl, blocks: grid.size, faces, triangles: faces * 2, vertices: vertexLines.length };
}
