import { GRID_SIZE, VoxelGrid } from "./grid";
import { PALETTE } from "./palette";

/** What goes in a .cubist file's "format" field, and the version this build writes. */
export const FILE_FORMAT = "cubist";
export const FILE_VERSION = 1;
/** The name Save downloads as. */
export const SAVE_NAME = "model.cubist";
/** Files bigger than this aren't even read: a full 32³ grid is well under 1 MB. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** A file that can't be opened. The message is short and meant to be shown as is. */
export class CubistFileError extends Error {}

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

/**
 * The grid as a .cubist file: JSON with the format, version, grid size, the
 * palette (for reference; colours are stored as palette indices) and one
 * `[x, y, z, colour]` per block, sorted, one per line so files diff nicely.
 */
export function serialize(grid: VoxelGrid): string {
  const blocks = [...grid.voxels()]
    .sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x)
    .map((v) => `    [${v.x}, ${v.y}, ${v.z}, ${v.color}]`);
  return [
    "{",
    `  "format": "${FILE_FORMAT}",`,
    `  "version": ${FILE_VERSION},`,
    `  "size": ${GRID_SIZE},`,
    `  "palette": [${PALETTE.map((c) => `"${hex(c)}"`).join(", ")}],`,
    blocks.length ? `  "voxels": [\n${blocks.join(",\n")}\n  ]` : `  "voxels": []`,
    "}",
    "",
  ].join("\n");
}

/**
 * Reads a .cubist file into a new grid. Throws CubistFileError with a short,
 * readable reason if the text isn't a Cubist file this build can open.
 */
export function parse(text: string): VoxelGrid {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new CubistFileError("it isn't a Cubist file");
  }
  if (typeof data !== "object" || data === null || (data as { format?: unknown }).format !== FILE_FORMAT) {
    throw new CubistFileError("it isn't a Cubist file");
  }
  const { version, voxels } = data as { version?: unknown; voxels?: unknown };
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw new CubistFileError("the file has no valid version");
  }
  if (version > FILE_VERSION) {
    throw new CubistFileError(`it was saved by a newer Cubist (file version ${version})`);
  }
  if (!Array.isArray(voxels)) throw new CubistFileError("the file has no block list");

  const grid = new VoxelGrid();
  voxels.forEach((v: unknown, i) => {
    const n = i + 1;
    if (!Array.isArray(v) || v.length !== 4 || !v.every((k) => typeof k === "number" && Number.isInteger(k))) {
      throw new CubistFileError(`block ${n} isn't four whole numbers`);
    }
    const [x, y, z, color] = v as number[];
    if (color < 0 || color >= PALETTE.length) throw new CubistFileError(`block ${n} has no colour ${color}`);
    if (!grid.set(x, y, z, color)) throw new CubistFileError(`block ${n} (${x}, ${y}, ${z}) is outside the grid`);
  });
  return grid;
}
