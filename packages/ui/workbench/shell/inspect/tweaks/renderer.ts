// React's renderer, as React DevTools reaches it (the workbench-props spec, decision 6): how a prop
// of one instance on a board changes in place, through React's own `overrideProps`, the hook
// DevTools' "edit props" uses. Only that instance draws again; nothing is written.
//
// What this relies on, checked against React 19.2.4 (`react-dom-client.development.js`) and held by
// `renderer.test.tsx`, which fails loudly where React stops providing any of it:
// - as `react-dom` loads, its development build calls `__REACT_DEVTOOLS_GLOBAL_HOOK__.inject(internals)`,
//   where a hook is defined and has `supportsFiber`, and isn't `isDisabled`;
// - `internals.overrideProps(fiber, path, value)` sets the fiber's pending props to its last drawn
//   props with `path` set to `value` (the empty path: `value` is its props whole), on both of the
//   fiber's pair, and schedules a sync render of that fiber alone;
// - after each commit, React calls the hook's `onCommitFiberRoot(rendererID, root, …)`.
// A production build has none of this, and nothing here ships.
//
// An override lasts until the instance's parent draws it again with the props it was written with
// (a page's `Variant`, a Playground pressed): `keepProps` sets it again after each commit where
// the instance no longer has it (`overrides.ts`).
//
// The hook must be there before `react-dom` loads: each workbench's `main.tsx` imports this module
// first (the patterns' through `@loupe/ui/workbench/renderer`). Vite's React Refresh preamble puts a
// hook of its own in the page before any module, and React DevTools does where it is installed;
// either way this wraps the one there, and a page with none gets a minimal one. What it keeps, the
// renderer and who listens for commits, lives on the hook, so a hot update of this module finds it
// there. Never in `src`.

/** What React gives DevTools, as far as this reads it. */
export type RendererInternals = {
  version?: string;
  rendererPackageName?: string;
  overrideProps?: (fiber: unknown, path: readonly (string | number)[], value: unknown) => void;
};

const KEPT = Symbol.for("loupe.workbench.renderer");

/** What the wrapped hook keeps: React DOM's renderer, once injected, and who listens for commits. */
type Kept = { renderer?: RendererInternals; committed: Set<() => void> };

/** The global hook, as far as this writes it. */
type Hook = {
  supportsFiber?: boolean;
  isDisabled?: boolean;
  renderers?: Map<number, RendererInternals>;
  inject(internals: RendererInternals): number;
  onCommitFiberRoot?: (...args: unknown[]) => void;
  onCommitFiberUnmount?: (...args: unknown[]) => void;
  [KEPT]?: Kept;
};

type Host = { __REACT_DEVTOOLS_GLOBAL_HOOK__?: Hook };

const isReactDom = (internals: RendererInternals) => internals.rendererPackageName === "react-dom";

/**
 * Puts the hook in place, or wraps the one there, so `react-dom`'s renderer is kept as it loads,
 * and every commit is heard; what it keeps. Once per page: called again, it gives what the first
 * call keeps. A renderer injected before it (a hook that keeps them, as DevTools' does) is taken
 * from the hook's own list.
 */
export function installRendererHook(host: Host = globalThis as Host): Kept {
  let hook = host.__REACT_DEVTOOLS_GLOBAL_HOOK__;
  if (!hook) {
    let next = 0;
    hook = { renderers: new Map(), supportsFiber: true, inject: () => next++, onCommitFiberRoot() {}, onCommitFiberUnmount() {} };
    host.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
  }
  const already = hook[KEPT];
  if (already) return already;
  const kept: Kept = { committed: new Set() };
  hook[KEPT] = kept;
  const inject = hook.inject;
  hook.inject = function (this: Hook, internals: RendererInternals) {
    const id = inject.call(this, internals);
    if (isReactDom(internals)) kept.renderer ??= internals;
    return id;
  };
  for (const internals of hook.renderers?.values() ?? []) if (isReactDom(internals)) kept.renderer ??= internals;
  const onCommit = hook.onCommitFiberRoot;
  hook.onCommitFiberRoot = function (this: Hook, ...args: unknown[]) {
    onCommit?.apply(this, args);
    for (const listener of [...kept.committed]) listener();
  };
  return kept;
}

const kept = installRendererHook();

/** React DOM's renderer, where it was injected with `overrideProps`; else none, and props don't change. */
export const rendererOf = (): RendererInternals | undefined => (typeof kept.renderer?.overrideProps === "function" ? kept.renderer : undefined);

/** Why props can't change here, in words; none where they can. */
export function rendererProblem(): string | undefined {
  if (!kept.renderer) return "React's renderer isn't reachable: the workbench's hook wasn't in place before React loaded";
  if (typeof kept.renderer.overrideProps !== "function") return `React ${kept.renderer.version ?? "DOM"} no longer gives DevTools overrideProps`;
  return undefined;
}

/** Listens for every commit React makes, until the returned function is called. */
export function onCommit(listener: () => void): () => void {
  kept.committed.add(listener);
  return () => kept.committed.delete(listener);
}
