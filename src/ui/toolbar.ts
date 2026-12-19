import { TOOLS, type Tool } from "../core/edits";
import { PALETTE, PALETTE_NAMES } from "../core/palette";

const TOOL_LABELS: Record<Tool, string> = { place: "Place", paint: "Paint", fill: "Fill" };

const TOOL_ICONS: Record<Tool, string> = {
  // A little isometric cube with a plus.
  place: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9v6M9 12h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  // A paint brush.
  paint: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 4.5l5 5-7 7-5-5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7.5 11.5c-2 0-3.5 1.5-3.5 3.5 0 1.5-.5 3-1.5 4 3 .5 7-.5 7.5-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
  // A tipped paint bucket with a drip.
  fill: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 3.5l8 8-7 7a2 2 0 0 1-2.8 0L3.5 13.3a2 2 0 0 1 0-2.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M4 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M8 6L5.5 3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M20.5 14.5s-2 2.6-2 4a2 2 0 0 0 4 0c0-1.4-2-4-2-4z" fill="currentColor"/></svg>`,
};

// A square split into two triangles: the mesh view.
const MESH_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4.5 19.5l15-15" stroke="currentColor" stroke-width="2"/></svg>`;

// Two halves of a shape reflected across a dashed centre line: mirror mode.
const MIRROR_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v3M12 9.5v5M12 18.5v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M9 6L3 18h6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M15 6l6 12h-6z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;

// Curved arrows: back (undo) and forward (redo).
const UNDO_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const REDO_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

// A blank page with a plus (New).
const NEW_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M13.5 3.5v5h5M12 11.5v6M9 14.5h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// An open folder (Open) and a tray with a down arrow (Save, which downloads the file).
const OPEN_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18.5V6a1.5 1.5 0 0 1 1.5-1.5h4l2 2.5h7A1.5 1.5 0 0 1 19 8.5V10" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M3 18.5L6 11h16l-3 7.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
const SAVE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

// A cube with an arrow leaving it: export the model for other programs.
const EXPORT_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 3.5l6.5 3.7v3.3M3 7.2v7.6l6.5 3.7 3-1.7M3 7.2l6.5 3.7 6.5-3.7M3 7.2l6.5-3.7M9.5 10.9v7.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M15 16h7M19 13l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export interface ToolbarHandlers {
  onTool(tool: Tool): void;
  onColor(color: number): void;
  onMeshToggle(): void;
  onMirrorToggle(): void;
  onUndo(): void;
  onRedo(): void;
  onNew(): void;
  onOpen(): void;
  onSave(): void;
  onExport(): void;
}

export interface Toolbar {
  setTool(tool: Tool): void;
  setColor(color: number): void;
  setMeshView(on: boolean): void;
  setMirror(on: boolean): void;
  /** Enables the undo/redo buttons when there's something to undo/redo. */
  setHistory(undoDepth: number, redoDepth: number): void;
  toolButton(tool: Tool): HTMLElement;
  swatch(color: number): HTMLElement;
  meshButton(): HTMLElement;
  mirrorButton(): HTMLElement;
  undoButton(): HTMLElement;
  redoButton(): HTMLElement;
  newButton(): HTMLElement;
  openButton(): HTMLElement;
  saveButton(): HTMLElement;
  exportButton(): HTMLElement;
}

function iconButton(className: string, icon: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = className;
  b.innerHTML = icon;
  b.title = label;
  b.setAttribute("aria-label", label);
  b.addEventListener("click", onClick);
  return b;
}

/** A labelled on/off button with its keyboard shortcut shown, e.g. Mesh (M). */
function toggleButton(name: string, icon: string, label: string, key: string, title: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "tool toggle";
  b.dataset.toggle = name;
  b.title = title;
  b.innerHTML = `${icon}<span>${label}</span><kbd>${key}</kbd>`;
  b.addEventListener("click", onClick);
  return b;
}

function divider(): HTMLElement {
  const d = document.createElement("div");
  d.className = "divider";
  return d;
}

