// End-to-end check in headless Chrome, driving the real mouse:
// hover preview, build a tower, check a drag doesn't edit, knock the tower down.
// Saves screenshots of key moments to screenshots/e2e-*.png.
//
//   npm run e2e
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nextFrame, withApp } from "./browser.mjs";
import { readStoredZip } from "./zipread.mjs";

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
});

// --- Fresh page: screen helpers near blocks, and eight same-colour blocks ----
await withApp(async (page) => {
  const api = (expr, ...args) => page.evaluate(expr, ...args);
  const floorPos = (x, z) => api(([x, z]) => window.cubist.floorScreenPos(x, z), [x, z]);
  const facePos = (x, y, z, f) => api(([x, y, z, f]) => window.cubist.faceScreenPos(x, y, z, f), [x, y, z, f]);
  const clickAt = async (p, what) => {
    assert.ok(p, `${what} is clickable`);
    await page.mouse.click(p.x, p.y);
    await nextFrame(page);
  };

  const green = await api(() => window.cubist.swatchScreenPos(4));
  await clickAt(green, "green swatch");

  // Regression: from the starting camera, after placing at floor (-4, 3), the
  // centre of floor (-5, 3) is hidden behind that block's front face, but the
  // rest of the cell is visible, so the helper must still find a spot on it.
  await clickAt(await floorPos(-4, 3), "floor (-4, 3)");
  const beside = await floorPos(-5, 3);
  assert.ok(beside, "floor (-5, 3) still clickable next to the new block");
  await page.mouse.move(beside.x, beside.y);
  await nextFrame(page);
  assert.deepEqual(await api(() => window.cubist.preview), [-5, 0, 3], "aiming there previews (-5, 0, 3)");
  await clickAt(beside, "floor (-5, 3)");
  assert.equal(await api(() => window.cubist.getVoxel(-5, 0, 3)), 4, "placed at (-5, 0, 3)");
  assert.ok(await facePos(-5, 0, 3, "+y"), "top of (-5, 0, 3) is clickable");
  // A face of a block that doesn't exist is null, as documented.
  assert.equal(await facePos(-6, 0, 3, "+y"), null, "no block, no face");

  const cells = [[-4, 3], [-5, 3], [-4, 4], [-5, 4]];
  // Finish a 2x2x2 cube of eight green blocks: the front row on the floor, then the top layer.
  await clickAt(await floorPos(-4, 4), "floor (-4, 4)");
  await clickAt(await floorPos(-5, 4), "floor (-5, 4)");
  for (const [x, z] of cells) {
    await clickAt(await facePos(x, 0, z, "+y"), `top of (${x}, 0, ${z})`);
  }
  for (const [x, z] of cells) {
    for (const y of [0, 1]) assert.equal(await api(([x, y, z]) => window.cubist.getVoxel(x, y, z), [x, y, z]), 4);
  }
  assert.equal(await api(() => window.cubist.voxelCount), 6 + 8, "eight green blocks");
  await page.mouse.move(640, 20);
  await nextFrame(page);
  await page.screenshot({ path: "screenshots/e2e-8-green-cube.png" });

  // A close crop round the cube, for a look at the edges.
  const c = await facePos(-5, 1, 4, "+y");
  await page.screenshot({
    path: "screenshots/e2e-9-green-cube-close.png",
    clip: { x: Math.max(0, c.x - 170), y: Math.max(0, c.y - 110), width: 340, height: 260 },
  });
});

