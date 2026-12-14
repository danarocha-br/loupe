// What a pattern's callbacks would do, said at the foot of its stage rather than done: the
// workbench makes no write. `say` says it, from any stage, and `<Said />` shows it on each
// stage that can say something.

import { useSyncExternalStore } from "react";

let last = "";
const listeners = new Set<() => void>();

/** How long it stays: long enough to read, gone before it reads as another stage's. */
const SAID_FOR = 2500;
let fading: ReturnType<typeof setTimeout> | undefined;

function show(what: string) {
  last = what;
  for (const listener of listeners) listener();
}

/** Says what an example's callback would have done, for a moment. */
export function say(what: string): void {
  clearTimeout(fading);
  show(what);
  fading = setTimeout(show, SAID_FOR, "");
}

/** A copy that says what it would have put on the clipboard. */
export function sayCopy(text: string): Promise<void> {
  say(`copy ${text}`);
  return Promise.resolve();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** What was just said: it stands over the stage's foot, moving nothing. */
export function Said() {
  const said = useSyncExternalStore(subscribe, () => last, () => last);
  return said ? <p className="wb-note wb-said">Last: {said}</p> : null;
}