/** Builds the tool panel (top left) and the palette bar (bottom centre) inside `root`. */
export function createToolbar(root: HTMLElement, tool: Tool, color: number, on: ToolbarHandlers): Toolbar {
  const tools = document.createElement("div");
  tools.className = "panel tools";
  tools.setAttribute("role", "toolbar");
  tools.setAttribute("aria-label", "Tools");
  const toolButtons = new Map<Tool, HTMLButtonElement>();
  for (const t of TOOLS) {
    const b = document.createElement("button");
    b.className = "tool";
    b.dataset.tool = t;
    b.innerHTML = `${TOOL_ICONS[t]}<span>${TOOL_LABELS[t]}</span>`;
    b.addEventListener("click", () => on.onTool(t));
    toolButtons.set(t, b);
    tools.append(b);
  }

  const undoButton = iconButton("tool icon", UNDO_ICON, "Undo (Ctrl+Z)", () => on.onUndo());
  const redoButton = iconButton("tool icon", REDO_ICON, "Redo (Ctrl+Y)", () => on.onRedo());
  undoButton.dataset.action = "undo";
  redoButton.dataset.action = "redo";

  const mirrorButton = toggleButton("mirror", MIRROR_ICON, "Mirror", "X", "Mirror left and right (X)", () => on.onMirrorToggle());
  const meshButton = toggleButton("mesh", MESH_ICON, "Mesh", "M", "Show the mesh (M)", () => on.onMeshToggle());
  const openButton = iconButton("tool icon", OPEN_ICON, "Open (Ctrl+O)", () => on.onOpen());
  const saveButton = iconButton("tool icon", SAVE_ICON, "Save (Ctrl+S)", () => on.onSave());
  const newButton = iconButton("tool icon", NEW_ICON, "New model (Ctrl+Z brings the old one back)", () => on.onNew());
  newButton.dataset.action = "new";
  openButton.dataset.action = "open";
  saveButton.dataset.action = "save";
  const exportButton = document.createElement("button");
  exportButton.className = "tool";
  exportButton.dataset.action = "export";
  exportButton.title = "Export OBJ (model.zip: model.obj, model.mtl and model.png)";
  exportButton.innerHTML = `${EXPORT_ICON}<span>OBJ</span>`;
  exportButton.addEventListener("click", () => on.onExport());
  tools.append(
    divider(), mirrorButton,
    divider(), undoButton, redoButton,
    divider(), meshButton,
    divider(), newButton, openButton, saveButton, exportButton,
  );

  const palette = document.createElement("div");
  palette.className = "panel palette";
  palette.setAttribute("role", "toolbar");
  palette.setAttribute("aria-label", "Palette");
  const swatches = PALETTE.map((hex, i) => {
    const b = document.createElement("button");
    b.className = "swatch";
    b.dataset.color = String(i);
    b.style.setProperty("--swatch", `#${hex.toString(16).padStart(6, "0")}`);
    b.title = PALETTE_NAMES[i];
    b.setAttribute("aria-label", PALETTE_NAMES[i]);
    b.addEventListener("click", () => on.onColor(i));
    palette.append(b);
    return b;
  });

  root.append(tools, palette);

  const ui: Toolbar = {
    setTool(t) {
      for (const [k, b] of toolButtons) b.setAttribute("aria-pressed", String(k === t));
    },
    setColor(c) {
      swatches.forEach((b, i) => b.setAttribute("aria-pressed", String(i === c)));
    },
    setMeshView(on) {
      meshButton.setAttribute("aria-pressed", String(on));
    },
    setMirror(on) {
      mirrorButton.setAttribute("aria-pressed", String(on));
    },
    toolButton: (t) => toolButtons.get(t)!,
    swatch: (c) => swatches[c],
    setHistory(undoDepth, redoDepth) {
      undoButton.disabled = undoDepth === 0;
      redoButton.disabled = redoDepth === 0;
    },
    meshButton: () => meshButton,
    mirrorButton: () => mirrorButton,
    undoButton: () => undoButton,
    redoButton: () => redoButton,
    newButton: () => newButton,
    openButton: () => openButton,
    saveButton: () => saveButton,
    exportButton: () => exportButton,
  };
  ui.setTool(tool);
  ui.setColor(color);
  ui.setMeshView(false);
  ui.setMirror(false);
  ui.setHistory(0, 0);
  return ui;
}
