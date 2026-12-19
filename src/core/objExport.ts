import type { VoxelGrid } from "./grid";
import { FACES, FACE_NORMALS, meshGrid, type Quad } from "./mesher";
import { PALETTE, PALETTE_NAMES } from "./palette";
import { encodePng } from "./png";

/** File names in the export: the zip that downloads, and the three files inside it. */
export const EXPORT_NAMES = { zip: "model.zip", obj: "model.obj", mtl: "model.mtl", png: "model.png" } as const;

/** Palette texture layout: one square cell per colour, in a single row. */
export const TEXTURE_CELL = 8;
export const TEXTURE_SIZE = { width: PALETTE.length * TEXTURE_CELL, height: TEXTURE_CELL };

export interface ObjExport {
  obj: string;
  mtl: string;
  /** The palette texture (model.png) the materials use for their colour. */
  png: Uint8Array;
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

/** Texture coordinate (OBJ `vt`, v up) of the centre of a palette colour's cell. */
export function paletteUv(color: number): [number, number] {
  return [(color + 0.5) / PALETTE.length, 0.5];
}

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

/**
 * The palette texture: each colour's exact sRGB bytes filling its cell. Tools
 * disagree on how to read MTL `Kd` numbers (Blender treats them as linear,
 * Three.js as sRGB), but every one reads a diffuse texture as sRGB, so the
 * colours come through unchanged.
 */
export function paletteTexture(): Uint8Array {
  const { width, height } = TEXTURE_SIZE;
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c = PALETTE[Math.floor(x / TEXTURE_CELL)];
      rgb.set([c >> 16, (c >> 8) & 0xff, c & 0xff], (y * width + x) * 3);
    }
  }
  return encodePng(width, height, rgb);
}

/**
 * The model as a Wavefront OBJ, its MTL and palette texture: only the visible
 * faces, straight from the mesher the screen uses, as quads with outward
 * winding. Corners shared by neighbouring faces are written once. Faces are
 * grouped by colour, one `usemtl` per palette colour used, and every corner of
 * a face points at the centre of its colour in the texture (one `vt` per
 * colour), so the GPU never blends in a neighbouring colour. One unit per
 * block, Y up, in grid coordinates (x and z from -16 to 16, y from 0 to 32).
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
    const t = color + 1; // vt index: one per palette colour, in palette order
    for (const q of byColor.get(color)!) {
      const n = FACES.indexOf(q.face) + 1;
      faceLines.push(`f ${q.corners.map((c) => `${vertex(c)}/${t}/${n}`).join(" ")}`);
    }
  }

  const faces = quads.length;
  const obj = [
    "# Cubist OBJ export",
    `# ${grid.size} blocks, ${faces} faces (${faces * 2} triangles), ${vertexLines.length} vertices`,
    "# 1 unit per block, Y up; colours come from the palette texture (model.png)",
    `mtllib ${EXPORT_NAMES.mtl}`,
    "o cubist_model",
    ...vertexLines,
    ...PALETTE.map((_, i) => `vt ${paletteUv(i).join(" ")}`),
    ...FACES.map((f) => `vn ${FACE_NORMALS[f].join(" ")}`),
    "s off",
    ...faceLines,
    "",
  ].join("\n");

  const mtl = [
    "# Cubist palette: one material per colour.",
    `# The colour is in the texture (${EXPORT_NAMES.png}), which every tool reads as sRGB;`,
    "# Kd is white so it doesn't tint it.",
    ...PALETTE.flatMap((c, i) => [
      "",
      `# ${PALETTE_NAMES[i]} ${hex(c)}`,
      `newmtl ${materialName(i)}`,
      "Kd 1 1 1",
      "Ka 0 0 0",
      "Ks 0 0 0",
      "Ns 0",
      "d 1",
      "illum 1",
      `map_Kd ${EXPORT_NAMES.png}`,
    ]),
    "",
  ].join("\n");

  return { obj, mtl, png: paletteTexture(), blocks: grid.size, faces, triangles: faces * 2, vertices: vertexLines.length };
}