// --- Fresh page: the mesh view -----------------------------------------------
await withApp(async (page) => {
  const api = (expr, ...args) => page.evaluate(expr, ...args);
  const stats = () => api(() => window.cubist.meshStats);
  const floorPos = (x, z) => api(([x, z]) => window.cubist.floorScreenPos(x, z), [x, z]);
  const facePos = (x, y, z, f) => api(([x, y, z, f]) => window.cubist.faceScreenPos(x, y, z, f), [x, y, z, f]);
  const clickAt = async (p, what, button = "left") => {
    assert.ok(p, `${what} is clickable`);
    await page.mouse.click(p.x, p.y, { button });
    await nextFrame(page);
  };
  const readout = () =>
    page.evaluate(() => {
      const el = document.querySelector(".readout");
      const val = (k) => el.querySelector(`dd[data-k="${k}"]`).textContent;
      return { hidden: el.hidden, faces: val("faces"), hiddenFaces: val("hidden"), last: el.querySelector(".last").textContent };
    });
  const away = async () => {
    await page.mouse.move(640, 20);
    await nextFrame(page);
  };

  assert.equal(await api(() => window.cubist.meshView), false, "mesh view starts off");
  assert.deepEqual(await stats(), { blocks: 6, faces: 28, sixPerBlock: 36, hidden: 8, triangles: 56 });
  assert.equal((await readout()).hidden, true, "read-out hidden while off");

  // M turns it on.
  await page.keyboard.press("m");
  await nextFrame(page);
  assert.equal(await api(() => window.cubist.meshView), true, "M turns the mesh view on");
  assert.equal((await readout()).hidden, false, "read-out shown");
  assert.equal((await readout()).faces, "28");
  await away();
  await page.screenshot({ path: "screenshots/e2e-10-mesh-view.png" });

  // A lone block adds all six faces.
  await clickAt(await floorPos(-5, 4), "floor (-5, 4)");
  assert.equal((await stats()).faces, 34, "lone block: +6 faces");
  assert.equal((await readout()).last, "+1 block: +6 faces");

  // A block against it: six more, minus the two that now touch.
  await clickAt(await facePos(-5, 0, 4, "+y"), "top of (-5, 0, 4)");
  const s = await stats();
  assert.equal(s.faces, 38, "touching block: +4 faces");
  assert.equal(s.hidden, 10);
  const r = await readout();
  assert.equal(r.last, "+1 block: +6 faces \u2212 2 hidden = +4");
  assert.equal(r.faces, "38");
  assert.equal(r.hiddenFaces, "10 (21%)");
  await away();
  await page.screenshot({ path: "screenshots/e2e-11-mesh-touching.png" });

  // The toolbar button toggles it too.
  await clickAt(await api(() => window.cubist.meshToggleScreenPos()), "Mesh toggle");
  assert.equal(await api(() => window.cubist.meshView), false, "toggle turns it off");
  assert.equal((await readout()).hidden, true);
  await page.keyboard.press("M");
  await nextFrame(page);
  assert.equal(await api(() => window.cubist.meshView), true, "Shift+M works too");

  // Removing the top block uncovers the face below.
  await clickAt(await facePos(-5, 1, 4, "+y"), "top of (-5, 1, 4)", "right");
  assert.equal((await stats()).faces, 34);
  assert.equal((await readout()).last, "\u22121 block: \u22126 faces + 2 uncovered = \u22124");

  // Repainting changes no counts and keeps the last line.
  await clickAt(await api(() => window.cubist.toolScreenPos("paint")), "Paint tool");
  await clickAt(await facePos(-5, 0, 4, "+y"), "top of (-5, 0, 4)");
  assert.equal((await stats()).faces, 34, "paint leaves the faces alone");
  assert.equal((await readout()).last, "\u22121 block: \u22126 faces + 2 uncovered = \u22124");
});

// --- Fresh page: undo and redo ------------------------------------------------
await withApp(async (page) => {
  const api = (expr, ...args) => page.evaluate(expr, ...args);
  const count = () => api(() => window.cubist.voxelCount);
  const depths = () => api(() => [window.cubist.undoDepth, window.cubist.redoDepth]);
  const voxel = (x, y, z) => api(([x, y, z]) => window.cubist.getVoxel(x, y, z), [x, y, z]);
  const floorPos = (x, z) => api(([x, z]) => window.cubist.floorScreenPos(x, z), [x, z]);
  const facePos = (x, y, z, f) => api(([x, y, z, f]) => window.cubist.faceScreenPos(x, y, z, f), [x, y, z, f]);
  const clickAt = async (p, what, button = "left") => {
    assert.ok(p, `${what} is clickable`);
    await page.mouse.click(p.x, p.y, { button });
    await nextFrame(page);
  };
  const key = async (combo) => {
    await page.keyboard.press(combo);
    await nextFrame(page);
  };
  const disabled = () =>
    page.evaluate(() => ["undo", "redo"].map((a) => document.querySelector(`[data-action="${a}"]`).disabled));
  const away = async () => {
    await page.mouse.move(640, 20);
    await nextFrame(page);
  };

  assert.deepEqual(await depths(), [0, 0], "nothing to undo at first");
  assert.deepEqual(await disabled(), [true, true], "both buttons disabled at first");
  await key("Control+z");
  assert.equal(await count(), 6, "undo with nothing to undo is harmless");

  // Build three blocks: red on the floor, yellow on it, blue on top.
  const colors = [0, 2, 7];
  await clickAt(await api(() => window.cubist.swatchScreenPos(0)), "red swatch");
  await clickAt(await floorPos(-5, 4), "floor (-5, 4)");
  await clickAt(await api(() => window.cubist.swatchScreenPos(2)), "yellow swatch");
  await clickAt(await facePos(-5, 0, 4, "+y"), "top of red");
  await clickAt(await api(() => window.cubist.swatchScreenPos(7)), "blue swatch");
  await clickAt(await facePos(-5, 1, 4, "+y"), "top of yellow");
  assert.equal(await count(), 9);
  assert.deepEqual(await depths(), [3, 0], "three edits to undo (picking colours isn't an edit)");
  assert.deepEqual(await disabled(), [false, true]);
  await away();
  await page.screenshot({ path: "screenshots/e2e-12-three-built.png" });

  // Undo all three one by one: keyboard, button, keyboard.
  await key("Control+z");
  assert.equal(await count(), 8, "undo 1: blue gone");
  assert.equal(await voxel(-5, 2, 4), undefined);
  await clickAt(await api(() => window.cubist.undoScreenPos()), "Undo button");
  assert.equal(await count(), 7, "undo 2: yellow gone");
  await key("Control+z");
  assert.equal(await count(), 6, "undo 3: red gone");
  assert.deepEqual(await depths(), [0, 3]);
  assert.deepEqual(await disabled(), [true, false], "undo disabled, redo enabled");
  await away();
  await page.screenshot({ path: "screenshots/e2e-13-all-undone.png" });

  // Redo them back: Ctrl+Y, the button, Ctrl+Shift+Z.
  await key("Control+y");
  assert.equal(await count(), 7, "redo 1");
  await clickAt(await api(() => window.cubist.redoScreenPos()), "Redo button");
  assert.equal(await count(), 8, "redo 2");
  await key("Control+Shift+Z");
  assert.equal(await count(), 9, "redo 3");
  for (let y = 0; y < 3; y++) assert.equal(await voxel(-5, y, 4), colors[y], `colour of level ${y} restored`);
  assert.deepEqual(await depths(), [3, 0]);

  // Undoing a repaint brings the old colour back.
  await clickAt(await api(() => window.cubist.toolScreenPos("paint")), "Paint tool");
  await clickAt(await api(() => window.cubist.swatchScreenPos(9)), "pink swatch");
  await clickAt(await facePos(-5, 2, 4, "+y"), "top of blue");
  assert.equal(await voxel(-5, 2, 4), 9, "painted pink");
  await key("Control+z");
  assert.equal(await voxel(-5, 2, 4), 7, "undo: blue again");
  await key("Control+y");
  assert.equal(await voxel(-5, 2, 4), 9, "redo: pink again");

  // Undoing a removal brings the block back.
  await clickAt(await facePos(-5, 2, 4, "+y"), "top of the tower", "right");
  assert.equal(await count(), 8);
  await key("Control+z");
  assert.equal(await count(), 9, "undo brought the removed block back");
  assert.equal(await voxel(-5, 2, 4), 9);

  // After undoing, a new edit clears the redo stack. Undo once more (the pink
  // repaint): redo now holds that and the removal just undone above.
  await key("Control+z");
  assert.equal(await voxel(-5, 2, 4), 7, "repaint undone");
  assert.equal(await api(() => window.cubist.redoDepth), 2);
  await clickAt(await api(() => window.cubist.toolScreenPos("place")), "Place tool");
  await clickAt(await floorPos(-8, 4), "floor (-8, 4)");
  assert.equal(await api(() => window.cubist.redoDepth), 0, "new edit cleared redo");
  assert.deepEqual(await disabled(), [false, true]);
  await key("Control+y");
  assert.equal(await voxel(-5, 2, 4), 7, "redo did nothing: the tower top is still blue");
});

