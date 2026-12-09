// A frame's tweaks (the inspect plan's ticket 10, points 7 to 9): in memory, per frame, so they
// last through closing and opening its isolated view again, never a reload, and never in the
// address. One tweak per value: a token's step, or one number of a type role. Each keeps the part
// it was made on, so the list of tweaks names it and choosing a tweak picks it again; and its
// record, as the copy engine reads it (`../copy`).
//
// Never shipped, nothing from Loupe.

import { useSyncExternalStore } from "react";
import type { Theme } from "../../../../src/surface/index.js";
import type { TokenValueTweak, TypeField } from "../copy/record.js";
import type { PartPath } from "../parts.js";
import { type Change, editKey, type TweakValue } from "./editable.js";

/** One tweak of a frame: its record, and the part it was made on. */
export type Tweak = {
  /** Which value it changes: `space-lg`, `font-control.size`. */
  key: string;
  record: TokenValueTweak & { from: TweakValue; to: TweakValue };
  /** The part pinned as it was made: its name, its board and its path there. */
  part: { name: string; theme: Theme; path: PartPath };
};

/** The tweaks of every frame, by the frame's address, `button/looks`. */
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

/** What a tweak is made of: the value it changes, from what to what, and the part it is made on. */
export type Made = { token: string; field?: TypeField; from: TweakValue; to: TweakValue; part: Tweak["part"]; alsoMoves?: number };

/**
 * Changes a value in a frame: a new tweak, or the one already made of it changed again, keeping
 * where it was first made and what it was; changed back to what it was, it is no tweak.
 */
export function setTweak(frame: string, made: Made): void {
  const key = editKey(made.token, made.field);
  const now = tweaksOf(frame);
  const was = now.find((tweak) => tweak.key === key);
  if ((was?.record.from ?? made.from) === made.to) {
    if (was) put(frame, now.filter((tweak) => tweak !== was));
    return;
  }
  const record: Tweak["record"] = {
    kind: "token-value",
    target: made.token,
    theme: null,
    ...(made.field ? { field: made.field } : {}),
    from: was?.record.from ?? made.from,
    to: made.to,
    ...(made.alsoMoves ?? was?.record.alsoMoves ? { alsoMoves: made.alsoMoves ?? was?.record.alsoMoves } : {}),
  };
  const tweak: Tweak = { key, record, part: was?.part ?? made.part };
  put(frame, was ? now.map((each) => (each === was ? tweak : each)) : [...now, tweak]);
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
export const changesOf = (tweaks: readonly Tweak[]): Change[] => tweaks.map(({ record }) => ({ token: record.target, field: record.field, to: record.to }));
