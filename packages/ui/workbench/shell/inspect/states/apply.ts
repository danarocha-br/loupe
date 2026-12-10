// The State section's view settings drawn on a board (the inspect plan's ticket 10, points 5 and 6;
// 12's T5): a forced state's attributes on the picked part, its surface drawn from the forced copy
// of its stylesheet (`rewrite.ts`); Replay, which runs the part's entrance again; Slow ×4, which
// plays every animation and transition in the board's surface at a quarter of its rate.
//
// None is a tweak: none is copied out, and each shows on its own toggle alone. Each leaves the
// board as it found it once it is off: the attributes it set taken away, the surface's own sheets
// put back, every animation at its own rate again. Under reduced motion the component draws its
// own reduced motion, and Replay and Slow ×4 act on that: nothing here moves of its own accord.
//
// Never shipped, nothing from Loupe.

import { useLayoutEffect } from "react";
import { keepStyle } from "../trace.js";
import { type ForcedState, forceSheets, PSEUDOS } from "./rewrite.js";

/** How much Slow ×4 stretches every duration: it plays at a quarter of the rate. */
export const SLOW = 4;

/** The states as a key, for an effect: `focus hover`. */
const keyOf = (states: ReadonlySet<ForcedState>) => [...states].sort().join(" ");

/**
 * Holds `element`, a part on a board, in `states` while they are on: the board's surface drawn from
 * the forced copy of its sheets, and each state's attributes set on the part, and on the parts
 * round it up to `inside` (the board's content, kept out; the component's root is in it), where
 * a reader's input would match them there too. Puts back exactly what it changed as they change, as the part does, and as the
 * stylesheet (`sheetKey`) does.
 */
export function useForcedStates(element: Element | undefined, inside: Element | null, states: ReadonlySet<ForcedState>, sheetKey: unknown): void {
  const key = keyOf(states);
  useLayoutEffect(() => {
    if (!element || !key) return;
    const root = element.getRootNode();
    const putBack = root instanceof ShadowRoot ? forceSheets(root) : () => {};
    const round: Element[] = [];
    for (let up = element.parentElement; up && up !== inside && inside?.contains(up); up = up.parentElement) round.push(up);
    const set: [Element, string][] = [];
    for (const { state, attribute, spreads } of PSEUDOS) {
      if (!key.split(" ").includes(state)) continue;
      for (const at of spreads ? [element, ...round] : [element]) {
        if (at.hasAttribute(attribute)) continue;
        at.setAttribute(attribute, "");
        set.push([at, attribute]);
      }
    }
    return () => {
      for (const [at, attribute] of set) at.removeAttribute(attribute);
      putBack();
    };
  }, [element, inside, key, sheetKey]);
}

/** Every animation and transition drawn in `root`, its pseudo-elements' included. */
function animationsIn(root: ShadowRoot): Animation[] {
  if (typeof root.getAnimations === "function") return root.getAnimations();
  return [...root.children].flatMap((child) => child.getAnimations?.({ subtree: true }) ?? []);
}

/**
 * Slow ×4 on the surface `content` draws in: while `slow`, every animation and transition there
 * plays at a quarter of its rate, the ones that start later as they start (their `transitionrun`
 * and `animationstart` reach the shadow root); off, every one is back at its own rate. Literal
 * durations stretch as tokens' do: the rate is the animation's, whatever wrote its duration.
 */
export function useSlow(content: Element | null, slow: boolean): void {
  useLayoutEffect(() => {
    const root = content?.getRootNode();
    if (!slow || !(root instanceof ShadowRoot)) return;
    const rate = 1 / SLOW;
    const stretch = () => {
      for (const animation of animationsIn(root)) if (animation.playbackRate !== rate) animation.updatePlaybackRate(rate);
    };
    stretch();
    root.addEventListener("transitionrun", stretch);
    root.addEventListener("animationstart", stretch);
    return () => {
      root.removeEventListener("transitionrun", stretch);
      root.removeEventListener("animationstart", stretch);
      for (const animation of animationsIn(root)) if (animation.playbackRate === rate) animation.updatePlaybackRate(1);
    };
  }, [content, slow]);
}

/**
 * Runs the entrance of `element`, a part on a board, again: it leaves the page for one style
 * recalculation (`display: none`) and comes back, as a part mounting does, so its CSS animations,
 * its children's and its `@starting-style` transitions start from their beginning. Nothing is
 * painted in between, its inline style is put back exactly, and the component's own state is kept.
 */
export function replayEntrance(element: Element): void {
  if (!(element instanceof HTMLElement || element instanceof SVGElement)) return;
  const restore = keepStyle(element);
  try {
    element.style.setProperty("display", "none", "important");
    getComputedStyle(element).getPropertyValue("display");
  } finally {
    restore();
    // A recalculation with it back, so what it starts starts now, not at the next frame's.
    getComputedStyle(element).getPropertyValue("display");
  }
}

/** How many animations and transitions run on `element` and inside it: what Replay says it ran. */
export const runningOn = (element: Element): number => element.getAnimations?.({ subtree: true }).filter((animation) => animation.playState === "running").length ?? 0;