// --- Fresh page: mirror mode toggle and plane -----------------------------------
await withApp(async (page) => {
  const api = (expr, ...args) => page.evaluate(expr, ...args);
  const mirror = () => api(() => window.cubist.mirror);
  const pressed = () => page.evaluate(() => document.querySelector('[data-toggle="mirror"]').getAttribute("aria-pressed"));
  const key = async (combo) => {
    await page.keyboard.press(combo);
    await nextFrame(page);
  };
  const away = async () => {
    await page.mouse.move(640, 20);
    await nextFrame(page);
  };
  const drag = async (from, to) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(900); // let damping settle
  };

  assert.equal(await mirror(), false, "mirror starts off");
  assert.equal(await pressed(), "false");

  await key("x");
  assert.equal(await mirror(), true, "X turns mirror on");
  assert.equal(await pressed(), "true", "Mirror button shows pressed");
  // The preview shows on a cell behind the plane, and its copy in front.
  const behind = await api(() => window.cubist.floorScreenPos(-4, 3));
  await page.mouse.move(behind.x, behind.y);
  await nextFrame(page);
  assert.deepEqual(await api(() => window.cubist.previews), [[-4, 0, 3], [3, 0, 3]], "preview and its mirror copy");
  await page.screenshot({ path: "screenshots/e2e-14-mirror-on.png" });

  // Orbit round the plane: swing left, then round to look along it from the front.
  await drag({ x: 760, y: 420 }, { x: 520, y: 400 });
  await away();
  await page.screenshot({ path: "screenshots/e2e-15-mirror-orbit.png" });
  await drag({ x: 760, y: 420 }, { x: 420, y: 380 });
  await away();
  await page.screenshot({ path: "screenshots/e2e-16-mirror-orbit-more.png" });
  assert.equal(await mirror(), true, "orbiting leaves mirror on");
  assert.equal(await api(() => window.cubist.voxelCount), 6, "orbiting didn't edit");

  // The button turns it off and on; Ctrl+X and a held X don't toggle it.
  const btn = await api(() => window.cubist.mirrorToggleScreenPos());
  await page.mouse.click(btn.x, btn.y);
  await nextFrame(page);
  assert.equal(await mirror(), false, "button turns mirror off");
  assert.equal(await pressed(), "false");
  await key("Control+x");
  assert.equal(await mirror(), false, "Ctrl+X doesn't toggle");
  await page.keyboard.down("x");
  await page.keyboard.down("x"); // auto-repeat
  await page.keyboard.up("x");
  await nextFrame(page);
  assert.equal(await mirror(), true, "a held X toggles once");
  await key("Shift+X");
  assert.equal(await mirror(), false, "Shift+X works too");

  // With Mirror off, a click places just one block.
  const floor = await api(() => window.cubist.floorScreenPos(-6, 2));
  assert.ok(floor, "floor (-6, 2) clickable");
  await page.mouse.move(floor.x, floor.y);
  await nextFrame(page);
  assert.deepEqual(await api(() => window.cubist.previews), [[-6, 0, 2]], "one preview cube with Mirror off");
  await page.mouse.click(floor.x, floor.y);
  await nextFrame(page);
  assert.equal(await api(() => window.cubist.getVoxel(-6, 0, 2)), 1, "placed at (-6, 0, 2)");
  assert.equal(await api(() => window.cubist.getVoxel(5, 0, 2)), undefined, "no copy with Mirror off");
  assert.equal(await api(() => window.cubist.voxelCount), 7);
});

