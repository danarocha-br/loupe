// Token swaps (the inspect plan's tickets 10, point 2, 11, points 1 and 2, and 12's T3): one part's
// property pointed at another token of its family (its padding `space-lg` → `space-xl`), or a literal
// swapped to a token, for that part alone. Only a row the panel reads as one token, or as a literal,
// and the same in both themes, swaps: a formula, a laid-out size, a type role (whose `font` shorthand
// writes three rows at once) and a row whose themes name different tokens don't.
//
// A swap is drawn by the part's own `style`, on each board, `!important`, so no rule of the surface
// wins over it, and the boards' other parts draw as they did. It copies out as a diff of the part's
// `.css` where the explain layer finds the declaration plainly (`declarationOf`): the rule that wins
// on the part itself, written by the row's own property name, naming the token the trace found, or,
// for a literal, the rule the explain layer verified. Anywhere else it is a described line (`../copy`).
//
// Never shipped, nothing from Loupe.

import { useLayoutEffect, useRef } from "react";
import { lineAt } from "../copy/index.js";
import type { TokenSwapTweak } from "../copy/record.js";
import { type CssSource, declarationOf, declarationsIn } from "../explain/index.js";
import { familyOf } from "../explain/values.js";
import { type Part, type PartPath, partsAlong } from "../parts.js";
import { type Reading, type Row, rowCovers, tokenName } from "../rows.js";
import type { Sources } from "../sources.js";
import { tokensOf } from "../trace.js";
import type { SwapTweakEntry } from "./state.js";

/** What a row draws now, as a swap reads it: one token, or a literal. */
export type Current = { kind: "token"; token: string } | { kind: "literal" };

/** What a swappable row draws: its one token, or a literal; undefined for a row that doesn't swap. */
export function currentOf(row: Row): Current | undefined {
  if (row.darkToken) return undefined;
  const cell = row.token;
  if (cell.kind === "literal") return { kind: "literal" };
  if (cell.kind !== "tokens") return undefined;
  const named = cell.segments.flatMap((segment) => segment.token ?? []);
  const [token] = named;
  return named.length === 1 && token !== undefined && cell.css === tokenCss(token) ? { kind: "token", token } : undefined;
}

/** The tokens a row may swap among: by their prefix (`space-`, `radius-`, `lift-`), or any colour. */
function familyOfRow(row: Row): readonly string[] | "colour" | undefined {
  const property = rowCovers(row.property)[0] as string;
  if (property === "box-shadow") return ["lift-"];
  const family = familyOf(property);
  return family === "any" ? "colour" : family;
}

/**
 * The tokens `row` of the part `element` can be swapped to, in the order its surface declares them,
 * the token it draws now among them; undefined for a row that doesn't swap.
 */
export function swapOptions(element: Element, row: Row): string[] | undefined {
  const current = currentOf(row);
  const family = familyOfRow(row);
  const root = element.getRootNode();
  if (!current || !family || !(root instanceof ShadowRoot)) return undefined;
  let tokens: string[];
  try {
    const host = getComputedStyle(root.host);
    tokens = tokensOf(root).filter((token) => {
      if (family !== "colour") return family.some((prefix) => token.startsWith(prefix));
      const value = host.getPropertyValue(`--${token}`).trim();
      return value !== "" && CSS.supports("color", value);
    });
  } catch {
    // A page with no cascade to read (jsdom): nothing to swap to.
    return undefined;
  }
  if (current.kind === "token" && !tokens.includes(current.token)) tokens.unshift(current.token);
  return tokens.length > 0 ? tokens : undefined;
}

/** A token as CSS writes it: `var(--space-xl)`. */
export const tokenCss = (token: string): string => `var(--${token})`;

/** The token a value is, written alone as CSS writes it: `space-xl` for `var(--space-xl)`; undefined for anything else. */
export const tokenOfCss = (css: string): string | undefined => /^var\(--([\w-]+)\)$/.exec(css)?.[1];

/** A swap's value in words: `var(--space-xl)` is `space-xl`; a literal as written, `34px`. */
export const swapWords = (css: string): string => {
  const token = tokenOfCss(css);
  return token ? tokenName(token) : css;
};

/** Whether the explain layer's source of a literal is the declaration found. */
const sameSource = (source: { file: string | null; line: number | null } | null | undefined, found: { file: string | null; line: number | null }) =>
  source !== null && source !== undefined && source.file === found.file && source.line === found.line;

/** What a swap of a row records of where it starts: the property as the file writes it, its value there, and the file and line, where found. */
export type SwapFrom = { property: string; from: string; file?: string; line?: number };

/**
 * Where a swap of `row`, on the part `element`, lands: the declaration its own rule writes it by,
 * where the explain layer finds one for every side the row stands for, by the row's own name, that
 * says what the trace found (its token, or, for a literal, the rule the explain layer verified).
 * Else the row's own property and value, which the copy describes in a line.
 */
