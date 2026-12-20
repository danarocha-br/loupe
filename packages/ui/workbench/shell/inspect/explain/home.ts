// A literal by design (the inspect plan's slice 8b; its tickets 01 and 06, point 5): a value no
// rule of the stylesheet writes, set in a component's own source instead, its home. The icon's
// stroke is one: `strokeWidth={1.25}` on the `<svg>` `icon.tsx` draws, which the label names as
// `1.25 · icon.tsx` rather than `1.25 · literal`.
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

/** A number as code writes it: `1.5`, `-2`, `.5`. */
const NUMBER = "-?\\d*\\.?\\d+";

/**
 * `text` with its comments blanked, `//` to the line's end and `/* … *\/` wherever it is (in JSX,
 * `{/* … *\/}`, even after an apostrophe in JSX text), its lines kept where they were: a comment is
 * no place a value is written. Strings are read past, so a `//` in one is no comment; a quote that
 * isn't one (an apostrophe in JSX text) ends with its line. Where it misreads, a `//` in JSX text,
 * it blanks more, and finds fewer homes.
 */
export function withoutComments(text: string): string {
  let out = "";
  let quote = "";
  for (let at = 0; at < text.length; at++) {
    const char = text[at] as string;
    // A JSX comment, `{/* … */}`, wherever it is: an apostrophe in JSX text (`Don't`) is no string.
    const jsx = char === "{" && text.startsWith("/*", at + 1);
    if (quote && !jsx) {
      out += char;
      if (char === "\\") out += text[++at] ?? "";
      else if (char === quote || (char === "\n" && quote !== "`")) quote = "";
      continue;
    }
    if (jsx) {
      quote = "";
      out += char;
      continue;
    }
    if (char === "/" && (text[at + 1] === "/" || text[at + 1] === "*")) {
      const end = text[at + 1] === "/" ? text.indexOf("\n", at) : text.indexOf("*/", at + 2) + 2;
      const comment = text.slice(at, end < at + 2 ? text.length : end);
      out += comment.replace(/[^\n]/g, " ");
      at += comment.length - 1;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    out += char;
  }
  return out;
}

/**
 * The line, from 1, of the one place in a component's `text` that writes `written`: an attribute
 * (`strokeWidth={1.5}`, `stroke-width="1.5"`) or a key of a `style={{ … }}` written whole on that
 * line (`style={{ width: 12 }}`, `style={{ "min-width": "12px" }}`), the value alone, nothing computed
 * from it. A length React writes in px may be its bare number, unquoted; a string is as written.
 * Comments are no place. Undefined where no line writes it, or more than one.
 */
export function homeLine(text: string, written: Pick<Written, "via" | "name" | "text">): number | undefined {
  const names = [...new Set([camel(written.name), written.name])].map(escape).join("|");
  const exact = escape(written.text);
  const isNumber = new RegExp(`^${NUMBER}$`);
  const bare = written.via === "style" && PX.test(written.name) && /px$/.test(written.text) ? written.text.slice(0, -2) : undefined;
  // Unquoted, a number: the attribute's text, or a length's bare number in a style.
  const number = [written.text, bare].filter((each): each is string => each !== undefined && isNumber.test(each)).map(escape).join("|") || "(?!)";
  const pattern =
    written.via === "attribute"
      ? new RegExp(`(?:^|[\\s{(])(?:${names})\\s*=\\s*(?:\\{\\s*(?:(["'\`])${exact}\\1|(?:${number}))\\s*\\}|(["'])${exact}\\2)`)
      : new RegExp(`(?:^|[\\s{,])(?:(["']?)(?:${names})\\1)\\s*:\\s*(?:(["'\`])${exact}\\2|(?:${number}))(?=\\s*[,}])`);
  // Where a value may be written on a line: anywhere, for an attribute; in a `style={{ … }}` written there, for a style.
  const places = (line: string) => (written.via === "attribute" ? [line] : [...line.matchAll(/(?:^|[\s<])style=\{\{([^{}]*)\}\}/g)].map((match) => ` ${match[1]} }`));
  const lines = withoutComments(text).split("\n");
  const found = lines.flatMap((line, at) => (places(line).some((place) => pattern.test(place)) ? [at + 1] : []));
  return found.length === 1 ? found[0] : undefined;
}
