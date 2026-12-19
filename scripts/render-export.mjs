// Exports a model from the real app and loads the export in two other programs,
// so you can see the same model, in the same colours, drawn by each.
//
//   npm run render:obj
//
// 1. Opens a small demo model (a mushroom house) in headless Chrome, through the
//    hidden Open input, and saves the app's view to screenshots/export-app.png.
// 2. Clicks Export OBJ and catches model.zip.
// 3. Blender, in background mode (no window), imports it with its own OBJ
//    importer and renders it from the same camera: screenshots/export-blender.png.
// 4. Three.js loads it with its own OBJLoader and MTLLoader in headless Chrome
//    and renders it from the same camera: screenshots/export-three.png.
// Both report the colour each material ends up with; every one must be the
// exact palette colour.
//
// Blender is found from the BLENDER environment variable, or the newest
// "C:\Program Files\Blender Foundation\Blender *\blender.exe".
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { nextFrame, withApp } from "./browser.mjs";
import { readStoredZip } from "./zipread.mjs";

const SHOTS = { app: "screenshots/export-app.png", blender: "screenshots/export-blender.png", three: "screenshots/export-three.png" };

/** The palette straight from the app's source: material name -> "#rrggbb". */
function appPalette() {
  const src = readFileSync("src/core/palette.ts", "utf8");
  const hexes = [...src.matchAll(/0x([0-9a-f]{6}),\s*\/\/\s*\d+\s+(.+)/gi)];
  assert.equal(hexes.length, 16, "read 16 palette colours from palette.ts");
  return new Map(hexes.map(([, hex, name]) => [name.trim().toLowerCase().replace(/\s+/g, "_"), `#${hex.toLowerCase()}`]));
}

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

/** A mushroom house, symmetric across x = 0 (cells x and -1 - x), with a palette row behind, as [x, y, z, colour]. */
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
  for (let i = 0; i < 16; i++) put(i - 8, 0, -5, i); // the whole palette in a row behind, so every material is checked
  return [...cells.values()];
}

/** Prints a program's material colours next to the palette and checks they match. */
function checkColours(program, rows, palette) {
  console.log(`${program} colours (palette -> what the faces get):`);
  for (const r of rows) {
    const ok = r.got === palette.get(r.name);
    console.log(`  ${r.name.padEnd(11)} ${palette.get(r.name)} -> ${r.got}  ${ok ? "ok" : "WRONG"}${r.note ? `  (${r.note})` : ""}`);
  }
  for (const r of rows) assert.equal(r.got, palette.get(r.name), `${program}: ${r.name} should be ${palette.get(r.name)}`);
  assert.equal(new Set(rows.map((r) => r.name)).size, palette.size, `${program}: all ${palette.size} palette colours checked`);
}

const palette = appPalette();
const tmp = mkdtempSync(join(tmpdir(), "cubist-render-"));
try {
  const model = join(tmp, "mushroom.cubist");
  const voxels = demoModel();
  writeFileSync(model, JSON.stringify({ format: "cubist", version: 1, voxels }));
  const zipPath = join(tmp, "model.zip");
  let stats;

  // 1–2. The app: its view, then the export.
  await withApp(async (page) => {
    const api = (expr, ...args) => page.evaluate(expr, ...args);
    await page.setInputFiles(await api(() => window.cubist.openInputSelector), model);
    await page.waitForFunction((n) => window.cubist.voxelCount === n, voxels.length);
    stats = await api(() => window.cubist.meshStats);
    await page.waitForFunction(() => window.cubist.message === null, null, { timeout: 10000 }); // let the "Opened" note fade
    await page.mouse.move(640, 20);
    await nextFrame(page);
    await page.screenshot({ path: SHOTS.app });

    const pos = await api(() => window.cubist.exportScreenPos());
    const [download] = await Promise.all([page.waitForEvent("download"), page.mouse.click(pos.x, pos.y)]);
    await download.saveAs(zipPath);
    console.log(`App: ${voxels.length} blocks, ${await api(() => window.cubist.message)}`);
  });
  const files = readStoredZip(readFileSync(zipPath));
  console.log(`model.zip holds: ${[...files.keys()].join(", ")}`);

  // 3. Blender.
  const blender = findBlender();
  console.log(`\nRendering with ${blender} (background mode)...`);
  const run = spawnSync(
    blender,
    ["-b", "--factory-startup", "--python-exit-code", "1", "--python", "scripts/blender_render_obj.py", "--", zipPath, resolve(SHOTS.blender)],
    { encoding: "utf8", windowsHide: true, timeout: 10 * 60 * 1000 },
  );
  const line = (run.stdout ?? "").split("\n").find((l) => l.startsWith("CUBIST_RENDER "));
  if (run.status !== 0 || !line) {
    console.error(run.stdout?.slice(-3000), run.stderr?.slice(-3000), run.error ?? "");
    throw new Error(`Blender failed (exit ${run.status})`);
  }
  const found = JSON.parse(line.slice("CUBIST_RENDER ".length));
  console.log(`Blender ${found.blender}: ${found.faces} faces, ${found.triangles} triangles, ${found.vertices} vertices`);
  assert.equal(found.faces, stats.faces, "Blender sees the faces the app draws");
  assert.equal(found.triangles, stats.triangles, "and the same triangle count");
  checkColours(
    "Blender",
    found.colours.map((c) => {
      assert.equal(c.colorSpace, "sRGB", `Blender reads ${c.name}'s texture as sRGB`);
      return { name: c.name, got: c.texel, note: `Base Color from ${c.image}, ${c.colorSpace}` };
    }),
    palette,
  );

  // 4. Three.js, with its own loaders, served by a Vite dev server for this run only.
  console.log("\nRendering with Three.js (OBJLoader + MTLLoader, headless Chrome)...");
  const server = await createServer({
    logLevel: "warn",
    server: { port: 4318, strictPort: false, hmr: false },
    optimizeDeps: { entries: ["scripts/three-view.html"] },
  });
  await server.listen();
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const types = { "model.obj": "text/plain", "model.mtl": "text/plain", "model.png": "image/png" };
    await page.route("**/export/*", (route) => {
      const name = new URL(route.request().url()).pathname.split("/").pop();
      const body = files.get(name);
      return body ? route.fulfill({ body, contentType: types[name] }) : route.fulfill({ status: 404 });
    });
    await page.goto(new URL("scripts/three-view.html", server.resolvedUrls.local[0]).href);
    await page.waitForSelector("body[data-done='1']", { timeout: 60000 });
    const error = await page.evaluate(() => window.threeError);
    if (error) throw new Error(`Three.js page failed: ${error}`);
    const report = await page.evaluate(() => window.threeReport);
    await page.screenshot({ path: SHOTS.three });
    const triangles = report.reduce((n, r) => n + r.triangles, 0);
    console.log(`Three.js r${await page.evaluate(() => window.threeRevision)}: ${triangles} triangles`);
    assert.equal(triangles, stats.triangles, "Three.js sees the triangles the app draws");
    checkColours(
      "Three.js",
      report.map((r) => {
        assert.equal(r.kd, "#ffffff", `Three.js: ${r.name}'s Kd is white, so it doesn't tint the texture`);
        assert.equal(r.mapColorSpace, "srgb", `Three.js reads ${r.name}'s texture as sRGB`);
        return { name: r.name, got: r.texel, note: `Kd ${r.kd} x texture (${r.mapColorSpace})` };
      }),
      palette,
    );
  } finally {
    await browser.close();
    await server.close();
  }

  console.log(`\nSaved ${SHOTS.app}, ${SHOTS.blender} and ${SHOTS.three}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
