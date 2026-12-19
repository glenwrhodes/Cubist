/** How long a message stays up, in milliseconds. Errors stay longer so they can be read. */
export const TOAST_MS = { info: 2600, error: 6000 };

export interface Toast {
  /** Shows `text` for a while, replacing any message already showing. */
  show(text: string, kind?: "info" | "error"): void;
  /** The message showing now, or null. */
  readonly text: string | null;
  /** Whether the message showing now is an error. */
  readonly isError: boolean;
}

/** A short message (top centre) for things like "Saved model.cubist". */
export function createToast(root: HTMLElement): Toast {
  const el = document.createElement("div");
  el.className = "panel toast";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.hidden = true;
  root.append(el);
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    show(text, kind = "info") {
      el.textContent = text;
      el.classList.toggle("error", kind === "error");
      el.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => (el.hidden = true), TOAST_MS[kind]);
    },
    get text() {
      return el.hidden ? null : el.textContent;
    },
    get isError() {
      return !el.hidden && el.classList.contains("error");
    },
  };
}
