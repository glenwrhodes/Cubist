/** Numbers for the mesh read-out. */
export interface MeshStats {
  blocks: number;
  /** Faces the mesher actually built. */
  faces: number;
  /** Faces a naive mesher would build: six per block. */
  sixPerBlock: number;
  /** Faces skipped because a neighbour covers them. */
  hidden: number;
  /** Two triangles per face. */
  triangles: number;
}

export function meshStats(blocks: number, faces: number): MeshStats {
  return { blocks, faces, sixPerBlock: blocks * 6, hidden: blocks * 6 - faces, triangles: faces * 2 };
}

const MINUS = "\u2212";
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `${MINUS}${-n}` : "0");

/**
 * One line explaining how an edit changed the face count, e.g.
 * "+1 block: +6 faces − 2 hidden = +4". Null when the block count didn't
 * change (a repaint), since then nothing about the mesh shape changed.
 */
export function describeChange(before: MeshStats, after: MeshStats): string | null {
  const dBlocks = after.blocks - before.blocks;
  if (dBlocks === 0) return null;
  const dSix = after.sixPerBlock - before.sixPerBlock;
  const dFaces = after.faces - before.faces;
  const dHidden = after.hidden - before.hidden;
  const noun = Math.abs(dBlocks) === 1 ? "block" : "blocks";
  let line = `${signed(dBlocks)} ${noun}: ${signed(dSix)} faces`;
  if (dHidden > 0) line += ` ${MINUS} ${dHidden} hidden = ${signed(dFaces)}`;
  else if (dHidden < 0) line += ` + ${-dHidden} uncovered = ${signed(dFaces)}`;
  return line;
}