// --- Fresh page: mirrored place, paint and remove, each one undo step -------------
await withApp(async (page) => {
  const api = (expr, ...args) => page.evaluate(expr, ...args);
  const count = () => api(() => window.cubist.voxelCount);
  const voxel = (x, y, z) => api(([x, y, z]) => window.cubist.getVoxel(x, y, z), [x, y, z]);
  const pair = (x, y, z) => Promise.all([voxel(x, y, z), voxel(-1 - x, y, z)]);
  const previews = () => api(() => window.cubist.previews);
  const undoDepth = () => api(() => window.cubist.undoDepth);
  const floorPos = (x, z) => api(([x, z]) => window.cubist.floorScreenPos(x, z), [x, z]);
  const facePos = (x, y, z, f) => api(([x, y, z, f]) => window.cubist.faceScreenPos(x, y, z, f), [x, y, z, f]);
  const hover = async (p, what) => {
    assert.ok(p, `${what} is clickable`);
    await page.mouse.move(p.x, p.y);
    await nextFrame(page);
  };
  const clickAt = async (p, what, button = "left") => {
    assert.ok(p, `${what} is clickable`);
    await page.mouse.click(p.x, p.y, { button });
    await nextFrame(page);
  };
  const key = async (combo) => {
    await page.keyboard.press(combo);
    await nextFrame(page);
  };
  const away = async () => {
    await page.mouse.move(640, 20);
    await nextFrame(page);
  };

  await key("x");
  assert.equal(await api(() => window.cubist.mirror), true);

  // Place: click floor (-4, 3), get (-4, 0, 3) and (3, 0, 3); one Ctrl+Z undoes both.
  await clickAt(await floorPos(-4, 3), "floor (-4, 3)");
  assert.deepEqual(await pair(-4, 0, 3), [1, 1], "blocks at (-4, 0, 3) and (3, 0, 3)");
  assert.equal(await count(), 8);
  assert.equal(await undoDepth(), 1, "the pair is one edit");
  await away();
  await page.screenshot({ path: "screenshots/e2e-17-mirror-placed.png" });
  await key("Control+z");
  assert.deepEqual(await pair(-4, 0, 3), [undefined, undefined], "one undo removed both");
  assert.equal(await count(), 6);
  await key("Control+y");
  assert.deepEqual(await pair(-4, 0, 3), [1, 1], "one redo brought both back");

  // Stack on it: the preview shows both cubes, the click fills both.
  const top = await facePos(-4, 0, 3, "+y");
  await hover(top, "top of (-4, 0, 3)");
  assert.deepEqual(await previews(), [[-4, 1, 3], [3, 1, 3]], "preview on top of both");
  await page.screenshot({ path: "screenshots/e2e-18-mirror-preview.png" });
  await clickAt(top, "top of (-4, 0, 3)");
  assert.deepEqual(await pair(-4, 1, 3), [1, 1], "stacked on both sides");

  // Paint: both blocks of a pair turn sky blue, and the starter's red block takes
  // its reflection (the green block at x = -1) along with it.
  await clickAt(await api(() => window.cubist.toolScreenPos("paint")), "Paint tool");
  await clickAt(await api(() => window.cubist.swatchScreenPos(6)), "sky swatch");
  const side = await facePos(3, 1, 3, "+y");
  await hover(side, "top of (3, 1, 3)");
  assert.deepEqual(await previews(), [[3, 1, 3], [-4, 1, 3]], "paint preview wraps both blocks");
  await clickAt(side, "top of (3, 1, 3)");
  assert.deepEqual(await pair(3, 1, 3), [6, 6], "both painted sky");
  await clickAt(await api(() => window.cubist.swatchScreenPos(9)), "pink swatch");
  await clickAt(await facePos(0, 0, 0, "+y"), "top of the red block");
  assert.deepEqual(await pair(0, 0, 0), [9, 9], "red and its reflection (green) both pink");
  await key("Control+z");
  assert.deepEqual(await pair(0, 0, 0), [0, 4], "undo restores red and green");
  await key("Control+y");

  // Paint never creates a copy: the purple block at (3, 0, 2) has nothing at (-4, 0, 2).
  await clickAt(await facePos(3, 0, 2, "+y"), "top of the purple block");
  assert.deepEqual(await pair(3, 0, 2), [9, undefined], "lone block painted, no copy made");
  await away();
  await page.screenshot({ path: "screenshots/e2e-19-mirror-painted.png" });

  // Remove: right-clicking one side takes its reflection too; undo brings both back.
  const before = await count();
  await clickAt(await facePos(-4, 1, 3, "+y"), "top of (-4, 1, 3)", "right");
  assert.deepEqual(await pair(-4, 1, 3), [undefined, undefined], "removed both");
  assert.equal(await count(), before - 2);
  await key("Control+z");
  assert.deepEqual(await pair(-4, 1, 3), [6, 6], "undo brought both back, still sky");
  assert.equal(await count(), before);
});

