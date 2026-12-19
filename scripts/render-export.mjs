// Exports a model from the real app and renders the export in Blender, so you
// can see the same model drawn by a different program.
//
//   npm run render:obj
//
// 1. Opens a small demo model (a mushroom house) in headless Chrome, through the
//    hidden Open input, and saves the app's view to screenshots/export-app.png.
// 2. Clicks Export OBJ and catches model.zip.
// 3. Runs Blender in background mode (no window) on that zip and saves its
//    render, from the same camera, to screenshots/export-blender.png.
//
// Blender is found from the BLENDER environment variable, or the newest
// "C:\Program Files\Blender Foundation\Blender *\blender.exe".
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { nextFrame, withApp } from "./browser.mjs";

const APP_SHOT = "screenshots/export-app.png";
const BLENDER_SHOT = "screenshots/export-blender.png";

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const root = "C:\\Program Files\\Blender Foundation";
  const versions = existsSync(root)
    ? readdirSync(root)
        .filter((d) => /^Blender \d/.test(d))
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    : [];
  for (const v of versions) {
    const exe = join(root, v, "blender.exe");
    if (existsSync(exe)) return exe;
  }
  throw new Error("Blender not found: set BLENDER to blender.exe");
}

/** A mushroom house, symmetric across x = 0 (cells x and -1 - x), as [x, y, z, colour]. */
function demoModel() {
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
  return [...cells.values()];
}

const tmp = mkdtempSync(join(tmpdir(), "cubist-render-"));
try {
  const model = join(tmp, "mushroom.cubist");
  const voxels = demoModel();
  writeFileSync(model, JSON.stringify({ format: "cubist", version: 1, voxels }));
  const zipPath = join(tmp, "model.zip");
  let stats;

  await withApp(async (page) => {
    const api = (expr, ...args) => page.evaluate(expr, ...args);
    await page.setInputFiles(await api(() => window.cubist.openInputSelector), model);
    await page.waitForFunction((n) => window.cubist.voxelCount === n, voxels.length);
    stats = await api(() => window.cubist.meshStats);
    await page.waitForFunction(() => window.cubist.message === null, null, { timeout: 10000 }); // let the "Opened" note fade
    await page.mouse.move(640, 20);
    await nextFrame(page);
    await page.screenshot({ path: APP_SHOT });

    const pos = await api(() => window.cubist.exportScreenPos());
    const [download] = await Promise.all([page.waitForEvent("download"), page.mouse.click(pos.x, pos.y)]);
    await download.saveAs(zipPath);
    console.log(`App: ${voxels.length} blocks, ${await api(() => window.cubist.message)}`);
  });

  const blender = findBlender();
  console.log(`Rendering with ${blender} (background mode)...`);
  const run = spawnSync(
    blender,
    ["-b", "--factory-startup", "--python-exit-code", "1", "--python", "scripts/blender_render_obj.py", "--", zipPath, resolve(BLENDER_SHOT)],
    { encoding: "utf8", windowsHide: true, timeout: 10 * 60 * 1000 },
  );
  const line = (run.stdout ?? "").split("\n").find((l) => l.startsWith("CUBIST_RENDER "));
  if (run.status !== 0 || !line) {
    console.error(run.stdout?.slice(-3000), run.stderr?.slice(-3000), run.error ?? "");
    throw new Error(`Blender failed (exit ${run.status})`);
  }
  const found = JSON.parse(line.slice("CUBIST_RENDER ".length));
  console.log(`Blender ${found.blender}: ${found.faces} faces, ${found.triangles} triangles, ${found.vertices} vertices`);
  console.log(`Materials: ${found.materials.join(", ")}`);
  assert.equal(found.faces, stats.faces, "Blender sees the faces the app draws");
  assert.equal(found.triangles, stats.triangles, "and the same triangle count");
  console.log(`Saved ${APP_SHOT} and ${BLENDER_SHOT}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
