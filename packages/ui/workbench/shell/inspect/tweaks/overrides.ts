// The props Tweak mode sets on an instance on a board (the workbench-props spec, decisions 6 and
// 7): each set through React's `overrideProps` (`renderer.ts`), so that instance alone draws again,
// and kept while Tweak mode holds it. Nothing here is written anywhere: a prop's tweak is copied,
// never saved.
//
// React keeps an override until the instance's parent draws it again with the props it was written
// with: a page's `Variant` drawn again, a Playground pressed. So after each commit, every instance
// kept here whose props aren't what it was set to is set again, in a microtask, and what its parent
// wrote is what it goes back to as it is let go. An instance React no longer keeps (drawn anew under
// another parent, or gone) is let go of with it.
//
// Never shipped, nothing from Loupe.

import { fiberOfInstance, type Instance, instanceProps } from "../parts.js";
import { onCommit, rendererOf } from "./renderer.js";

/** A prop taken away: the instance draws it as though it were never given. */
export const UNSET: unique symbol = Symbol("unset");

/** What a prop is set to: any value a prop takes, or `UNSET` to take it away. */
export type Wanted = unknown;

/** Each instance kept: what Tweak mode set its props to, and what its parent wrote them as. */
type Kept = { wanted: ReadonlyMap<string, Wanted>; written: Map<string, Wanted> };

const kept = new Map<Instance, Kept>();

/** When each instance was set again in the last second, its parent having drawn it anew: past `RUNAWAY` times, it is let go, never set in a loop. */
const resetTimes = new Map<Instance, number[]>();
const RUNAWAY = 60;

const given = (props: Readonly<Record<string, unknown>>, prop: string): Wanted => (Object.hasOwn(props, prop) && props[prop] !== undefined ? props[prop] : UNSET);

/**
 * Sets an instance's props, each to its value or taken away with `UNSET`, in one render: its whole
 * props, as React drew them last with these changed, given to `overrideProps` at the empty path. Two
 * calls of one prop each would lose the first, since each starts again from the props drawn.
 */
function set(instance: Instance, changes: ReadonlyMap<string, Wanted>): void {
  const renderer = rendererOf();
  const fiber = fiberOfInstance(instance);
  const props = instanceProps(instance);
  if (!renderer?.overrideProps || !fiber || !props || changes.size === 0) return;
  const next: Record<string, unknown> = { ...props };
  for (const [prop, value] of changes) {
    if (value === UNSET) delete next[prop];
    else next[prop] = value;
  }
  renderer.overrideProps(fiber, [], next);
}

let pending = false;
/** After a commit: each instance whose parent drew it again is set again; one gone is let go of. */
function settle(): void {
  pending = false;
  const now = performance.now();
  for (const [instance, entry] of kept) {
    const props = instanceProps(instance);
    if (!props) {
      kept.delete(instance);
      resetTimes.delete(instance);
      continue;
    }
    const off = [...entry.wanted].filter(([prop, value]) => given(props, prop) !== value);
    if (off.length === 0) continue;
    const times = (resetTimes.get(instance) ?? []).filter((at) => now - at < 1000);
    if (times.length >= RUNAWAY) {
      console.warn(`Tweak mode let go of ${instance.component}'s props: something draws it again on every commit.`);
      kept.delete(instance);
      resetTimes.delete(instance);
      continue;
    }
    resetTimes.set(instance, [...times, now]);
    // Its parent drew it again: what it wrote now is what it goes back to.
    for (const [prop] of off) entry.written.set(prop, given(props, prop));
    set(instance, new Map(off));
  }
}

const stopListening = onCommit(() => {
  if (pending || kept.size === 0) return;
  pending = true;
  queueMicrotask(settle);
});

// A hot update of this module drops its copy: it lets every instance go and stops listening, so the
// old copy never sets them again over the new one's.
import.meta.hot?.dispose(() => {
  for (const instance of [...kept.keys()]) letGo(instance);
  stopListening();
});

/**
 * Sets an instance's props to `wanted`, by name, and keeps them so: a prop it set before and
 * `wanted` leaves out goes back to what its parent wrote. An empty `wanted` lets it go.
 */
export function keepProps(instance: Instance, wanted: ReadonlyMap<string, Wanted>): void {
  const props = instanceProps(instance);
  const was = kept.get(instance);
  if (!props) {
    kept.delete(instance);
    return;
  }
  const written = was?.written ?? new Map<string, Wanted>();
  for (const prop of wanted.keys()) if (!written.has(prop)) written.set(prop, given(props, prop));
  const changes = new Map<string, Wanted>();
  for (const [prop, value] of written) {
    if (wanted.has(prop)) continue;
    written.delete(prop);
    if (given(props, prop) !== value) changes.set(prop, value);
  }
  for (const [prop, value] of wanted) if (given(props, prop) !== value) changes.set(prop, value);
  if (wanted.size === 0) {
    kept.delete(instance);
    resetTimes.delete(instance);
  } else kept.set(instance, { wanted, written });
  set(instance, changes);
}

/** Lets an instance go: each prop set goes back to what its parent wrote. */
export function letGo(instance: Instance): void {
  keepProps(instance, new Map());
}

/** The instances kept now: for a test. */
export const keptInstances = (): Instance[] => [...kept.keys()];
