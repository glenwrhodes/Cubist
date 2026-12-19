export type Shortcut = "undo" | "redo" | "mesh" | "mirror" | "save" | "open";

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
 * Ctrl+Shift+Z redoes (held keys repeat). Ctrl+S saves and Ctrl+O opens (not
 * repeated while held, so holding them doesn't download or prompt again and
 * again). M toggles the mesh view and X toggles mirror mode (no repeat).
 */
export function shortcutFor(e: KeyPress): Shortcut | null {
  const key = e.key.toLowerCase();
  if (e.altKey) return null;
  if (e.ctrlKey || e.metaKey) {
    if (key === "z") return e.shiftKey ? "redo" : "undo";
    if (key === "y" && !e.shiftKey) return "redo";
    if (e.shiftKey || e.repeat) return null;
    if (key === "s") return "save";
    if (key === "o") return "open";
    return null;
  }
  if (e.repeat) return null;
  if (key === "m") return "mesh";
  if (key === "x") return "mirror";
  return null;
}

/**
 * Keys the browser would otherwise act on itself (Save page, Open file), kept
 * from it even when they don't run an action, such as a held Ctrl+S.
 */
export function blocksBrowserDefault(e: KeyPress): boolean {
  const key = e.key.toLowerCase();
  return (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (key === "s" || key === "o");
}

/** Listens for the shortcuts on the window and runs the matching action. */
export function attachShortcuts(actions: Record<Shortcut, () => void>): void {
  window.addEventListener("keydown", (e) => {
    const action = shortcutFor(e);
    // e.g. stop Ctrl+Y opening the browser's history, or Ctrl+S saving the page
    if (action || blocksBrowserDefault(e)) e.preventDefault();
    if (action) actions[action]();
  });
}
