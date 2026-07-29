// Minimal cross-page signaling for the command palette. The palette lives at
// the App level (above the routed pages), so page-specific actions like
// "Add skill" are dispatched as a plain DOM event that the target page
// listens for once it has navigated to and mounted.
export type PageCommand = "add-skill" | "download-all-skills" | "save-prompt";

const EVENT_NAME = "fieldcraft:command";

export function emitCommand(command: PageCommand): void {
  window.dispatchEvent(new CustomEvent<PageCommand>(EVENT_NAME, { detail: command }));
}

export function onCommand(command: PageCommand, handler: () => void): () => void {
  const listener = (e: Event) => {
    if ((e as CustomEvent<PageCommand>).detail === command) handler();
  };
  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}
