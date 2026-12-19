// Makes the pictures the README shows, in docs/ (screenshots/ isn't committed).
//
//   npm run render:obj    (first: makes the Blender and Three.js renders)
//   npm run docs:shots
//
// docs/cubist.png         the app with the demo model, Mirror on, two preview cubes
// docs/export-blender.png the exported model rendered by Blender (copied from screenshots/)
// docs/export-three.png   the exported model rendered by Three.js (copied from screenshots/)
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nextFrame, withApp } from "./browser.mjs";
import { demoModel } from "./demo-model.mjs";

mkdirSync("docs", { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), "cubist-docs-"));
try {
  const model = join(tmp, "mushroom.cubist");
  const voxels = demoModel();
  writeFileSync(model, JSON.stringify({ format: "cubist", version: 1, voxels }));

  await withApp(async (page) => {
    const api = (expr, ...args) => page.evaluate(expr, ...args);
    await page.setInputFiles(await api(() => window.cubist.openInputSelector), model);
    await page.waitForFunction((n) => window.cubist.voxelCount === n, voxels.length);
    await page.waitForFunction(() => window.cubist.message === null, null, { timeout: 10000 });

    // Zoom out a little so the cap clears the tool panel, and let the camera settle.
    await page.mouse.move(640, 400);
    for (let i = 0; i < 7; i++) await page.mouse.wheel(0, 120);
    await page.waitForTimeout(1000);

    // Mirror on, pointing at the lawn's front edge: a preview cube on each side of the plane.
    await page.keyboard.press("x");
    const target = await api(() => window.cubist.faceScreenPos(-2, 0, 3, "+y"));
    assert.ok(target, "lawn front edge is visible");
    await page.mouse.move(target.x, target.y);
    await nextFrame(page);
    assert.equal((await api(() => window.cubist.previews)).length, 2, "two preview cubes");
    await page.screenshot({ path: "docs/cubist.png" });
    console.log("Saved docs/cubist.png");
  });

  for (const name of ["export-blender.png", "export-three.png"]) {
    const from = join("screenshots", name);
    if (!existsSync(from)) {
      console.warn(`No ${from}: run npm run render:obj first`);
      continue;
    }
    copyFileSync(from, join("docs", name));
    console.log(`Copied ${from} to docs/${name}`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
