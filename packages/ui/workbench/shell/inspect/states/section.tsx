// The State section of the Part panel (the inspect plan's tickets 10, points 1, 5 and 6, and 13,
// point 1; 12's T5): first in the panel while Tweak mode is on, over the token groups. Hover, Focus
// ring and Active hold the picked part in that state on both boards (`apply.ts`), each a toggle of
// its own, several at once; a new pick lets them go. Then motion's: Replay runs the part's entrance
// again, Slow ×4 plays every animation and transition in the view at a quarter of its rate.
//
// View settings, never tweaks: none is copied out or counted in "3 tweaks", none dots a row or
// says "Tweaked" on a board. Each shows on its own toggle, pressed while it is on. Under reduced
// motion, the section says the boards draw it: the component's reduced motion is what Replay and
// Slow ×4 play.
//
// Page DOM, in the page's own colours: every control a real button with its name.

import { useId } from "react";
import { REDUCED_MOTION, useMedia } from "../../media.js";
import { FORCED_STATES, type ForcedState } from "./rewrite.js";

/** What the State section needs from the view: the states the picked part is held in, Slow ×4, Replay. */
export type Staging = {
  /** The states the picked part is held in. */
  states: ReadonlySet<ForcedState>;
  /** Holds the part in a state, or lets it go. */
  onState(state: ForcedState, on: boolean): void;
  /** Whether Slow ×4 is on. */
  slow: boolean;
  /** Turns Slow ×4 on or off. */
  onSlow(on: boolean): void;
  /** Runs the picked part's entrance again. */
  onReplay(): void;
};

/** The State section: the forced states' toggles, then Replay and Slow ×4. */
export function StateSection({ staging }: { staging: Staging }) {
  const headingId = useId();
  const reduced = useMedia(REDUCED_MOTION);
  const { states, slow } = staging;
  return (
    <section className="wb-state" aria-labelledby={headingId}>
      <h4 id={headingId} className="wb-state-title">
        State
      </h4>
      <div className="wb-state-row" role="group" aria-label="Forced state">
        {FORCED_STATES.map(({ state, words }) => (
          <button key={state} type="button" className="wb-state-toggle" aria-pressed={states.has(state)} onClick={() => staging.onState(state, !states.has(state))}>
            {words}
          </button>
        ))}
      </div>
      <div className="wb-state-row" role="group" aria-label="Motion">
        <button type="button" className="wb-state-toggle" onClick={staging.onReplay}>
          Replay
        </button>
        <button type="button" className="wb-state-toggle" aria-pressed={slow} onClick={() => staging.onSlow(!slow)}>
          Slow ×4
        </button>
      </div>
      {reduced && <p className="wb-state-note">Reduced motion is on: the boards draw the component's reduced motion.</p>}
    </section>
  );
}
