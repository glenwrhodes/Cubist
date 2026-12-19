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
  /** Centre of whichever face of a block can be clicked right now (null if none). */
  const anyFacePos = async (x, y, z) => {
    for (const f of ["+y", "+z", "+x", "-z", "-x"]) {
      const p = await facePos(x, y, z, f);
      if (p) return p;
    }
    return null;
  };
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
  // Either the cell moved on screen, or it's now hidden/off screen (null): both mean the camera moved.
  assert.ok(!after || Math.hypot(after.x - before.x, after.y - before.y) > 20, "drag moved the camera");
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

  // Knock the tower down from the top, and remove the side block. The camera is
  // low now, so aim at whichever face of each block is visible.
  for (let y = 4; y >= 0; y--) await click(await anyFacePos(tx, y, tz), "right");
  await click(await anyFacePos(2, 0, 0), "right");
  assert.equal(await count(), 6, "back to the starter blocks");
  assert.equal(await api(([x, z]) => window.cubist.getVoxel(x, 0, z), [tx, tz]), undefined);
  await shot(page, "4-knocked-down");

  // --- Palette and paint tool ---------------------------------------------
  const uiClick = async (p) => {
    await page.mouse.click(p.x, p.y);
    await nextFrame(page);
  };
  const pickColor = async (c) => {
    await uiClick(await api((c) => window.cubist.swatchScreenPos(c), c));
    assert.equal(await api(() => window.cubist.color), c, `swatch ${c} selected`);
  };
  const pickTool = async (t) => {
    await uiClick(await api((t) => window.cubist.toolScreenPos(t), t));
    assert.equal(await api(() => window.cubist.tool), t, `${t} tool selected`);
  };

  assert.equal(await api(() => window.cubist.tool), "place", "starts on Place");
  assert.equal(await api(() => window.cubist.color), 1, "starts on orange");
  assert.equal(await count(), 6, "clicking UI doesn't edit");

  // Earlier drags left the camera low; drag down to swing it back up over the model.
  await page.mouse.move(640, 250);
  await page.mouse.down();
  await page.mouse.move(640, 320, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  assert.equal(await count(), 6, "drag didn't edit");

  // Striped tower on the purple block at (3, 0, 2): yellow, sky, yellow, sky.
  const stripes = [2, 6, 2, 6];
  for (let i = 0; i < stripes.length; i++) {
    await pickColor(stripes[i]);
    const top = await facePos(3, i, 2, "+y");
    await page.mouse.move(top.x, top.y);
    await nextFrame(page);
    assert.deepEqual(await api(() => window.cubist.preview), [3, i + 1, 2], `preview above level ${i}`);
    await click(top);
  }
  for (let i = 0; i < stripes.length; i++) {
    assert.equal(await api((y) => window.cubist.getVoxel(3, y, 2), i + 1), stripes[i], `stripe ${i + 1}`);
  }
  assert.equal(await count(), 10, "four stripes added");
  await shot(page, "5-striped-tower");

  // Paint: repaint the second stripe (y = 2) pink, through whichever side faces us.
  await pickTool("paint");
  await pickColor(9);
  const front = await anyFacePos(3, 2, 2);
  await page.mouse.move(front.x, front.y);
  await nextFrame(page);
  assert.deepEqual(await api(() => window.cubist.preview), [3, 2, 2], "paint preview wraps the hovered block");
  await shot(page, "6-paint-preview");
  await click(front);
  assert.equal(await api(() => window.cubist.getVoxel(3, 2, 2)), 9, "repainted pink");
  assert.equal(await count(), 10, "painting doesn't add blocks");

  // Painting the floor does nothing; right-click still removes with Paint selected.
  await click(await floorPos(-5, -2));
  assert.equal(await count(), 10, "painting the floor adds nothing");
  await page.mouse.move(640, 20);
  await nextFrame(page);
  await shot(page, "7-repainted");
  await click(await facePos(3, 4, 2, "+y"), "right");
  assert.equal(await count(), 9, "right-click removes in Paint mode");

  // Back to Place: new blocks use the selected colour.
  await pickTool("place");
  await click(await facePos(3, 3, 2, "+y"));
  assert.equal(await api(() => window.cubist.getVoxel(3, 4, 2)), 9, "placed in pink");

  console.log("e2e: all checks passed");
});
