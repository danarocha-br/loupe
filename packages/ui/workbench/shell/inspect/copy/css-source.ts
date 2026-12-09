// A token swap's edit of a `.css` file: at the line the explain layer found for the declaration (its
// `Source.file` and `Source.line`), the value that rule writes for a property, `var(--space-lg)`, swapped
// for another, `var(--space-xl)`. The declaration is read from the file's current text and edited only where
// it is plainly that: the property's own name starts it (a shorthand, `padding` for `padding-top`, would move
// sides the swap doesn't name), and the value is in it as written. Otherwise there is no edit, and the caller
// copies a described line: never a guessed selector, never a guessed line.
//
// Never shipped, nothing from Loupe.

import type { TokenSwapTweak } from "./record.js";

/** How many lines past its first a declaration's value is read across. */
const REACH = 8;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The value as a whole word: `2px` is not the end of `12px`, nor the start of `2px-x`. */
const asWritten = (value: string) => new RegExp(`${/^[\w.]/.test(value) ? "(?<![\\w.-])" : ""}${escape(value)}${/[\w%]$/.test(value) ? "(?![\\w.%-])" : ""}`, "g");

/** The edit a swap makes in a file's `lines` (as edited so far): the lines it changes by 1-based number, or null where its declaration isn't found as the record says. */
export function editSwap(swap: TokenSwapTweak, lines: readonly string[]): ReadonlyMap<number, string> | null {
  if (swap.line === undefined || swap.from === "" || /[;{}\n]/.test(swap.to) || swap.to.trim() === "") return null;
  const first = swap.line - 1;
  if (lines[first] === undefined) return null;
  const chunk = lines.slice(first, first + 1 + REACH).join("\n");
  // The property at its own name, not the end of a longer one (`gap` is not `column-gap`), on the declaration's first line.
  const head = new RegExp(`(?<![\\w-])${escape(swap.property)}\\s*:`, "i").exec(chunk);
  if (!head || head.index >= (lines[first] as string).length) return null;
  const start = head.index + head[0].length;
  // The value ends at the first `;` or the rule's `}`.
  const end = chunk.slice(start).search(/[;}]/);
  const value = end < 0 ? chunk.slice(start) : chunk.slice(start, start + end);
  const written = asWritten(swap.from);
  if (value.search(written) < 0) return null;
  const next = chunk.slice(0, start) + value.replace(written, () => swap.to) + chunk.slice(start + value.length);
  const edited = new Map<number, string>();
  for (const [at, line] of next.split("\n").entries()) if (line !== lines[first + at]) edited.set(first + at + 1, line);
  return edited;
}
