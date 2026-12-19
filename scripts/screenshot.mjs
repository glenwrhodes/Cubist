// Headless screenshot of the built app.
//
//   npm run screenshot -- [out.png] [--orbit]
//   --orbit  drags across the canvas first, to check the camera orbits
import { withApp } from "./browser.mjs";

const args = process.argv.slice(2);
const orbit = args.includes("--orbit");
const out = args.find((a) => !a.startsWith("--")) ?? "screenshots/latest.png";

await withApp(async (page) => {
  if (orbit) {
    await page.mouse.move(640, 360);
    await page.mouse.down();
    await page.mouse.move(380, 300, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(800); // let damping settle
  }
  await page.screenshot({ path: out });
  console.log(`Saved ${out}`);
});
