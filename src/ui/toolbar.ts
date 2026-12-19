import { TOOLS, type Tool } from "../core/edits";
import { PALETTE, PALETTE_NAMES } from "../core/palette";

const TOOL_LABELS: Record<Tool, string> = { place: "Place", paint: "Paint" };

const TOOL_ICONS: Record<Tool, string> = {
  // A little isometric cube with a plus.
  place: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9v6M9 12h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  // A paint brush.
  paint: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 4.5l5 5-7 7-5-5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7.5 11.5c-2 0-3.5 1.5-3.5 3.5 0 1.5-.5 3-1.5 4 3 .5 7-.5 7.5-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
};

export interface ToolbarHandlers {
  onTool(tool: Tool): void;
  onColor(color: number): void;
}

export interface Toolbar {
  setTool(tool: Tool): void;
  setColor(color: number): void;
  toolButton(tool: Tool): HTMLElement;
  swatch(color: number): HTMLElement;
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
    toolButton: (t) => toolButtons.get(t)!,
    swatch: (c) => swatches[c],
  };
  ui.setTool(tool);
  ui.setColor(color);
  return ui;
}