// --- Fresh page: the Fill tool (paint bucket) ----------------------------------------
await withApp(async (page) => {
  const api = (expr, ...args) => page.evaluate(expr, ...args);
  const count = () => api(() => window.cubist.voxelCount);
  const voxel = (x, y, z) => api(([x, y, z]) => window.cubist.getVoxel(x, y, z), [x, y, z]);
  const floorPos = (x, z) => api(([x, z]) => window.cubist.floorScreenPos(x, z), [x, z]);
  const facePos = (x, y, z, f) => api(([x, y, z, f]) => window.cubist.faceScreenPos(x, y, z, f), [x, y, z, f]);
  const undoDepth = () => api(() => window.cubist.undoDepth);
  const clickAt = async (p, what, button = "left") => {
    assert.ok(p, `${what} is clickable`);
    await page.mouse.click(p.x, p.y, { button });
    await nextFrame(page);
  };
  const ui = async (expr, arg, what) => clickAt(await api(expr, arg), what);
  const key = async (combo) => {
    await page.keyboard.press(combo);
    await nextFrame(page);
  };
  const away = async () => {
    await page.mouse.move(640, 20);
    await nextFrame(page);
  };
  const WALL_X = [-6, -5, -4];
  /** Colours of the wall on one side: x = -6…-4, or (mirrored) 3…5; two rows, z = 5. */
  const wallColors = async (side = "left") => {
    const out = [];
    for (const x of WALL_X) for (const y of [0, 1]) out.push(await voxel(side === "left" ? x : -1 - x, y, 5));
    return out;
  };
  const all = (c) => Array(6).fill(c);
  const sortCells = (cells) => cells.map((c) => c.join(",")).sort();

  // With Mirror on, build a yellow 3 x 2 wall at z = 5; its copy goes up at x = 3…5.
  await key("x");
  await ui((c) => window.cubist.swatchScreenPos(c), 2, "yellow swatch");
  for (const x of WALL_X) await clickAt(await floorPos(x, 5), `floor (${x}, 5)`);
  for (const x of WALL_X) await clickAt(await facePos(x, 0, 5, "+y"), `top of (${x}, 0, 5)`);
  // A blue block on the wall's left end (and its copy), to show where a fill stops.
  await ui((c) => window.cubist.swatchScreenPos(c), 7, "blue swatch");
  await clickAt(await facePos(-6, 1, 5, "+y"), "top of (-6, 1, 5)");
  assert.deepEqual(await wallColors("left"), all(2), "left wall is yellow");
  assert.deepEqual(await wallColors("right"), all(2), "mirrored wall is yellow");
  assert.equal(await count(), 6 + 14, "two walls of six, plus two blue blocks");
  await key("x"); // Mirror off for the first fill

  // Fill tool: one click turns the whole left wall pink.
  await ui((t) => window.cubist.toolScreenPos(t), "fill", "Fill tool");
  assert.equal(await api(() => window.cubist.tool), "fill", "Fill selected");
  await ui((c) => window.cubist.swatchScreenPos(c), 9, "pink swatch");
  const front = await facePos(-5, 0, 5, "+z");
  assert.ok(front, "front of the wall is clickable");
  await page.mouse.move(front.x, front.y);
  await nextFrame(page);
  // The preview outlines all six wall blocks (hovered one first), and not the blue block.
  const shown = await api(() => window.cubist.previews);
  assert.deepEqual(shown[0], [-5, 0, 5], "hovered block first");
  assert.deepEqual(sortCells(shown), sortCells(WALL_X.flatMap((x) => [[x, 0, 5], [x, 1, 5]])), "preview covers the whole wall");
  await page.screenshot({ path: "screenshots/e2e-20-fill-before.png" });
  // A lone block (the blue one on top) previews just itself.
  const blue = await facePos(-6, 2, 5, "+y");
  await page.mouse.move(blue.x, blue.y);
  await nextFrame(page);
  assert.deepEqual(await api(() => window.cubist.previews), [[-6, 2, 5]], "lone block: just that one");
  await page.screenshot({ path: "screenshots/e2e-20b-fill-lone.png" });
  await page.mouse.move(front.x, front.y);
  await nextFrame(page);
  const depth = await undoDepth();
  await clickAt(front, "front of (-5, 0, 5)");
  assert.deepEqual(await wallColors("left"), all(9), "one click filled all six pink");
  assert.equal(await voxel(-6, 2, 5), 7, "the blue block on top is untouched");
  assert.deepEqual(await wallColors("right"), all(2), "the other wall isn't joined, so stays yellow");
  assert.equal(await count(), 20, "filling adds and removes nothing");
  assert.equal(await undoDepth(), depth + 1, "the fill is one edit");
  await away();
  await page.screenshot({ path: "screenshots/e2e-21-fill-pink.png" });

  // One Ctrl+Z puts the whole wall back to yellow; Ctrl+Y fills it again.
  await key("Control+z");
  assert.deepEqual(await wallColors("left"), all(2), "one undo: all yellow again");
  await key("Control+y");
  assert.deepEqual(await wallColors("left"), all(9), "redo: pink again");
  await key("Control+z");

  // With Mirror on, the preview covers both walls; one click fills both; one undo restores both.
  await key("x");
  const both = await facePos(-5, 0, 5, "+z");
  await page.mouse.move(both.x, both.y);
  await nextFrame(page);
  assert.equal((await api(() => window.cubist.previews)).length, 12, "mirrored preview: both walls");
  await page.screenshot({ path: "screenshots/e2e-21b-fill-preview-mirrored.png" });
  await clickAt(both, "front of (-5, 0, 5)");
  assert.deepEqual(await wallColors("left"), all(9), "left wall pink");
  assert.deepEqual(await wallColors("right"), all(9), "mirrored wall pink too");
  assert.deepEqual([await voxel(-6, 2, 5), await voxel(5, 2, 5)], [7, 7], "blue blocks untouched");
  await away();
  await page.screenshot({ path: "screenshots/e2e-22-fill-mirrored.png" });
  await key("Control+z");
  assert.deepEqual([await wallColors("left"), await wallColors("right")], [all(2), all(2)], "one undo: both yellow");

  // Filling the floor does nothing; right-click still removes with Fill selected.
  const before = await undoDepth();
  await clickAt(await floorPos(-8, 2), "floor (-8, 2)");
  assert.equal(await undoDepth(), before, "filling the floor isn't an edit");
  await clickAt(await facePos(-6, 2, 5, "+y"), "top of the blue block", "right");
  assert.deepEqual([await voxel(-6, 2, 5), await voxel(5, 2, 5)], [undefined, undefined], "right-click removed both blues");
});

