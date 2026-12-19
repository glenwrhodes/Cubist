// Shared helper for headless runs: serves the built app (dist/) with Vite
// preview, opens it in the Chrome already installed on this PC (playwright-core,
// channel "chrome", headless), runs `fn(page)`, then closes everything.
import { preview } from "vite";
import { chromium } from "playwright-core";

export async function withApp(fn, { width = 1280, height = 720 } = {}) {
  const server = await preview({ preview: { port: 4317, strictPort: false, open: false } });
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("Preview server has no URL");

  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(url);
    await page.waitForSelector("body[data-ready='1']", { timeout: 15000 });
    await nextFrame(page);
    await fn(page);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.httpServer.close(resolve));
  }
  if (errors.length) {
    console.error("Page errors:\n" + errors.join("\n"));
    process.exitCode = 1;
  }
}

/** Waits for two animation frames, so hover and mesh updates have been drawn. */
export function nextFrame(page) {
  return page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
