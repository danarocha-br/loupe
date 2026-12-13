// A frame's tweaks (the inspect plan's ticket 10, points 7 to 9): in memory, per frame, so they
// last through closing and opening its isolated view again, never a reload, and never in the
// address. One tweak per value: a token's step, one number of a type role, a duration or a curve
// (T5), a colour's or a shadow's value in one theme (T2), a prop of a Playground's component
// (T4), a prop of an instance on an example's boards (the workbench-props spec's P3), or one
// part's row swapped to another token (T3). Each keeps the part it was made on, so
// the list of tweaks names it and choosing a tweak picks it again; and its record, as the copy
// engine reads it (`../copy`).
//
// Never shipped, nothing from Loupe.

import { useSyncExternalStore } from "react";
import type { Theme } from "../../../../src/surface/index.js";
import type { Value } from "../../doc.js";
import type { PropTweak, TokenSwapTweak, TokenValueTweak, TypeField } from "../copy/record.js";
import type { PartPath } from "../parts.js";
import { type Change, editKey, sameValue, type TweakValue } from "./editable.js";

/** The part a tweak was made on: its name, its board and its path there. */
export type TweakPart = { name: string; theme: Theme; path: PartPath };

/** A token value's tweak: its key, `space-lg`, `font-control.size`, `well:dark`; its record; the part pinned as it was made. */
export type TokenTweak = { key: string; record: TokenValueTweak; part: TweakPart };

/**
 * A prop's tweak: a Playground's own component's (T4), its key `prop:size`, its part the frame's own
 * component's as it was made; or an instance's (P3), its key `prop:0.2:size`, by the path of the part
 * it is the component of, which its record's `instance` names too.
 */
export type PropTweakEntry = { key: string; record: PropTweak; part: TweakPart };

/** A token swap's tweak (T3): its key, `swap:0.1:border-radius`; its record; the part it swaps for; the row's property, whose sides the swap sets. */
export type SwapTweakEntry = { key: string; record: TokenSwapTweak; part: TweakPart; row: string };

/** One tweak of a frame: its record, and the part it was made on. */
export type Tweak = TokenTweak | PropTweakEntry | SwapTweakEntry;

/** Whether a tweak is of a token's value. */
export const isTokenTweak = (tweak: Tweak): tweak is TokenTweak => tweak.record.kind === "token-value";

/** Whether a tweak is of a prop. */
export const isPropTweak = (tweak: Tweak): tweak is PropTweakEntry => tweak.record.kind === "prop";

/** Whether a tweak is of a prop of a Playground's own component, kept as the Playground's props are. */
export const isPlaygroundProp = (tweak: Tweak): tweak is PropTweakEntry => isPropTweak(tweak) && tweak.record.instance === undefined;

/** Whether a tweak is of a prop of an instance on the boards, set through React (`overrides.ts`). */
export const isInstanceProp = (tweak: Tweak): tweak is PropTweakEntry => isPropTweak(tweak) && tweak.record.instance !== undefined;

/** Whether a tweak is a token swap. */
export const isSwapTweak = (tweak: Tweak): tweak is SwapTweakEntry => tweak.record.kind === "token-swap";

/** The tweaks of every frame, by the frame's address, `button/variants`. */
const frames = new Map<string, readonly Tweak[]>();
const listeners = new Set<() => void>();
const NONE: readonly Tweak[] = [];

const tell = () => {
  for (const listener of listeners) listener();
};

/** A frame's tweaks, in the order each was first made. */
export const tweaksOf = (frame: string): readonly Tweak[] => frames.get(frame) ?? NONE;

/** Sets a frame's tweaks. */
function put(frame: string, tweaks: readonly Tweak[]): void {
  if (tweaks.length === 0) frames.delete(frame);
  else frames.set(frame, tweaks);
  tell();
}

/**
 * What a tweak is made of: the value it changes (in its theme, for a colour or a shadow), from what to
 * what, what its scale names the two where they have names, and the part it is made on.
 */
export type Made = {
  token: string;
  field?: TypeField;
  theme?: Theme;
  from: TweakValue;
  to: TweakValue;
  names?: { from: string; to: string };
  part: Tweak["part"];
  alsoMoves?: number;
};

