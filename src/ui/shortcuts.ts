export type Shortcut = "undo" | "redo" | "mesh" | "mirror";

/** The parts of a KeyboardEvent the shortcuts look at. */
export interface KeyPress {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  repeat: boolean;
}

/**
 * Maps a key press to an action. Ctrl (or Cmd) + Z undoes; Ctrl+Y or
 * Ctrl+Shift+Z redoes (held keys repeat). M toggles the mesh view and X
 * toggles mirror mode (neither repeats while held).
 */
export function shortcutFor(e: KeyPress): Shortcut | null {
  const key = e.key.toLowerCase();
  if (e.altKey) return null;
  if (e.ctrlKey || e.metaKey) {
    if (key === "z") return e.shiftKey ? "redo" : "undo";
    if (key === "y" && !e.shiftKey) return "redo";
    return null;
  }
  if (e.repeat) return null;
  if (key === "m") return "mesh";
  if (key === "x") return "mirror";
  return null;
}

/** Listens for the shortcuts on the window and runs the matching action. */
export function attachShortcuts(actions: Record<Shortcut, () => void>): void {
  window.addEventListener("keydown", (e) => {
    const action = shortcutFor(e);
    if (!action) return;
    e.preventDefault(); // e.g. stop Ctrl+Y opening the browser's history
    actions[action]();
  });
}
