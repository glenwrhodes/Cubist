import { describe, expect, it } from "vitest";
import { blocksBrowserDefault, shortcutFor, type KeyPress } from "../src/ui/shortcuts";

const press = (key: string, mods: Partial<KeyPress> = {}): KeyPress => ({
  key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, repeat: false, ...mods,
});

describe("shortcutFor", () => {
  it("Ctrl+Z undoes; Ctrl+Y and Ctrl+Shift+Z redo", () => {
    expect(shortcutFor(press("z", { ctrlKey: true }))).toBe("undo");
    expect(shortcutFor(press("y", { ctrlKey: true }))).toBe("redo");
    // With Shift held the browser reports a capital Z.
    expect(shortcutFor(press("Z", { ctrlKey: true, shiftKey: true }))).toBe("redo");
  });

  it("accepts Cmd on a Mac and lets held keys repeat", () => {
    expect(shortcutFor(press("z", { metaKey: true }))).toBe("undo");
    expect(shortcutFor(press("z", { ctrlKey: true, repeat: true }))).toBe("undo");
  });

  it("M toggles the mesh view, but not while held or with a modifier", () => {
    expect(shortcutFor(press("m"))).toBe("mesh");
    expect(shortcutFor(press("M", { shiftKey: true }))).toBe("mesh");
    expect(shortcutFor(press("m", { repeat: true }))).toBeNull();
    expect(shortcutFor(press("m", { ctrlKey: true }))).toBeNull();
  });

  it("X toggles mirror mode, but not while held or with a modifier (Ctrl+X stays cut)", () => {
    expect(shortcutFor(press("x"))).toBe("mirror");
    expect(shortcutFor(press("X", { shiftKey: true }))).toBe("mirror");
    expect(shortcutFor(press("x", { repeat: true }))).toBeNull();
    expect(shortcutFor(press("x", { ctrlKey: true }))).toBeNull();
    expect(shortcutFor(press("x", { altKey: true }))).toBeNull();
  });

  it("Ctrl+S saves and Ctrl+O opens, once per press; the browser never gets them", () => {
    expect(shortcutFor(press("s", { ctrlKey: true }))).toBe("save");
    expect(shortcutFor(press("o", { metaKey: true }))).toBe("open");
    // Held: no action, but still kept from the browser (no Save page dialog).
    expect(shortcutFor(press("s", { ctrlKey: true, repeat: true }))).toBeNull();
    expect(blocksBrowserDefault(press("s", { ctrlKey: true, repeat: true }))).toBe(true);
    expect(blocksBrowserDefault(press("o", { ctrlKey: true }))).toBe(true);
    // Plain S and O, Ctrl+Shift+S and Alt combos are left alone.
    expect(shortcutFor(press("s"))).toBeNull();
    expect(shortcutFor(press("S", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(blocksBrowserDefault(press("s"))).toBe(false);
    expect(blocksBrowserDefault(press("S", { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(blocksBrowserDefault(press("z", { ctrlKey: true }))).toBe(false);
  });

  it("ignores everything else", () => {
    expect(shortcutFor(press("z"))).toBeNull();
    expect(shortcutFor(press("z", { ctrlKey: true, altKey: true }))).toBeNull();
    expect(shortcutFor(press("y", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(shortcutFor(press("a", { ctrlKey: true }))).toBeNull();
  });
});
