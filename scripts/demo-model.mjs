// The demo model the export check and the README pictures use: a mushroom house,
// symmetric across x = 0 (cells x and -1 - x), with a row of all 16 palette
// colours behind it. Returns [x, y, z, colour] per block.
export function demoModel() {
  const [RED, YELLOW, GREEN, SKY, PINK, BROWN, TAN, WHITE] = [0, 2, 4, 6, 9, 10, 11, 12];
  const cells = new Map();
  const put = (x, y, z, c) => cells.set(`${x},${y},${z}`, [x, y, z, c]);
  const both = (x, y, z, c) => {
    put(x, y, z, c);
    put(-1 - x, y, z, c);
  };
  for (let x = -3; x <= 2; x++) for (let z = -2; z <= 3; z++) put(x, 0, z, GREEN); // lawn
  for (let x = -2; x <= 1; x++) for (let y = 1; y <= 2; y++) for (let z = -1; z <= 1; z++) put(x, y, z, TAN); // stem
  both(-1, 1, 1, BROWN); // door
  both(-2, 2, 1, SKY); // windows
  const cap = [[3, 3, 2], [4, 2, 1]]; // y, half-width, half-depth
  for (const [y, w, d] of cap) {
    for (let x = -w; x < w; x++) for (let z = -d; z <= d; z++) {
      const corner = (x === -w || x === w - 1) && Math.abs(z) === d;
      if (!corner) put(x, y, z, RED);
    }
  }
  both(-1, 4, 0, WHITE); // spots
  both(-3, 3, 1, WHITE);
  both(-1, 3, -2, WHITE);
  both(-3, 1, 3, PINK); // flowers
  both(-3, 1, -2, YELLOW);
  for (let i = 0; i < 16; i++) put(i - 8, 0, -5, i); // the whole palette in a row behind, so every material is checked
  return [...cells.values()];
}