export function swapFrom(element: Element, row: Row, reading: Reading | undefined, sources: Sources | undefined): SwapFrom | undefined {
  const current = currentOf(row);
  if (!current) return undefined;
  const sides = rowCovers(row.property);
  // A literal as its rule writes it, where the explain layer verified the same text on every side (`1rem`, not `16px`); else as drawn.
  const written = sides.map((side) => reading?.explained.find((one) => one.property === side)?.source?.written);
  const drawn = written.every((each) => each !== undefined && each === written[0]) ? written[0] : reading?.trace.values.find((value) => value.property === sides[0])?.value;
  const from = current.kind === "token" ? tokenCss(current.token) : drawn;
  if (from === undefined) return undefined;
  let found: ReturnType<typeof declarationOf>[] = [];
  try {
    found = sides.map((side) => declarationOf(element, side, { sources: sources?.css ?? [] }));
  } catch {
    // No walk: no file, and the line says the row's own property and value.
  }
  const [first] = found;
  /**
   * Whether a side's declaration says what the trace found: its token, or for a literal, the rule the
   * explain layer verified. A token row's `from` is a bare `var(--x)` (`currentOf`), so finding it in
   * the declaration's text is finding the token there.
   */
  const agrees = (each: (typeof found)[number], side: string) =>
    each !== null && (current.kind === "token" ? each.written.includes(from) : sameSource(reading?.explained.find((one) => one.property === side)?.source, each));
  // Every side in one file, as found: the line names it, though the declaration can't be edited as it is.
  const file = first?.file && found.every((each, at) => each?.file === first.file && agrees(each, sides[at] as string)) ? first.file : undefined;
  const described = { property: row.property, from, ...(file ? { file } : {}) };
  if (!first || !file || first.line === null || !first.name) return described;
  // One declaration for every side, by the row's own name: `padding` for a `padding` row, never for a `padding-top` one.
  const same = found.every((each) => each?.file === first.file && each.line === first.line && each.name === first.name && each.selector === first.selector);
  const covers = rowCovers(first.name);
  if (!same || covers.length !== sides.length || !sides.every((side) => covers.includes(side))) return described;
  if (current.kind === "token") return { property: first.name, from, file, line: first.line };
  // A literal, written alike on every side.
  const text = first.written;
  if (first.opaque || text.includes("var(") || !found.every((each) => each?.written === text)) return described;
  return { property: first.name, from: text, file, line: first.line };
}

/** A swap as a board draws it: the part, by its path and name, the properties its row stands for, and the value they take. */
export type BoardSwap = { path: PartPath; name: string; properties: readonly string[]; value: string };

/** A swap's tweak as its boards draw it. */
export const boardSwapOf = ({ part, row, record }: SwapTweakEntry): BoardSwap => ({ path: part.path, name: part.name, properties: rowCovers(row), value: record.to });

// Saving a swap (the Save map's S5). A saved swap writes its part's rule, so it is savable only where
// both boards draw the part by that same rule, and every part on the pinned board the rule draws moves
// with it. Once its file's text moves under it, by anything but its own tab's Save, it is placed again.

/** The winning declarations of `sides` on `element`, read with its own `style` for them lifted: a swap's `!important` style would win, and name no rule. Put back as it was, attribute and all. */
function declarationsLifted(element: Element, sides: readonly string[], sources: readonly CssSource[]): ReturnType<typeof declarationOf>[] {
  const styled = "style" in element ? (element as Element & ElementCSSInlineStyle) : undefined;
  const attribute = element.getAttribute("style");
  if (styled) for (const side of sides) styled.style.removeProperty(side);
  try {
    const read = declarationsIn(element, sources);
    return sides.map((side) => read(element, side));
  } finally {
    if (styled && element.getAttribute("style") !== attribute) {
      if (attribute === null) element.removeAttribute("style");
      else element.setAttribute("style", attribute);
    }
  }
}

/** A swap's file and line. */
type Placed = { file: string; line: number };

/**
 * Whether the part on the other board is drawn by the declaration the swap was placed on, for every side
 * its row stands for: the dark board's `box-shadow` of Button's secondary look is another rule (`button.css`'s
 * dark-only one), and saving the light board's would leave it as it was.
 */
export function placedAlike(other: Element | undefined, row: string, placed: Placed, sources: readonly CssSource[]): boolean {
  if (!other) return false;
  try {
    return declarationsLifted(other, rowCovers(row), sources).every((found) => found?.file === placed.file && found.line === placed.line);
  } catch {
    return false;
  }
}

/** The other parts on a board whose every side of `row` the declaration at `placed` draws: what a saved swap of it moves too. */
export function alsoMovesOf(parts: readonly Part[], pinned: Element, row: string, placed: Placed, sources: readonly CssSource[]): number {
  const sides = rowCovers(row);
  const others = [...new Set(parts.map((part) => part.element))].filter((element) => element !== pinned && element.isConnected);
  if (others.length === 0) return 0;
  try {
    const read = declarationsIn(pinned, sources);
    return others.filter((element) => sides.every((side) => {
      const found = read(element, side);
      return found?.file === placed.file && found.line === placed.line;
    })).length;
  } catch {
    return 0;
  }
}

