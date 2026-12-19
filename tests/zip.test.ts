import { describe, expect, it } from "vitest";
import { crc32, zipStore } from "../src/core/zip";

const enc = new TextEncoder();
const dec = new TextDecoder();

/** A small reader for stored zips: follows the end record to the central directory, then each local header. */
function readZip(zip: Uint8Array): { name: string; text: string; crc: number }[] {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  const centralSize = view.getUint32(end + 12, true);
  let p = view.getUint32(end + 16, true);
  expect(p + centralSize).toBe(end);
  const files = [];
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(p, true)).toBe(0x02014b50);
    expect(view.getUint16(p + 10, true)).toBe(0); // stored
    const crc = view.getUint32(p + 16, true);
    const size = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const local = view.getUint32(p + 42, true);
    const name = dec.decode(zip.subarray(p + 46, p + 46 + nameLen));
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    expect(view.getUint32(local + 14, true)).toBe(crc);
    const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    files.push({ name, text: dec.decode(zip.subarray(dataStart, dataStart + size)), crc });
    p += 46 + nameLen;
  }
  return files;
}

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(enc.encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe("zipStore", () => {
  it("writes files that read back with the right names, contents and checksums", () => {
    const zip = zipStore([
      { name: "model.obj", data: "v 0 0 0\n" },
      { name: "model.mtl", data: "newmtl red\nKd 1 0 0\n" },
    ], new Date(2026, 11, 19, 14, 30, 0));
    const files = readZip(zip);
    expect(files.map((f) => f.name)).toEqual(["model.obj", "model.mtl"]);
    expect(files[0].text).toBe("v 0 0 0\n");
    expect(files[1].text).toBe("newmtl red\nKd 1 0 0\n");
    for (const f of files) expect(f.crc).toBe(crc32(enc.encode(f.text)));
  });

  it("stores the date and time in the zip's own format", () => {
    const zip = zipStore([{ name: "a.txt", data: "a" }], new Date(2026, 11, 19, 14, 30, 10));
    const view = new DataView(zip.buffer);
    expect(view.getUint16(10, true)).toBe((14 << 11) | (30 << 5) | 5); // time
    expect(view.getUint16(12, true)).toBe(((2026 - 1980) << 9) | (12 << 5) | 19); // date
  });
});
