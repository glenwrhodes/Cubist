// End-to-end check in headless Chrome, driving the real mouse:
// hover preview, build a tower, check a drag doesn't edit, knock the tower down.
// Saves screenshots of key moments to screenshots/e2e-*.png.
//
//   npm run e2e
import assert from "node:assert/strict";
import { nextFrame, withApp } from "./browser.mjs";

const shot = (page, name) => page.screenshot({ path: `screenshots/e2e-${name}.png` });

await withApp(async (page) => {
  const api = (expr, ...args) => page.evaluate(expr, ...args);
  const count = () => api(() => window.cubist.voxelCount);
  const floorPos = (x, z) => api(([x, z]) => window.cubist.floorScreenPos(x, z), [x, z]);
  const facePos = (x, y, z, f) => api(([x, y, z, f]) => window.cubist.faceScreenPos(x, y, z, f), [x, y, z, f]);
  const click = async (p, button = "left") => {
    assert.ok(p, "target is on screen");
    await page.mouse.click(p.x, p.y, { button });
    await nextFrame(page);
  };

  assert.equal(await count(), 6, "starts with the six starter blocks");

  // The API is read-only.
  assert.equal(await api(() => Object.isFrozen(window.cubist)), true);

  // Hover an empty floor cell: preview cube shows there.
  const tx = -4, tz = 3;
  const floor = await floorPos(tx, tz);
  await page.mouse.move(floor.x, floor.y);
  await nextFrame(page);
  assert.deepEqual(await api(() => window.cubist.preview), [tx, 0, tz], "preview on the floor cell");
  await shot(page, "1-hover-floor");

  // Pointing at the sky hides it.
  await page.mouse.move(640, 20);
  await nextFrame(page);
  assert.equal(await api(() => window.cubist.preview), null, "no preview over the sky");

  // Build a five-block tower: floor first, then on top of each new block.
  await click(floor);
  for (let y = 0; y < 4; y++) {
    const top = await facePos(tx, y, tz, "+y");
    await page.mouse.move(top.x, top.y);
    await nextFrame(page);
    assert.deepEqual(await api(() => window.cubist.preview), [tx, y + 1, tz], `preview above level ${y}`);
    await click(top);
  }
  assert.equal(await count(), 11, "tower of five added");
  assert.equal(await api(([x, z]) => window.cubist.getVoxel(x, 4, z), [tx, tz]), 1, "top block is orange");
  await shot(page, "2-tower");

  // Place against a side face: the +x face of the yellow block lands at (2, 0, 0).
  await click(await facePos(1, 0, 0, "+x"));
  assert.equal(await api(() => window.cubist.getVoxel(2, 0, 0)), 1, "placed beside yellow");
  assert.equal(await count(), 12);

  // A drag orbits the camera and must not edit anything.
  const before = await floorPos(tx, tz);
  await page.mouse.move(700, 500);
  await page.mouse.down();
  await page.mouse.move(560, 470, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(900); // let damping settle
  assert.equal(await count(), 12, "drag didn't place");
  const after = await floorPos(tx, tz);
  assert.ok(Math.hypot(after.x - before.x, after.y - before.y) > 20, "drag moved the camera");
  // Right-drag pans and must not remove either.
  await page.mouse.move(700, 500);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(640, 520, { steps: 10 });
  await page.mouse.up({ button: "right" });
  await page.waitForTimeout(900);
  assert.equal(await count(), 12, "right-drag didn't remove");
  await shot(page, "3-orbited");

  // Right-click on the floor removes nothing.
  await click(await floorPos(-8, -6), "right");
  assert.equal(await count(), 12);

  // Knock the tower down from the top, and remove the side block.
  for (let y = 4; y >= 0; y--) await click(await facePos(tx, y, tz, "+y"), "right");
  await click(await facePos(2, 0, 0, "+y"), "right");
  assert.equal(await count(), 6, "back to the starter blocks");
  assert.equal(await api(([x, z]) => window.cubist.getVoxel(x, 0, z), [tx, tz]), undefined);
  await shot(page, "4-knocked-down");

  console.log("e2e: all checks passed");
});
