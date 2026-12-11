// The shell's store (the Save map's S3; its tickets 01 and 03, point 2): the text of the files the
// inspect view reads, and `@loupe/ui`'s token values, as they are now. Vite gives the page both
// once, as it loads: the `?raw` globs a workbench hands the shell (`InspectSources`), and the token
// module every reader imports. A `.css` edit swaps the surfaces' stylesheet in place, and a Save's
// own write to a `tokens.ts` will too, so nothing reloads and both go stale. `mountWorkbench`'s
// `draw({ files })` refreshes them here instead, with each changed file's text by its repository
// path: from the "saved" event, the stylesheet event's `.css` text, or a Save's answer.
//
// Everything in the shell that read them at import reads them through here: Tweak mode's scales and
// `from` values (`tweaks/editable.ts`), a colour's or a shadow's steps and source text together
// (`tweaks/themed.ts`, its cache cleared at each refresh), the swatches' ground (`tweak.tsx`), the
// copy engine's base text, the explain index and the Part panel's token lines (`liveSources`, the
// view's `Sources` with this text in), and the page's font stacks (`FONT`, `../index.tsx`).
//
// Left stale until a reload: what ships, which can't read a store of the workbench's. Those are
// `tooltip.tsx`'s `SPACE.sm` and `SPACE.md`, `footer.tsx`'s and `sheet.tsx`'s `DURATION`, and the
// fonts' `MONO_FACE`, which `registerFonts` registers once.
//
// A refresh is all or nothing: a new `tokens.ts` text is held back until its module has loaded,
// then the text and the values change in one step, so no reader ever sees one half new. A refresh
// from the text the store already has changes nothing. Never shipped, nothing from Loupe.

import { useSyncExternalStore } from "react";
import * as TOKENS from "../../../src/tokens.js";
import type { Files } from "./copy/record.js";
import { UI_TOKENS } from "./copy/tokens-source.js";
import type { CssSource } from "./explain/index.js";
import type { Sources } from "./sources.js";

/** `@loupe/ui`'s token module: its values, and the functions that build from them (`font`). */
export type TokenValues = typeof TOKENS;

/** Loads `@loupe/ui`'s token module anew, its text as it is on disk now. */
export type TokenLoader = () => Promise<TokenValues>;

/** What the store holds, `held`, replaced whole at each refresh. */
type Held = {
  /** Counts the refreshes that changed something: 0 as the page loads. */
  revision: number;
  values: TokenValues;
  /** The files' text a refresh gave, by repository path; a file none gave is as Vite served it. */
  files: ReadonlyMap<string, string>;
};

let held: Held = { revision: 0, values: TOKENS, files: new Map() };

/** The files' text as Vite served it, as the page loaded: `@loupe/ui`'s `tokens.ts`, and each `Sources` the view was given (`liveSources`). */
const served = new Map<string, string>([[UI_TOKENS, Object.values(import.meta.glob<string>("../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }))[0] ?? ""]]);

/** `@loupe/ui`'s token values as they are now. */
export const tokenValues = (): TokenValues => held.values;

/** A file's text as it is now, by its repository path: undefined for a file the store never saw. */
export const fileText = (file: string): string | undefined => held.files.get(file) ?? served.get(file);

/** Counts the refreshes that changed something, for a cache to know its values are old. */
export const revision = (): number => held.revision;

const listeners = new Set<() => void>();

/** Calls `listener` after each refresh that changed something; gives back the way to stop. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The store's revision, a component drawn again at each refresh that changed something. */
export const useRevision = (): number => useSyncExternalStore(subscribe, revision);

/** `tokens.ts`'s module URL, as Vite serves it: a query of its own makes the browser evaluate it again. */
const TOKENS_URL = new URL("../../../src/tokens.ts", import.meta.url).href;

/** The last `?t=` given: Vite's own timestamp, 13 digits, which its server takes off the module's id, made to grow at each load. */
let stamp = 0;

/**
 * `@loupe/ui`'s token module, evaluated again by a dynamic import with a fresh `?t=`. Vite's server
 * takes the `t` off before it looks in its cache, so it serves the file as it last read it: as it is
 * now once its watcher has seen the change (`loadNew` waits for that).
 */
export function importTokens(): Promise<TokenValues> {
  stamp = Math.max(Date.now(), stamp + 1);
  return import(/* @vite-ignore */ `${TOKENS_URL}?t=${stamp}`) as Promise<TokenValues>;
}

/** The refreshes, one after another, in the order they were asked for. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Takes files' new text, by repository path, and `@loupe/ui`'s token values with it when its
 * `tokens.ts` is among them (`load`, a dynamic import by default). Resolves to whether anything
 * changed: a file given its own text again changes nothing. Rejects, changing nothing, where the
 * module doesn't load.
 */
export function refresh(files: Files, load: TokenLoader = importTokens): Promise<boolean> {
  const run = queue.then(() => apply(files, load));
  queue = run.catch(() => undefined);
  return run;
}

/** How many times a load is made, `RETRY_MS` apart, while it gives back the values the store has. */
const TRIES = 10;
const RETRY_MS = 50;

/**
 * The token module for a new `tokens.ts` text. A Save's answer can come before Vite's watcher has
 * seen its write, and a load then gives the old file's values: one that gives back the values the
 * store already has is made again, half a second at most. A text whose values are those (a comment
 * changed) is taken with them once the tries are spent.
 */
async function loadNew(load: TokenLoader): Promise<TokenValues> {
  const before = JSON.stringify(held.values);
  let values = await load();
  for (let tried = 1; tried < TRIES && JSON.stringify(values) === before; tried++) {
    await new Promise((wait) => setTimeout(wait, RETRY_MS));
    values = await load();
  }
  return values;
}

async function apply(files: Files, load: TokenLoader): Promise<boolean> {
  const changed = Object.entries(files).filter(([file, text]) => fileText(file) !== text);
  if (changed.length === 0) return false;
  const values = changed.some(([file]) => file === UI_TOKENS) ? await loadNew(load) : held.values;
  const given = new Map(held.files);
  // A file given back the text Vite served (`git checkout`) is read as served again.
  for (const [file, text] of changed) {
    if (served.get(file) === text) given.delete(file);
    else given.set(file, text);
  }
  held = { revision: held.revision + 1, values, files: given };
  for (const listener of listeners) listener();
  return true;
}

/** The view's `Sources` already overlaid at a revision, by the `Sources` they were made from. */
const overlaid = new WeakMap<Sources, { revision: number; sources: Sources }>();
const seen = new WeakSet<Sources>();

/**
 * The view's sources with the store's text in: each file a refresh gave is read as it gave it.
 * The same `Sources` until a refresh changes something, then new arrays, so the explain layer
 * indexes its `.css` again (its index is kept by the array) and the view reads its part again.
 */
export function liveSources(sources: Sources): Sources {
  if (!seen.has(sources)) {
    seen.add(sources);
    for (const { file, text } of [...sources.tokens, ...sources.css]) if (!served.has(file)) served.set(file, text);
  }
  if (held.files.size === 0) return sources;
  const known = overlaid.get(sources);
  if (known?.revision === held.revision) return known.sources;
  const current = (list: readonly CssSource[]) => list.map((each) => ({ file: each.file, text: held.files.get(each.file) ?? each.text }));
  const live: Sources = { css: current(sources.css), tokens: current(sources.tokens), code: sources.code, props: sources.props };
  overlaid.set(sources, { revision: held.revision, sources: live });
  return live;
}
