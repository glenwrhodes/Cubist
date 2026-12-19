/** The 16 chunky colours, as sRGB hex. Voxels store an index into this list. */
export const PALETTE: readonly number[] = [
  0xe8433f, // 0 red
  0xff8a3d, // 1 orange
  0xffd23f, // 2 yellow
  0x8bd346, // 3 lime
  0x2fb36b, // 4 green
  0x1fb5a8, // 5 teal
  0x3fb6ff, // 6 sky
  0x3d6cf2, // 7 blue
  0x8a4fe0, // 8 purple
  0xff6fb5, // 9 pink
  0x9a5b34, // 10 brown
  0xe8c28a, // 11 tan
  0xf2f0e8, // 12 white
  0xa9adb8, // 13 light grey
  0x555b6b, // 14 dark grey
  0x262833, // 15 ink
];

/** Display names, same order as PALETTE. */
export const PALETTE_NAMES: readonly string[] = [
  "Red", "Orange", "Yellow", "Lime", "Green", "Teal", "Sky", "Blue",
  "Purple", "Pink", "Brown", "Tan", "White", "Light grey", "Dark grey", "Ink",
];

/** Colour new blocks start with. */
export const DEFAULT_COLOR = 1;