/** The line a declaration is on, as the files' text has it now, its `\r` off: a swap's `written`. */
export function writtenAt(sources: readonly CssSource[], placed: Placed): string | undefined {
  const text = sources.find((source) => source.file === placed.file)?.text;
  return text === undefined ? undefined : lineAt(text, placed.line);
}

/** Where a swap is placed again: the declaration its part is drawn by on every board now, and its value there. */
export type PlacedAgain = Required<Pick<TokenSwapTweak, "property" | "from" | "file" | "line" | "written">>;

/**
 * Places a swap of `row` again on its part on each board, `elements`, after its file's text moved: its
 * own style lifted for one read, the winning declaration of every side on every board, by the row's own
 * name, one file and line, writing one token or one literal, which is the swap's new `from`. Null where
 * it isn't that any more: the swap stays to copy, "its rule changed: swap it again". Never a text search
 * for a look-alike line.
 */
export function placeAgain(elements: readonly Element[], row: string, sources: readonly CssSource[]): PlacedAgain | null {
  const sides = rowCovers(row);
  let found: ReturnType<typeof declarationOf>[][];
  try {
    found = elements.map((element) => declarationsLifted(element, sides, sources));
  } catch {
    return null;
  }
  const first = found[0]?.[0];
  if (elements.length === 0 || !first || first.file === null || first.line === null || !first.name) return null;
  const same = found.every((board) => board.every((each) => each?.file === first.file && each.line === first.line && each.name === first.name && each.written === first.written));
  const covers = rowCovers(first.name);
  if (!same || covers.length !== sides.length || !sides.every((side) => covers.includes(side))) return null;
  const value = first.written;
  // One token, written alone, or one literal: anything else a swap can't name as its `from`.
  if (tokenOfCss(value) === undefined && (first.opaque || value.includes("var(") || value === "")) return null;
  const written = writtenAt(sources, { file: first.file, line: first.line });
  if (written === undefined) return null;
  return { property: first.name, from: value, file: first.file, line: first.line, written };
}

/** An element whose own `style` a swap can set. */
type Styled = Element & ElementCSSInlineStyle;

/** What a swap set on a property, what the property held before it, and whether the element had a `style` attribute then. */
type Applied = { value: string; before: string; priority: string; styled: boolean };

/**
 * Puts back what a property held before a swap, where the swap's own value is still what it holds;
 * an element that had no `style` attribute, and whose style holds nothing now, is left without one.
 */
function putBack(element: Styled, property: string, set: Applied): void {
  if (element.style.getPropertyValue(property) !== set.value) return;
  if (set.before) element.style.setProperty(property, set.before, set.priority);
  else element.style.removeProperty(property);
  if (!set.styled && element.style.length === 0) element.removeAttribute("style");
}

/**
 * Sets `swaps` on the parts of a board, each on its part's own `style`, `!important`, and puts back
 * what each property held once its swap is gone, changed or its part is. A part is the one at the
 * swap's path while it is of the swap's name, or built from it. Runs after every render, and touches a
 * property only where it changes, so the style it sets is no change the board reads again and again.
 */
export function useSwaps(parts: readonly Part[], swaps: readonly BoardSwap[]): void {
  const applied = useRef(new Map<Styled, Map<string, Applied>>());
  useLayoutEffect(() => {
    const wanted = new Map<Styled, Map<string, string>>();
    for (const swap of swaps) {
      const part = partsAlong(parts, swap.path).at(-1);
      if (!part || !(part.name === swap.name || part.builtFrom.some((maker) => maker.name === swap.name))) continue;
      const element = part.element;
      if (!("style" in element)) continue;
      const each = wanted.get(element as Styled) ?? new Map<string, string>();
      for (const property of swap.properties) each.set(property, swap.value);
      wanted.set(element as Styled, each);
    }
    for (const [element, sets] of applied.current) {
      for (const [property, set] of sets) {
        const kept = element.isConnected && wanted.get(element)?.get(property) === set.value && element.style.getPropertyValue(property) === set.value;
        if (kept) continue;
        putBack(element, property, set);
        sets.delete(property);
      }
      if (sets.size === 0) applied.current.delete(element);
    }
    for (const [element, values] of wanted) {
      for (const [property, value] of values) {
        const sets = applied.current.get(element) ?? new Map<string, Applied>();
        if (sets.has(property)) continue;
        // Whether it had a `style` attribute before any swap of its own: the first swap set on it says.
        const styled = sets.values().next().value?.styled ?? element.hasAttribute("style");
        sets.set(property, { value, before: element.style.getPropertyValue(property), priority: element.style.getPropertyPriority(property), styled });
        applied.current.set(element, sets);
        element.style.setProperty(property, value, "important");
      }
    }
  });
  // Gone with the board: every part as it was.
  useLayoutEffect(() => {
    const sets = applied.current;
    return () => {
      for (const [element, each] of sets) for (const [property, set] of each) putBack(element, property, set);
      sets.clear();
    };
  }, []);
}
