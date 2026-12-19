import { expect } from "vitest";
import { crc32 } from "../src/core/zip";

/**
 * A small PNG reader for the tests: checks the signature and every chunk's
 * CRC, inflates stored deflate blocks (what our encoder writes), checks the
 * zlib Adler-32, and undoes the "none" row filter. 8-bit RGB only.
 */
export function decodePng(png: Uint8Array): { width: number; height: number; chunks: string[]; pixel(x: number, y: number): number } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  expect(Array.from(png.subarray(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunks: string[] = [];
  let width = 0;
  let height = 0;
  const idat: number[] = [];
  for (let p = 8; p < png.length; ) {
    const len = view.getUint32(p);
    const type = String.fromCharCode(...png.subarray(p + 4, p + 8));
    const data = png.subarray(p + 8, p + 8 + len);
    expect(view.getUint32(p + 8 + len), `${type} CRC`).toBe(crc32(png.subarray(p + 4, p + 8 + len)));
    chunks.push(type);
    if (type === "IHDR") {
      width = view.getUint32(p + 8);
      height = view.getUint32(p + 12);
      expect(Array.from(data.subarray(8))).toEqual([8, 2, 0, 0, 0]);
    }
    if (type === "IDAT") idat.push(...data);
    p += 12 + len;
  }

  const z = Uint8Array.from(idat);
  expect(((z[0] << 8) | z[1]) % 31).toBe(0);
  const raw: number[] = [];
  let p = 2;
  for (let final = 0; !final; ) {
    final = z[p] & 1;
    expect(z[p] >> 1, "stored block").toBe(0);
    const len = z[p + 1] | (z[p + 2] << 8);
    expect(len ^ (z[p + 3] | (z[p + 4] << 8))).toBe(0xffff);
    raw.push(...z.subarray(p + 5, p + 5 + len));
    p += 5 + len;
  }
  let a = 1, b = 0;
  for (const x of raw) {
    a = (a + x) % 65521;
    b = (b + a) % 65521;
  }
  expect(new DataView(z.buffer, z.byteOffset).getUint32(p)).toBe(((b << 16) | a) >>> 0);
  expect(raw.length).toBe(height * (1 + width * 3));

  return {
    width,
    height,
    chunks,
    pixel(x, y) {
      const row = y * (1 + width * 3);
      expect(raw[row]).toBe(0); // filter: none
      const i = row + 1 + x * 3;
      return (raw[i] << 16) | (raw[i + 1] << 8) | raw[i + 2];
    },
  };
}