/**
 * Changes a value in a frame: a new tweak, or the one already made of it changed again, keeping
 * where it was first made and what it was; changed back to what it was, it is no tweak.
 */
export function setTweak(frame: string, made: Made): void {
  const key = editKey(made.token, made.field, made.theme);
  const now = tweaksOf(frame);
  const was = now.find((tweak): tweak is TokenTweak => tweak.key === key && isTokenTweak(tweak));
  if (sameValue(was?.record.from ?? made.from, made.to)) {
    settle(frame, now, was, undefined);
    return;
  }
  const record: TokenTweak["record"] = {
    kind: "token-value",
    target: made.token,
    theme: made.theme ?? null,
    ...(made.field ? { field: made.field } : {}),
    from: was?.record.from ?? made.from,
    to: made.to,
    // A named value keeps its first name, as it keeps its first value.
    ...(made.names ? { names: { from: was?.record.names?.from ?? made.names.from, to: made.names.to } } : {}),
    ...(made.alsoMoves ?? was?.record.alsoMoves ? { alsoMoves: made.alsoMoves ?? was?.record.alsoMoves } : {}),
  };
  settle(frame, now, was, { key, record, part: was?.part ?? made.part });
}

/** Puts a frame's tweak where the one it changes was, or last; none takes that one away. */
function settle(frame: string, now: readonly Tweak[], was: Tweak | undefined, tweak: Tweak | undefined): void {
  if (!tweak) {
    if (was) put(frame, now.filter((each) => each !== was));
    return;
  }
  put(frame, was ? now.map((each) => (each === was ? tweak : each)) : [...now, tweak]);
}

/** Which value a prop's tweak changes: `prop:size`. */
export const propKey = (prop: string): string => `prop:${prop}`;

/** The prop tweak of a frame's Playground, by the prop, if it has one. */
export const propTweakOf = (tweaks: readonly Tweak[], prop: string): PropTweakEntry | undefined =>
  tweaks.find((tweak): tweak is PropTweakEntry => isPlaygroundProp(tweak) && tweak.record.target === prop);

/** An instance's path as its tweaks' keys and records name it: `0.2`. */
export const instanceKey = (path: readonly number[]): string => path.join(".");

/** Which prop of which instance a tweak changes: `prop:0.2:size`. */
export const instancePropKey = (path: readonly number[], prop: string): string => `prop:${instanceKey(path)}:${prop}`;

/** The prop tweaks of the instance at `path`, in the order made. */
export const instanceTweaksOf = (tweaks: readonly Tweak[], path: readonly number[]): PropTweakEntry[] =>
  tweaks.filter((tweak): tweak is PropTweakEntry => isInstanceProp(tweak) && tweak.record.instance === instanceKey(path));

/** What an instance's prop tweak is made of: the prop, from what to what, the component and what it was written with, the part it was made on. */
export type InstanceMade = {
  path: readonly number[];
  prop: string;
  from: Value | null;
  to: Value;
  component: string;
  written: Readonly<Record<string, Value>>;
  elements?: true;
  part: TweakPart;
};

/**
 * Changes a prop of an instance on the boards (P3): a new tweak, or the one already made of it
 * changed again, keeping what it was, where it was first made and what the instance was written
 * with; changed back to what it was, it is no tweak.
 */
export function setInstancePropTweak(frame: string, made: InstanceMade): void {
  const key = instancePropKey(made.path, made.prop);
  const now = tweaksOf(frame);
  const was = now.find((tweak): tweak is PropTweakEntry => tweak.key === key && isPropTweak(tweak));
  const from = was ? was.record.from : made.from;
  const record: PropTweak = {
    kind: "prop",
    target: made.prop,
    theme: null,
    from,
    to: made.to,
    component: made.component,
    instance: instanceKey(made.path),
    written: was?.record.written ?? made.written,
    ...((was ? was.record.elements : made.elements) ? { elements: true as const } : {}),
  };
  settle(frame, now, was, from === made.to ? undefined : { key, record, part: was?.part ?? made.part });
}

