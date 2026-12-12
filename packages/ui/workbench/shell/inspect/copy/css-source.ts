// A token swap's edit of a `.css` file: at the line the explain layer found for the declaration (its
// `Source.file` and `Source.line`), the value that rule writes for a property, `var(--space-lg)`, swapped
// for another, `var(--space-xl)`. The declaration is read from the file's current text and edited only where
// it is plainly that: the property's own name starts it (a shorthand, `padding` for `padding-top`, would move
// sides the swap doesn't name), and the value is in it as written. Otherwise there is no edit, and the caller
// copies a described line: never a guessed selector, never a guessed line.
//
// Never shipped, nothing from Loupe.

import { escapeRegExp } from "./regexp.js";
import type { TokenSwapTweak } from "./record.js";
import { tokenOfCss } from "./token-css.js";

/** How many lines past its first a declaration's value is read across. */
const REACH = 8;

/** `text` with its comments blanked to spaces (newlines kept), so every offset still names the same character but a comment's words are not read as code. */
const uncommented = (text: string) => text.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, (comment) => comment.replace(/[^\n]/g, " "));

/** The value as a whole word: `2px` is not the end of `12px`, nor the start of `2px-x`. */
const asWritten = (value: string) => new RegExp(`${/^[\w.]/.test(value) ? "(?<![\\w.-])" : ""}${escapeRegExp(value)}${/[\w%]$/.test(value) ? "(?![\\w.%-])" : ""}`, "g");

/** The edit a swap makes in a file's `lines` (as edited so far): the lines it changes by 1-based number, or null where its declaration isn't found as the record says, or what it writes isn't a token alone, `var(--space-xl)`. */
export function editSwap(swap: TokenSwapTweak, lines: readonly string[]): ReadonlyMap<number, string> | null {
  // `to` is spliced into the declaration as it is, so only the form the control records, a token alone: a `\`, a `/*` or a brace would reach the rules after it.
  if (swap.line === undefined || swap.from === "" || tokenOfCss(swap.to) === undefined) return null;
  const first = swap.line - 1;
  if (lines[first] === undefined) return null;
  const chunk = lines.slice(first, first + 1 + REACH).join("\n");
  // What is read is the chunk without its comments: a declaration inside one isn't the rule's.
  const code = uncommented(chunk);
  const firstLine = (lines[first] as string).length;
  // The property at its own name, not the end of a longer one (`gap` is not `column-gap`), once on the declaration's first line: the explain layer gives a line, not a column, so two of them there can't be told apart.
  const heads = [...code.matchAll(new RegExp(`(?<![\\w-])${escapeRegExp(swap.property)}\\s*:`, "gi"))].filter((found) => found.index < firstLine);
  const head = heads[0];
  if (heads.length !== 1 || !head) return null;
  const start = head.index + head[0].length;
  // The value ends at the first `;` or the rule's `}`.
  const end = code.slice(start).search(/[;}]/);
  const stop = end < 0 ? code.length : start + end;
  const whole = asWritten(swap.from);
  const hits = [...code.slice(start, stop).matchAll(whole)];
  if (hits.length === 0) return null;
  // Spliced into the chunk as written, at the offsets the uncommented text found.
  let next = chunk;
  for (const hit of hits.reverse()) next = next.slice(0, start + hit.index) + swap.to + next.slice(start + hit.index + hit[0].length);
  // A value across lines that becomes one would shift every line after it; an edit only replaces lines.
  if (next.split("\n").length !== chunk.split("\n").length) return null;
  const edited = new Map<number, string>();
  for (const [at, line] of next.split("\n").entries()) if (line !== lines[first + at]) edited.set(first + at + 1, line);
  return edited;
}
