// Headless screenshot of the built app, using the Chrome already installed on
// this PC (playwright-core, channel "chrome"). Serves dist/ with Vite preview,
// takes the shot, then shuts the server down. Nothing is left running.
//
//   npm run build && npm run screenshot -- [out.png] [--orbit]
//   --orbit  drags across the canvas first, to check the camera orbits
import { preview } from "vite";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const orbit = args.includes("--orbit");
const out = args.find((a) => !a.startsWith("--")) ?? "screenshots/latest.png";

const server = await preview({ preview: { port: 4317, strictPort: false, open: false } });
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error("Preview server has no URL");

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto(url);
  await page.waitForSelector("body[data-ready='1']", { timeout: 15000 });
  await page.waitForTimeout(300);
  if (orbit) {
    await page.mouse.move(640, 360);
    await page.mouse.down();
    await page.mouse.move(380, 300, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(800); // let damping settle
  }
  await page.screenshot({ path: out });
  console.log(`Saved ${out}`);
  if (errors.length) {
    console.error("Page errors:\n" + errors.join("\n"));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