/** Takes away the prop tweaks of every instance `keep` doesn't keep, by its key (`instanceKey`): those no longer drawn, or all as the view closes. */
export function letGoInstances(frame: string, keep: (instance: string) => boolean): void {
  const now = tweaksOf(frame);
  const next = now.filter((tweak) => !isInstanceProp(tweak) || keep(tweak.record.instance ?? ""));
  if (next.length !== now.length) put(frame, next);
}

/**
 * Changes a prop in a frame (T4): a new tweak, or the one already made of it changed again, keeping
 * where it was first made. `from` is what the prop is without it, with the other props as they are
 * now (Button's size follows its variant): set back to that, it is no tweak.
 */
export function setPropTweak(frame: string, made: { prop: string; from: Value; to: Value; part: TweakPart; component?: string }): void {
  const now = tweaksOf(frame);
  const was = propTweakOf(now, made.prop);
  const record: PropTweak = { kind: "prop", target: made.prop, theme: null, from: made.from, to: made.to, ...(made.component ? { component: made.component } : {}) };
  settle(frame, now, was, made.from === made.to ? undefined : { key: propKey(made.prop), record, part: was?.part ?? made.part });
}

/** Which row of which part a swap changes: `swap:0.1:border-radius`. */
export const swapKey = (path: readonly number[], row: string): string => `swap:${path.join(".")}:${row}`;

/**
 * Swaps a row's token for its part alone (T3): a new tweak, or the one already made of the row changed
 * again, keeping what it was and where that is written; swapped back to what it was, it is no tweak.
 */
export function setSwapTweak(frame: string, made: Omit<SwapTweakEntry, "key">): void {
  const key = swapKey(made.part.path, made.row);
  const now = tweaksOf(frame);
  const was = now.find((tweak): tweak is SwapTweakEntry => tweak.key === key && isSwapTweak(tweak));
  const record = was ? { ...was.record, to: made.record.to } : made.record;
  settle(frame, now, was, record.from === record.to ? undefined : { key, record, part: was?.part ?? made.part, row: made.row });
}

/** Resets one value of a frame, by its key. */
export function resetTweak(frame: string, key: string): void {
  put(
    frame,
    tweaksOf(frame).filter((tweak) => tweak.key !== key),
  );
}

/** Resets every tweak of a frame. */
export function resetAll(frame: string): void {
  put(frame, NONE);
}

/**
 * Goes over every frame's tweaks, each given back by `change` (with its frame's address) as it is, changed,
 * or undefined to take it away: for a Save's files' new text, which every frame's tweaks of a token are rebased on (`rebase.ts`).
 * Tells only where something changed.
 */
export function mapTweaks(change: (tweak: Tweak, frame: string) => Tweak | undefined): void {
  let changed = false;
  for (const [frame, tweaks] of [...frames]) {
    const next = tweaks.flatMap((tweak) => change(tweak, frame) ?? []);
    if (next.length === tweaks.length && next.every((tweak, at) => tweak === tweaks[at])) continue;
    changed = true;
    if (next.length === 0) frames.delete(frame);
    else frames.set(frame, next);
  }
  if (changed) tell();
}

/** Forgets every frame's tweaks: for a test, as a reload does. */
export function forgetTweaks(): void {
  frames.clear();
  tell();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** A frame's tweaks, kept as they change. */
export function useTweaks(frame: string): readonly Tweak[] {
  return useSyncExternalStore(
    subscribe,
    () => tweaksOf(frame),
    () => tweaksOf(frame),
  );
}

/** The changes the tweaks make, as the host's values are written from them. */
export const changesOf = (tweaks: readonly Tweak[]): Change[] =>
  tweaks.filter(isTokenTweak).map(({ record }) => ({ token: record.target, field: record.field, theme: record.theme, to: record.to }));

/** The props the frame's Playground's prop tweaks set, by name: what they are now. */
export const propsOf = (tweaks: readonly Tweak[]): Record<string, Value> =>
  Object.fromEntries(tweaks.filter(isPlaygroundProp).map(({ record }) => [record.target, record.to]));
