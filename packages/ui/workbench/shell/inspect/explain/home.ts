// A literal by design (the inspect plan's slice 8b; its tickets 01 and 06, point 5): a value no
// rule of the stylesheet writes, set in a component's own source instead, its home. The icon's
// stroke is one: `strokeWidth={1.5}` on the `<svg>` `icon.tsx` draws, which the label names as
// `1.5 · icon.tsx` rather than `1.5 · literal`.
//
// The explain layer says which element carries such a value and how (`Written`: an SVG
// presentation attribute, or the element's own `style`), and the parts module which Loupe file
// that element was written in (`writtenIn`). This finds the line in that file's text that writes
// it: the attribute or the style's key, by its JSX or its HTML name, with the value as written,
// a number or a string, `px` or not. Only where exactly one line of the file is that, as the
// `.css` lines are found (`source.ts`): two lines writing it, a value computed in code
// (`width={size}`), a sample's style: no home, and the label says `literal` as before. Never a
// guess.

import type { Written } from "./index.js";

/** A property's name as JSX writes it: `stroke-width` is `strokeWidth`. */
const camel = (name: string) => name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** `text` safe inside a regular expression. */
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Properties React writes a bare number in px for, of those the trace reads: lengths. `line-height`, `opacity` and the like keep it unitless. */
const PX = /^(?:(?:min-|max-)?(?:width|height)|(?:padding|margin)-\w+|(?:row-|column-)?gap|border-[\w-]*(?:radius|width)|font-size|letter-spacing)$/;

/** A line that is only a comment: `// width: 12`, a doc comment's `* strokeWidth={1.5}`. */
const COMMENT = /^\s*(?:\/\/|\/\*|\*)/;

/**
 * The line, from 1, of the one place in a component's `text` that writes `written`: an attribute
 * (`strokeWidth={1.5}`, `stroke-width="1.5"`) or a key of a `style` object written on that line
 * (`style={{ width: 12 }}`, `style={{ "min-width": "12px" }}`). A length React writes in px may be
 * its bare number, unquoted; a string is as written. Comments are no place. Undefined where no
 * line writes it, or more than one.
 */
export function homeLine(text: string, written: Pick<Written, "via" | "name" | "text">): number | undefined {
  const names = [...new Set([camel(written.name), written.name])].map(escape).join("|");
  const exact = escape(written.text);
  const bare = written.via === "style" && PX.test(written.name) ? /^(-?\d*\.?\d+)px$/.exec(written.text)?.[1] : undefined;
  // Unquoted, a number: the attribute's text, or a length's bare number in a style.
  const number = [...(/^-?\d*\.?\d+$/.test(written.text) ? [exact] : []), ...(bare === undefined ? [] : [escape(bare)])].join("|") || "(?!)";
  const pattern =
    written.via === "attribute"
      ? new RegExp(`(?:^|[\\s{(])(?:${names})\\s*=\\s*(?:\\{\\s*(?:(["'\`])${exact}\\1|(?:${number}))\\s*\\}|(["'])${exact}\\2)`)
      : new RegExp(`(?:^|[\\s{,])(?:(["']?)(?:${names})\\1)\\s*:\\s*(?:(["'\`])${exact}\\2|(?:${number})(?![\\w.]))`);
  const found = text.split("\n").flatMap((line, at) => (!COMMENT.test(line) && (written.via === "attribute" || /\bstyle\s*=/.test(line)) && pattern.test(line) ? [at + 1] : []));
  return found.length === 1 ? found[0] : undefined;
}
