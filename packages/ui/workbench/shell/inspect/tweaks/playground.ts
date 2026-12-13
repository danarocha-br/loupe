// A Playground's props, shared by its frame on the page and its isolated view (the inspect plan's
// tickets 10, point 4, and 13, point 4; 12's T4): one state, so the props pressed on the page come
// into the view, and a prop changed in Tweak mode shows on the page's Playground once the view
// closes.
//
// Two layers: what the reader pressed on the page, in memory per frame as the tweaks are (through
// closing and opening the view, never a reload); and the frame's prop tweaks (`state.ts`). The
// props drawn are the pressed ones with the tweaks over them. A tweak runs from its prop's base: the
// value the prop resolves to without it, the other props as they are now, so a default one prop
// takes from another (Button's size from its variant) is followed; a tweak at its base is none, and
// shows nowhere. A press on the page, or by the component itself (a Switch turned on the stage), is
// never a tweak: pressing a prop that has one takes the tweak away and keeps the press. A press lets
// its prop follow its default only where it is the default both as drawn and with the props pressed
// alone, so what it shows stays as a tweak elsewhere comes and goes. The copy's code line starts from
// the pressed props.
//
// Never shipped, nothing from Loupe.

import { useSyncExternalStore } from "react";
import { defaultOf, type PlaygroundSpec, type Props, resolve, type Value } from "../../doc.js";
import { isPlaygroundProp, propKey, propsOf, propTweakOf, resetTweak, type Tweak, useTweaks } from "./state.js";

/** What the reader pressed on each Playground, by its frame's address, `button/playground`. */
const frames = new Map<string, Partial<Props>>();
const listeners = new Set<() => void>();
const NONE: Partial<Props> = {};

const tell = () => {
  for (const listener of listeners) listener();
};

/** What the reader pressed on a Playground: a prop left out follows its default. */
export const pressedOf = (frame: string): Partial<Props> => frames.get(frame) ?? NONE;

/** Sets what the reader pressed on a Playground. */
function setPressed(frame: string, pressed: Partial<Props>): void {
  const kept = Object.fromEntries(Object.entries(pressed).filter(([, value]) => value !== undefined));
  if (Object.keys(kept).length === 0) frames.delete(frame);
  else frames.set(frame, kept);
  tell();
}

/** Forgets every Playground's presses: for a test, as a reload does. */
export function forgetPressed(): void {
  frames.clear();
  tell();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The default each prop has, with the props before it as they are drawn; none for a required prop. */
function fallbacksOf(spec: PlaygroundSpec<Props>, props: Props): Map<string, Value | undefined> {
  const before: Partial<Props> = {};
  const fallbacks = new Map<string, Value | undefined>();
  for (const control of spec.controls) {
    fallbacks.set(control.prop, control.required ? undefined : defaultOf(control, before));
    before[control.prop] = props[control.prop] as Value;
  }
  return fallbacks;
}

/** A Playground's props as drawn, and how a press changes them. */
export type PlaygroundState = {
  /** Every prop's value as drawn: the tweaks over the pressed props, over the defaults. */
  props: Props;
  /** Each prop's default, with the props before it as drawn; none for a required prop. */
  fallbacks: ReadonlyMap<string, Value | undefined>;
  /** The frame's tweaks as they stand now: each prop's from its base, one at its base left out. */
  tweaks: readonly Tweak[];
  /** The props tweaked now. */
  tweaked: ReadonlySet<string>;
  /** What a prop resolves to without its tweak, the other props as drawn. */
  baseOf(prop: string): Value;
  /** A press on the page or by the component: kept, pressing the default (as drawn and with the props pressed alone) letting it follow its default again, and any tweak of the prop taken away. */
  press(prop: string, value: Value): void;
  /** Whether any prop was pressed or tweaked away from its default. */
  changed: boolean;
  /** Every prop back to its default: the presses forgotten, and the frame's tweaks of its Playground's props taken away, never a token's. */
  reset(): void;
};

/** What the reader pressed on a Playground, kept as it changes. */
export function usePressed(frame: string): Partial<Props> {
  return useSyncExternalStore(
    subscribe,
    () => pressedOf(frame),
    () => pressedOf(frame),
  );
}

/** A Playground's props from what was pressed on it and its frame's tweaks. `frame` is its address, `button/playground`. */
export function playgroundState(spec: PlaygroundSpec<Props>, frame: string, pressed: Partial<Props>, tweaks: readonly Tweak[]): PlaygroundState {
  const props = resolve(spec, { ...pressed, ...propsOf(tweaks) });
  const fallbacks = fallbacksOf(spec, props);
  const baseOf = (prop: string) => resolve(spec, { ...pressed, ...propsOf(tweaks.filter((tweak) => !(isPlaygroundProp(tweak) && tweak.record.target === prop))) })[prop] as Value;
  const now = tweaks.flatMap((tweak): Tweak[] => {
    if (!isPlaygroundProp(tweak)) return [tweak];
    const from = baseOf(tweak.record.target);
    return from === tweak.record.to ? [] : [{ ...tweak, record: { ...tweak.record, from } }];
  });
  const tweaked = new Set(now.filter(isPlaygroundProp).map(({ record }) => record.target));
  const press = (prop: string, value: Value) => {
    if (propTweakOf(tweaks, prop)) resetTweak(frame, propKey(prop));
    const plain = fallbacksOf(spec, resolve(spec, pressedOf(frame)));
    setPressed(frame, { ...pressedOf(frame), [prop]: value === plain.get(prop) && value === fallbacks.get(prop) ? undefined : value });
  };
  const reset = () => {
    for (const tweak of tweaks) if (isPlaygroundProp(tweak)) resetTweak(frame, tweak.key);
    setPressed(frame, {});
  };
  const changed = tweaked.size > 0 || Object.keys(pressed).length > 0;
  return { props, fallbacks, tweaks: now, tweaked, baseOf, press, changed, reset };
}

/** A Playground's props, kept as they change on the page or in its view. */
export function usePlayground(spec: PlaygroundSpec<Props>, frame: string): PlaygroundState {
  return playgroundState(spec, frame, usePressed(frame), useTweaks(frame));
}
