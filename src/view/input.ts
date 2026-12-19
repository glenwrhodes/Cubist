/** How far (in CSS pixels) the pointer may move between press and release and still count as a click. */
export const CLICK_SLOP = 5;

/**
 * Tells clicks from drags: a release counts as a click only if it's the same
 * button and the pointer moved no more than CLICK_SLOP since the press.
 * DOM-free so it can be tested.
 */
export class ClickTracker {
  private pressed: { x: number; y: number; button: number } | null = null;

  press(x: number, y: number, button: number): void {
    this.pressed = { x, y, button };
  }

  /** Returns true if this release completes a click. */
  release(x: number, y: number, button: number): boolean {
    const p = this.pressed;
    this.pressed = null;
    return !!p && p.button === button && Math.hypot(x - p.x, y - p.y) <= CLICK_SLOP;
  }
}

export interface PointerHandlers {
  /** button: 0 = left, 2 = right. */
  click(button: number, clientX: number, clientY: number): void;
  move(clientX: number, clientY: number): void;
  leave(): void;
}

/** Wires pointer events on the canvas. Drags are left to the orbit controls. */
export function attachPointerInput(canvas: HTMLElement, on: PointerHandlers): void {
  const clicks = new ClickTracker();
  canvas.addEventListener("pointerdown", (e) => clicks.press(e.clientX, e.clientY, e.button));
  canvas.addEventListener("pointerup", (e) => {
    if (clicks.release(e.clientX, e.clientY, e.button)) on.click(e.button, e.clientX, e.clientY);
  });
  canvas.addEventListener("pointermove", (e) => on.move(e.clientX, e.clientY));
  canvas.addEventListener("pointerleave", () => on.leave());
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
}
