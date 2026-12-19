import type { MeshStats } from "../core/meshStats";

export interface MeshReadout {
  setVisible(on: boolean): void;
  /** Shows the numbers, and the last edit's explanation when there is one. */
  update(stats: MeshStats, lastChange: string | null): void;
}

/** The small panel (top right) that explains the mesh while the mesh view is on. */
export function createMeshReadout(root: HTMLElement): MeshReadout {
  const panel = document.createElement("div");
  panel.className = "panel readout";
  panel.hidden = true;
  panel.setAttribute("aria-live", "polite");
  panel.innerHTML = `
    <h2>Mesh</h2>
    <dl>
      <dt>Blocks</dt><dd data-k="blocks"></dd>
      <dt>Six per block</dt><dd data-k="sixPerBlock"></dd>
      <dt>Hidden faces</dt><dd data-k="hidden"></dd>
      <dt class="total">Faces drawn</dt><dd class="total" data-k="faces"></dd>
      <dt>Triangles</dt><dd data-k="triangles"></dd>
    </dl>
    <p class="last" hidden></p>`;
  root.append(panel);

  const cells = new Map<string, HTMLElement>();
  panel.querySelectorAll<HTMLElement>("dd[data-k]").forEach((dd) => cells.set(dd.dataset.k!, dd));
  const last = panel.querySelector<HTMLElement>(".last")!;

  return {
    setVisible(on) {
      panel.hidden = !on;
    },
    update(stats, lastChange) {
      for (const [k, dd] of cells) dd.textContent = String(stats[k as keyof MeshStats]);
      const pct = stats.sixPerBlock ? Math.round((stats.hidden / stats.sixPerBlock) * 100) : 0;
      cells.get("hidden")!.textContent = `${stats.hidden} (${pct}%)`;
      if (lastChange) {
        last.textContent = lastChange;
        last.hidden = false;
        // Restart the highlight so each edit flashes.
        last.classList.remove("flash");
        void last.offsetWidth;
        last.classList.add("flash");
      }
    },
  };
}