// --- Fresh page: Save and Open -------------------------------------------------------
const tmp = mkdtempSync(join(tmpdir(), "cubist-e2e-"));
try {
  await withApp(async (page) => {
    const api = (expr, ...args) => page.evaluate(expr, ...args);
    const voxels = () => api(() => window.cubist.voxels());
    const undoDepth = () => api(() => window.cubist.undoDepth);
    const floorPos = (x, z) => api(([x, z]) => window.cubist.floorScreenPos(x, z), [x, z]);
    const facePos = (x, y, z, f) => api(([x, y, z, f]) => window.cubist.faceScreenPos(x, y, z, f), [x, y, z, f]);
    const clickAt = async (p, what) => {
      assert.ok(p, `${what} is clickable`);
      await page.mouse.click(p.x, p.y);
      await nextFrame(page);
    };
    const key = async (combo) => {
      await page.keyboard.press(combo);
      await nextFrame(page);
    };
    const away = async () => {
      await page.mouse.move(640, 20);
      await nextFrame(page);
    };
    /** Waits until the message reads `text` exactly. */
    const message = (text) => page.waitForFunction((t) => window.cubist.message === t, text, { timeout: 5000 });
    // Keep one file-chooser listener for the whole page. Playwright only intercepts
    // the picker while something listens, and toggles that without waiting as
    // listeners come and go; a key press racing the toggle loses its picker.
    page.on("filechooser", () => {});
    const starter = await voxels();

    // Build something: a red block with yellow on it, and a mirrored blue pair.
    await clickAt(await api(() => window.cubist.swatchScreenPos(0)), "red swatch");
    await clickAt(await floorPos(-4, 3), "floor (-4, 3)");
    await clickAt(await api(() => window.cubist.swatchScreenPos(2)), "yellow swatch");
    await clickAt(await facePos(-4, 0, 3, "+y"), "top of red");
    await key("x");
    await clickAt(await api(() => window.cubist.swatchScreenPos(7)), "blue swatch");
    await clickAt(await floorPos(-3, 5), "floor (-3, 5)");
    await key("x");
    const built = await voxels();
    assert.equal(built.length, 10, "six starter blocks plus four");

    // Save button: downloads model.cubist holding exactly these blocks.
    const savePos = await api(() => window.cubist.saveScreenPos());
    const [download] = await Promise.all([page.waitForEvent("download"), page.mouse.click(savePos.x, savePos.y)]);
    assert.equal(download.suggestedFilename(), "model.cubist");
    const saved = join(tmp, "model.cubist");
    await download.saveAs(saved);
    const data = JSON.parse(readFileSync(saved, "utf8"));
    assert.equal(data.format, "cubist");
    assert.deepEqual(data.voxels, built, "the file lists the same blocks");
    await message("Saved model.cubist (10 blocks)");
    await away();
    await page.screenshot({ path: "screenshots/e2e-23-saved.png" });

    // Ctrl+S saves too.
    const [again] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Control+s")]);
    assert.equal(again.suggestedFilename(), "model.cubist", "Ctrl+S downloads as well");

    // Reload (autosave keeps the model), then New for an empty page to open the file into.
    await page.reload();
    await page.waitForSelector("body[data-ready='1']", { timeout: 15000 });
    await nextFrame(page);
    assert.deepEqual(await voxels(), built, "autosave kept the model through the reload");
    await clickAt(await api(() => window.cubist.newScreenPos()), "New button");
    assert.deepEqual(await voxels(), [], "New: an empty model");
    assert.notDeepEqual(built, starter);

    // Open button: the file picker comes up; choosing the file brings the blocks back.
    const openPos = await api(() => window.cubist.openScreenPos());
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.mouse.click(openPos.x, openPos.y)]);
    const depthBefore = await undoDepth();
    await chooser.setFiles(saved);
    await message("Opened model.cubist (10 blocks)");
    assert.deepEqual(await voxels(), built, "same blocks back from the file");
    assert.equal(await undoDepth(), depthBefore + 1, "opening is one edit");
    await away();
    await page.screenshot({ path: "screenshots/e2e-24-opened.png" });

    // One Ctrl+Z goes back to the model from before Open; Ctrl+Y opens it again.
    await key("Control+z");
    assert.deepEqual(await voxels(), [], "undo: the (empty) model from before Open");
    await key("Control+y");
    assert.deepEqual(await voxels(), built, "redo: the opened model again");

    // Ctrl+O also shows the picker. Open a one-block file with it.
    const tiny = join(tmp, "tiny.cubist");
    writeFileSync(tiny, JSON.stringify({ format: "cubist", version: 1, voxels: [[0, 0, 0, 3]] }));
    const [chooser2] = await Promise.all([page.waitForEvent("filechooser"), page.keyboard.press("Control+o")]);
    await chooser2.setFiles(tiny);
    await message("Opened tiny.cubist (1 block)");
    assert.deepEqual(await voxels(), [[0, 0, 0, 3]]);

    // No picker at all: set a file on the hidden input, as a scripted take can.
    const selector = await api(() => window.cubist.openInputSelector);
    await page.setInputFiles(selector, saved);
    await page.waitForFunction(() => window.cubist.voxelCount === 10);
    assert.deepEqual(await voxels(), built, "opened through the hidden input");
    const depth = await undoDepth();

    // Broken files: a short message, and the model and history stay as they were.
    const broken = join(tmp, "notes.cubist");
    writeFileSync(broken, "these are not blocks");
    await page.setInputFiles(selector, broken);
    await message("Couldn't open notes.cubist: it isn't a Cubist file");
    assert.equal(await api(() => window.cubist.messageIsError), true, "shown as an error");
    assert.deepEqual(await voxels(), built, "model untouched");
    assert.equal(await undoDepth(), depth, "nothing to undo from a broken file");
    await away();
    await page.screenshot({ path: "screenshots/e2e-25-broken-file.png" });

    const newer = join(tmp, "future.cubist");
    writeFileSync(newer, JSON.stringify({ format: "cubist", version: 9, voxels: [] }));
    await page.setInputFiles(selector, newer);
    await message("Couldn't open future.cubist: it was saved by a newer Cubist (file version 9)");
    const outside = join(tmp, "outside.cubist");
    writeFileSync(outside, JSON.stringify({ format: "cubist", version: 1, voxels: [[0, 0, 0, 1], [40, 0, 0, 1]] }));
    await page.setInputFiles(selector, outside);
    await message("Couldn't open outside.cubist: block 2 (40, 0, 0) is outside the grid");
    assert.deepEqual(await voxels(), built, "still untouched");
  });

  // --- Fresh page: Export OBJ ----------------------------------------------------------
  await withApp(async (page) => {
    const api = (expr, ...args) => page.evaluate(expr, ...args);
    const message = (text) => page.waitForFunction((t) => window.cubist.message === t, text, { timeout: 5000 });
    const { faces, triangles } = await api(() => window.cubist.meshStats);

    // The button downloads model.zip with model.obj and model.mtl inside.
    const pos = await api(() => window.cubist.exportScreenPos());
    const [download] = await Promise.all([page.waitForEvent("download"), page.mouse.click(pos.x, pos.y)]);
    assert.equal(download.suggestedFilename(), "model.zip");
    const zipPath = join(tmp, "model.zip");
    await download.saveAs(zipPath);
    const files = readStoredZip(readFileSync(zipPath));
    assert.deepEqual([...files.keys()], ["model.obj", "model.mtl", "model.png"], "OBJ, MTL and palette texture in the zip");
    const obj = files.get("model.obj").toString("utf8");
    const mtl = files.get("model.mtl").toString("utf8");
    const faceLines = obj.split("\n").filter((l) => l.startsWith("f "));
    assert.equal(faceLines.length, faces, "the OBJ has the faces the mesh view counts");
    assert.ok(obj.includes("mtllib model.mtl"));
    assert.equal(mtl.split("newmtl ").length - 1, 16, "one material per palette colour");
    assert.equal(mtl.split("map_Kd model.png").length - 1, 16, "each takes its colour from the texture");
    assert.equal(files.get("model.png").readUInt32BE(0), 0x89504e47, "model.png is a PNG");
    await message(`Exported model.zip (${faces} faces, ${triangles} triangles)`);
    await page.mouse.move(640, 20);
    await nextFrame(page);
    await page.screenshot({ path: "screenshots/e2e-26-exported.png" });

    // An empty model: a message, and no download.
    const empty = join(tmp, "empty.cubist");
    writeFileSync(empty, JSON.stringify({ format: "cubist", version: 1, voxels: [] }));
    await page.setInputFiles(await api(() => window.cubist.openInputSelector), empty);
    await page.waitForFunction(() => window.cubist.voxelCount === 0);
    let downloaded = false;
    page.once("download", () => (downloaded = true));
    await page.mouse.click(pos.x, pos.y);
    await message("Nothing to export: the model is empty");
    await page.waitForTimeout(300);
    assert.equal(downloaded, false, "no download for an empty model");
  });
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// --- Fresh browser: autosave and New --------------------------------------------------
await withApp(async (page) => {
  const api = (expr, ...args) => page.evaluate(expr, ...args);
  const voxels = () => api(() => window.cubist.voxels());
  const floorPos = (x, z) => api(([x, z]) => window.cubist.floorScreenPos(x, z), [x, z]);
  const facePos = (x, y, z, f) => api(([x, y, z, f]) => window.cubist.faceScreenPos(x, y, z, f), [x, y, z, f]);
  const clickAt = async (p, what) => {
    assert.ok(p, `${what} is clickable`);
    await page.mouse.click(p.x, p.y);
    await nextFrame(page);
  };
  const reload = async () => {
    await page.reload();
    await page.waitForSelector("body[data-ready='1']", { timeout: 15000 });
    await nextFrame(page);
  };
  const message = (text) => page.waitForFunction((t) => window.cubist.message === t, text, { timeout: 5000 });

  // A first visit: the starter shape, nothing restored.
  assert.equal(await api(() => window.cubist.restoredFromAutosave), false, "first visit: nothing to restore");
  assert.equal(await api(() => window.cubist.voxelCount), 6, "first visit: the starter shape");

  // Build a few blocks: a teal pair (mirrored) and a pink one on top of one of them.
  await page.keyboard.press("x");
  await clickAt(await api(() => window.cubist.swatchScreenPos(5)), "teal swatch");
  await clickAt(await floorPos(-4, 3), "floor (-4, 3)");
  await page.keyboard.press("x");
  await clickAt(await api(() => window.cubist.swatchScreenPos(9)), "pink swatch");
  await clickAt(await facePos(-4, 0, 3, "+y"), "top of (-4, 0, 3)");
  const built = await voxels();
  assert.equal(built.length, 9);
  await page.mouse.move(640, 20);
  await nextFrame(page);
  await page.screenshot({ path: "screenshots/e2e-27-before-refresh.png" });

  // Refresh: still there, with a note saying so.
  await reload();
  assert.deepEqual(await voxels(), built, "the blocks survived the refresh");
  assert.equal(await api(() => window.cubist.restoredFromAutosave), true);
  await message("Restored your model (9 blocks)");
  await page.mouse.move(640, 20);
  await nextFrame(page);
  await page.screenshot({ path: "screenshots/e2e-28-after-refresh.png" });
  assert.equal(await api(() => window.cubist.undoDepth), 0, "undo history starts fresh after a refresh");

  // New: an empty model; Ctrl+Z brings the old one back; a second New on empty says so.
  const newPos = await api(() => window.cubist.newScreenPos());
  await clickAt(newPos, "New button");
  assert.deepEqual(await voxels(), [], "New empties the model");
  await message("New model (Ctrl+Z brings the old one back)");
  await page.keyboard.press("Control+z");
  await nextFrame(page);
  assert.deepEqual(await voxels(), built, "Ctrl+Z after New brings it back");
  await page.keyboard.press("Control+y");
  await nextFrame(page);
  await clickAt(newPos, "New button");
  await message("The model is already empty");

  // An empty model is kept as empty through a refresh (not swapped for the starter shape).
  await reload();
  assert.deepEqual(await voxels(), [], "still empty after a refresh");
  await message("Restored your model (0 blocks)");

  // A damaged saved model is ignored: the page starts with the starter shape.
  await api(() => localStorage.setItem("cubist.autosave", "{ damaged"));
  await reload();
  assert.equal(await api(() => window.cubist.restoredFromAutosave), false, "damaged entry not restored");
  assert.equal(await api(() => window.cubist.voxelCount), 6, "starter shape instead");
});

console.log("e2e: all checks passed");
