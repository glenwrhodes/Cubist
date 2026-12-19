import { describe, expect, it } from "vitest";
import { encodePng } from "../src/core/png";
import { decodePng } from "./pngDecode";

describe("encodePng", () => {
  it("writes an sRGB-tagged RGB PNG that reads back pixel for pixel", () => {
    const rgb = new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 18, 52, 86]); // 2 x 2
    const img = decodePng(encodePng(2, 2, rgb));
    expect(img.chunks).toEqual(["IHDR", "sRGB", "IDAT", "IEND"]);
    expect([img.width, img.height]).toEqual([2, 2]);
    expect([img.pixel(0, 0), img.pixel(1, 0), img.pixel(0, 1), img.pixel(1, 1)]).toEqual([0xff0000, 0x00ff00, 0x0000ff, 0x123456]);
  });

  it("splits big images into several stored blocks", () => {
    const w = 200, h = 200; // 120,200 bytes of rows: two 64 KB blocks
    const rgb = new Uint8Array(w * h * 3).map((_, i) => i % 251);
    const img = decodePng(encodePng(w, h, rgb));
    const at = (x: number, y: number) => (y * w + x) * 3;
    expect(img.pixel(199, 199)).toBe((rgb[at(199, 199)] << 16) | (rgb[at(199, 199) + 1] << 8) | rgb[at(199, 199) + 2]);
  });

  it("refuses the wrong number of bytes", () => {
    expect(() => encodePng(2, 2, new Uint8Array(5))).toThrow("Expected 12 bytes");
  });
});
