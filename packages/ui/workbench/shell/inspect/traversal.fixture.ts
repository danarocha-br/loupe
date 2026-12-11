// For the isolated view's jsdom tests: `untilTraversed()` waits for a traversal of the history
// (Back, Forward) to land, as closing the view by Close, Esc or the browser goes back off the
// step its Inspect button pushed.
//
// jsdom runs a traversal two tasks after `history.back()`, the second queued by the first, and
// moves the address and fires `popstate` and `hashchange` in the second. A wait of a fixed time
// can end between the two when the loop is held up (a loaded machine running every test file at
// once): `act` then gives the test back before the address has moved, and the view still stands.
// The event itself is waited for instead.

import { act } from "react";

/**
 * Called before the step that starts a traversal: the function it returns resolves once the
 * address has moved, with the view drawn again. Each traversal the tests make changes the
 * address, so `hashchange` always comes.
 */
export function untilTraversed(): () => Promise<void> {
  const landed = new Promise<void>((resolve) => addEventListener("hashchange", () => resolve(), { once: true }));
  return () => act(() => landed);
}
