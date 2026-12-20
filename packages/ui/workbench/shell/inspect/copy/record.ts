// A tweak's record (the inspect plan's ticket 10, point 9): what the reader changed in a frame, one
// record per tweak, of three kinds. Tweak mode's UI makes them; the copy engine (`index.ts`) turns
// them into the text a reader copies out. Plain data, so it goes through `JSON.stringify` as it is.
//
// Never shipped, nothing from Loupe.

import type { Theme, TypeStyle } from "../../../../src/tokens.js";
import type { Value } from "../../doc.js";

/** The files a copy reads, by repo-relative path: `packages/ui/src/tokens.ts`. */
export type Files = Readonly<Record<string, string>>;

/** The theme a tweak is made in: `light` or `dark` for a token that differs by theme (a colour, a shadow), `null` for one that doesn't. */
export type TweakTheme = Theme | null;

/** The three numbers of a type role that can be tweaked, each a key of `TYPE.<role>`. The family is read-only. */
export type TypeField = keyof Omit<TypeStyle, "family">;

/** What every kind records: the theme where it applies, and where in the code the tweak lands, where that is known. */
type Where = {
  theme: TweakTheme;
  /** The file the change lands in, repo-relative: `packages/ui/src/tokens.ts`. A token value is placed by the engine itself; a swap carries the `.css` the explain layer found. */
  file?: string;
  /** The 1-based line in `file`. */
  line?: number;
};

/** A token's own value changed, so every part that draws it moves: `space-lg`, 10 → 12. */
export type TokenValueTweak = Where & {
  kind: "token-value";
  /** The custom property's name, without the `--`: `space-lg`, `well`, `font-body`. */
  target: string;
  /** For a type role (`font-body`): which of its numbers changed. */
  field?: TypeField;
  /**
   * What the token was and is now. Numbers for a scale (`10` → `12`, px or ms as the scale holds them);
   * for a colour or a shadow of `@loupe/ui`, the source text of its value: a ramp step, `grey[20]` → `grey[24]`.
   * A token of `@loupe/patterns` holds a colour string (`oklch(…)`, as its file writes it) or a number.
   */
  from: number | string;
  to: number | string;
  /**
   * The values as their scale names them, where their source text is no name to read: a shadow,
   * chosen among its theme's lifts, as the lift it is drawn like (`lift-card` → `lift-popover`).
   * The header says these; the diff writes `from` and `to`.
   */
  names?: { from: string; to: string };
  /** How many other parts the token moves, for the header's "also moves 4 parts". */
  alsoMoves?: number;
};

/** A token swapped for one part alone: ScopeMoveButton's `padding-top`, `var(--space-lg)` → `var(--space-xl)`. */
export type TokenSwapTweak = Where & {
  kind: "token-swap";
  /** The part, as the parts tree names it: `ScopeMoveButton`. */
  target: string;
  /** The declaration's own CSS property, as written in the rule: `padding-top`, `border-radius`. */
  property: string;
  /** The value as the rule writes it, and what it becomes: `var(--space-lg)` → `var(--space-xl)`; a literal's swap to a token is `2px` → `var(--radius-2xs)`. */
  from: string;
  to: string;
  /**
   * The declaration's line in `file`, as it read when the swap was placed (its `\r` off): a Save's check
   * that the file still holds the rule it was placed on, compared whole before any edit. Only a swap both
   * boards place alike has it (the Save map's S5). Copy as JSON doesn't carry it.
   */
  written?: string;
  /** How many other parts on the pinned board that rule draws, which a saved swap moves with it: "also moves 4 parts". */
  alsoMoves?: number;
  /**
   * Why a placed swap stays to copy, where the page found it: its themes' boards win by different rules
   * (`themes`), or the rule it was placed on has changed and it couldn't be placed again (`changed`).
   */
  stays?: "themes" | "changed";
};

/**
 * A prop of a component on a board, never saved, copied as the instance's JSX (the workbench-props spec,
 * decision 8): a prop of a Playground's own component, as its Playground declares it (`size`, `md` → `sm`),
 * or of any instance on an example's boards, changed through React (`variant`, `primary` → `secondary`). Its
 * words between the tags are its `children`.
 */
export type PropTweak = Where & {
  kind: "prop";
  /** The prop's name: `size`, or `children` for its words. */
  target: string;
  /** What it was: given, or the component's own default; `null` where that default isn't known. */
  from: Value | null;
  to: Value;
  /** The component whose prop it is: `Button`. */
  component?: string;
  /** An example's instance, by its part's path on its boards (`0.2`); none for a Playground's own component, whose JSX is its code line. */
  instance?: string;
  /** What the instance was written with, the props JSX writes (words, numbers, on and off; its words between the tags): its JSX line's start. */
  written?: Readonly<Record<string, Value>>;
  /** Whether what it draws between its tags is elements, which its JSX line leaves out: `<Button variant="primary">`. */
  elements?: true;
};

/** What the reader changed in a frame: one of the three kinds. */
export type TweakRecord = TokenValueTweak | TokenSwapTweak | PropTweak;

/**
 * Which tweak a record is, for the same row changed twice: kind, target and, where they apply, the type field
 * and theme. A swap, at `at` among the records, is always a tweak of its own: the frame's tweaks hold one per
 * part's row (`tweaks/state.ts`'s `swapKey`, by the part's path, which its record doesn't carry), so two swaps
 * alike are two parts of one name, each a row of the list, though a Save writes their rule once.
 */
function identity(record: TweakRecord, at: number): string {
  if (record.kind === "token-swap") return `swap\0${at}`;
  const extra = record.kind === "token-value" ? [record.field ?? ""] : record.kind === "prop" ? [record.instance ?? ""] : [];
  return [record.kind, record.target, record.theme ?? "", ...extra].join("\0");
}

/**
 * The records as the engine copies them: the same row changed twice is one tweak, from its first `from` to its
 * last `to`, and one changed back to where it started is none; a swap is never one with another (`identity`).
 * Order is the order each tweak first appears in.
 */
export function settle(records: readonly TweakRecord[]): TweakRecord[] {
  const kept = new Map<string, TweakRecord>();
  for (const [at, record] of records.entries()) {
    const key = identity(record, at);
    const first = kept.get(key);
    // Named values keep the first name with the first value.
    const names = first?.kind === "token-value" && record.kind === "token-value" && first.names && record.names ? { names: { from: first.names.from, to: record.names.to } } : {};
    kept.set(key, first ? ({ ...record, from: first.from, ...names } as TweakRecord) : record);
  }
  return [...kept.values()].filter((record) => record.from !== record.to);
}
