// What a pattern's callbacks would do, said at the foot of the stage in use rather than done: the
// workbench makes no write. `say` says it, and `<Said />` shows it on the stage that was last
// pressed, pointed at or focused, and on no other.

import { useCallback, useState, useSyncExternalStore } from "react";

/** What was said, and the surface's host it was said from. */
type Saying = { what: string; at: EventTarget | null };

let last: Saying = { what: "", at: null };
let inUse: EventTarget | null = null;
const listeners = new Set<() => void>();

// Seen from the document, an event from inside a surface is its host's. Captured, so it is
// known before the callback the same event runs.
for (const type of ["pointerover", "pointerdown", "focusin", "keydown", "click"]) {
  document.addEventListener(type, (event) => void (inUse = event.target), true);
}

/** How long it stays: long enough to read, then gone, so it never reads as standing state. */
const SAID_FOR = 2500;
let fading: ReturnType<typeof setTimeout> | undefined;

function show(what: string, at: EventTarget | null) {
  last = { what, at };
  for (const listener of listeners) listener();
}

/** Says what an example's callback would have done, for a moment. */
export function say(what: string): void {
  clearTimeout(fading);
  show(what, inUse);
  fading = setTimeout(show, SAID_FOR, "", null);
}

/** A copy that says what it would have put on the clipboard. */
export function sayCopy(text: string): Promise<void> {
  say(`copy ${text}`);
  return Promise.resolve();
}

/** A copy the clipboard refuses, which says so. */
export function refuseCopy(): Promise<void> {
  say("copy refused");
  return Promise.reject(new Error("refused"));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What this stage was just told: it stands over the stage's foot, moving nothing. */
export function Said() {
  const [host, setHost] = useState<Element | null>(null);
  const here = useCallback((node: HTMLElement | null) => {
    const root = node?.getRootNode();
    setHost(root instanceof ShadowRoot ? root.host : null);
  }, []);
  const saying = useSyncExternalStore(subscribe, () => last, () => last);
  const what = host === null || saying.at === host ? saying.what : "";
  return (
    <p ref={here} className="wb-note wb-said" hidden={!what}>
      {what && `Last: ${what}`}
    </p>
  );
}
