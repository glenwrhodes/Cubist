/** Downloads `text` as a file called `name`. */
export function downloadText(name: string, text: string, type = "application/json"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  // Give the browser a moment to start the download before letting go of the data.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Selector of the hidden file input Open uses (scripted takes can set files on it directly). */
export const OPEN_INPUT_SELECTOR = 'input[data-cubist="open"]';

export interface OpenInput {
  /** Shows the system file picker. */
  pick(): void;
}

/**
 * A hidden file input for Open. When a file is chosen (from the picker, or set
 * on the input by a script) `onFile` gets it; the input is then cleared, so
 * picking the same file again still counts.
 */
export function createOpenInput(root: HTMLElement, onFile: (file: File) => void): OpenInput {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".cubist,application/json";
  input.dataset.cubist = "open";
  input.hidden = true;
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.value = "";
    if (file) onFile(file);
  });
  root.append(input);
  return { pick: () => input.click() };
}
