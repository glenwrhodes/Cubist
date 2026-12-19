import { describe, expect, it } from "vitest";
import { CLICK_SLOP, ClickTracker } from "../src/view/input";

describe("ClickTracker", () => {
  it("counts a press and release in place as a click", () => {
    const t = new ClickTracker();
    t.press(100, 100, 0);
    expect(t.release(100, 100, 0)).toBe(true);
  });

  it("allows a small wobble but not a drag", () => {
    const t = new ClickTracker();
    t.press(100, 100, 2);
    expect(t.release(100 + CLICK_SLOP, 100, 2)).toBe(true);
    t.press(100, 100, 0);
    expect(t.release(130, 110, 0)).toBe(false);
  });

  it("ignores a release of a different button, or with no press", () => {
    const t = new ClickTracker();
    t.press(50, 50, 0);
    expect(t.release(50, 50, 2)).toBe(false);
    expect(t.release(50, 50, 0)).toBe(false);
  });
});
