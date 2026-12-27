// The three kinds of string a Proposal holds (ADR 0013), and how each is written.
// Copy Proposal's text is pasted into an agent that can edit the repo and run
// commands, so nothing the page, the app or the environment wrote may read as one of
// Loupe's own lines: start a line, close a code span or a fence, or write a heading.
//
//   Page text        a Current value, a row's key (and so an Instance id that holds
//                    it). A JSON string on one line, cut at 80 characters in a change
//                    line with CUT_MARK after it, capped at 500 in the JSON.
//   The designer's   the title, the designer's name, notes, proposed values, the
//   text             value a State is held at. Kept on one line, never cut: the agent
//                    writes a proposed value exactly.
//   Names            component, enclosing function, prop, path, anchor, route, flag
//                    key, repo, commit. Checked by pattern; one that doesn't match is
//                    written as page text is.
//
// Direction controls, U+2028 and U+2029 and control characters are written as `\u`
// escapes wherever they land, the JSON block included: JSON reads them back as the
// same character. Emoji joiners are left alone.
//
// It imports only the call-site grammar, so the reader (`loupe locate`) can share it.

import { anchorPattern, DEFAULT_EXPORT_SCOPE, MODULE_SCOPE } from "../call-site.js";

/** Where a change line cuts page text, in characters. */
export const PAGE_TEXT_IN_LINE = 80;
/** The most characters of page text the JSON holds. */
export const PAGE_TEXT_IN_JSON = 500;
/** What follows page text a change line, or the JSON, cut. */
export const CUT_MARK = "… (cut)";

// C0 and C1 controls, DEL, the bidirectional marks, embeddings, overrides and
// isolates, and the two Unicode line separators. ZWJ and variation selectors are not here.
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu;

const escaped = (char: string): string => `\\u${(char.codePointAt(0) ?? 0).toString(16).padStart(4, "0")}`;

/** Every character that changes how a line reads, or breaks it, as a `\u` escape. Lossless inside a JSON string. */
export function escapeInvisible(text: string): string {
  return text.replace(INVISIBLE, escaped);
}

// What JSON.stringify leaves raw inside a string: it escapes the C0 controls itself,
// and the C0 characters outside its strings are the block's own line breaks.
const RAW_IN_JSON = /[\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu;

/** A value as the JSON block holds it: indented JSON, with what changes how a line reads escaped inside its strings. */
export function jsonBlock(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(RAW_IN_JSON, escaped);
}

const SHORT_ESCAPES: Readonly<Record<string, string>> = { "\n": "\\n", "\r": "\\r", "\t": "\\t" };

/** Any text on one line, nothing cut: the designer's outside quotes (the title, their name), and each line the CLI prints. */
export function oneLine(text: string): string {
  return text.replace(INVISIBLE, (char) => SHORT_ESCAPES[char] ?? escaped(char));
}

/** Any JSON value as one line of JSON. */
function jsonLine(value: unknown): string {
  return escapeInvisible(JSON.stringify(value) ?? "null");
}

/** A string in single quotes, as JavaScript writes one: on one line, and with no double quote raw. */
function singleQuoted(text: string): string {
  return `'${oneLine(text.replace(/\\/g, "\\\\")).replace(/['"]/g, "\\$&")}'`;
}

const KEY = /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u;

/** An object's key in a literal: bare, quoted, or computed for `__proto__`, which bare or quoted sets the prototype instead. */
function keyInLiteral(key: string): string {
  if (key === "__proto__") return `[${singleQuoted(key)}]`;
  return KEY.test(key) ? key : singleQuoted(key);
}

/**
 * The designer's value (a proposed value, a State's, a flag's, a note) as a
 * JavaScript literal on one line, never cut. Its strings are in single quotes:
 * double quotes are the page's, and the rules say what's in them is data.
 */
export function designerValue(value: unknown): string {
  if (typeof value === "string") return singleQuoted(value);
  if (Array.isArray(value)) return `[${value.map(designerValue).join(", ")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).map(([key, entry]) => `${keyInLiteral(key)}: ${designerValue(entry)}`);
    return entries.length === 0 ? "{}" : `{ ${entries.join(", ")} }`;
  }
  return jsonLine(value);
}

// What reads as one character: a base and its marks, a joined emoji, a flag. A
// browser without Intl.Segmenter (Firefox before 125) gets the same cut for these
// from a pattern, so the Toolbar still opens there.
const SEGMENTER = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const CLUSTER = /\r\n|\p{Regional_Indicator}{2}|[^](?:[\p{M}\p{Emoji_Modifier}\u{E0020}-\u{E007F}]|\u200D[^])*/gu;

/** `text` as the characters it reads as, by `Intl.Segmenter`, or by a pattern where there is none. */
export function graphemes(text: string, segmenter: Intl.Segmenter | null = SEGMENTER): string[] {
  return segmenter ? Array.from(segmenter.segment(text), (entry) => entry.segment) : (text.match(CLUSTER) ?? []);
}

/**
 * `text` in at most `max` code points (what the schema's `maxLength` counts), cut
 * only between characters as one reads them, so a joined emoji or a letter and
 * its accent stay whole: what is kept, and whether any was dropped. A first
 * character longer than `max` is cut by code point, so nothing cut is ever empty.
 */
export function capText(text: string, max: number = PAGE_TEXT_IN_JSON): { text: string; cut: boolean } {
  if (text.length <= max) return { text, cut: false };
  let points = 0;
  let end = 0;
  for (const segment of graphemes(text)) {
    points += Array.from(segment).length;
    if (points > max) return { text: end === 0 ? Array.from(text).slice(0, max).join("") : text.slice(0, end), cut: true };
    end += segment.length;
  }
  return { text, cut: false };
}

/**
 * Page text in a line: a JSON string, cut at 80 characters with CUT_MARK after it.
 * `cut` says the JSON already holds it cut, so the mark shows even when it fits.
 */
export function pageText(text: string, cut = false): string {
  const kept = capText(text, PAGE_TEXT_IN_LINE);
  return `${jsonLine(kept.text)}${kept.cut || cut ? CUT_MARK : ""}`;
}

/**
 * A Current value in a line: a string as page text; anything else as one line of
 * JSON, or, past 80 characters, that JSON's text quoted and cut as page text, so
 * a cut never leaves a quote open.
 */
export function pageValue(value: unknown, cut = false): string {
  if (typeof value === "string") return pageText(value, cut);
  const json = JSON.stringify(value) ?? "null";
  return cut || capText(json, PAGE_TEXT_IN_LINE).cut ? pageText(json, true) : escapeInvisible(json);
}

/** Backticks longer than any run inside `text`, and at least `min`: a code span's (1) or a block's (3), which nothing inside can close. */
export function backtickFence(text: string, min: number): string {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map((match) => match[0].length));
  return "`".repeat(Math.max(min, longest + 1));
}

/**
 * Code from the call site (an expression) in a code span: on one line, its
 * whitespace runs as one space, fenced longer than any run of backticks inside it.
 */
export function codeSpan(code: string): string {
  const text = escapeInvisible(code.replace(/\s+/gu, " ").trim());
  const fence = backtickFence(text, 1);
  const pad = text.startsWith("`") || text.endsWith("`") ? " " : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

// ── Names ───────────────────────────────────────────────────────────────────
// What the loader (`transform.ts`), `generate` and the Toolbar write, and nothing
// that could leave a code span or a line: no space, quote, backtick or backslash.

const IDENTIFIER = String.raw`[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*`;
/** A repo-relative POSIX path's part: Next's `[id]`, `(group)` and `@slot` folders included, never `.` or `..`. */
const PART = String.raw`(?!\.\.?(?:\/|$))[\p{L}\p{N}\p{M}_.@()\[\]+,=~$!&-]+`;
const PATH = String.raw`${PART}(?:\/${PART})*`;
/** A pathname as `location` gives it: percent-encoded, so printable ASCII, and no quote, backtick or backslash. */
const ROUTE = String.raw`\/[\x21\x23-\x5B\x5D-\x5F\x61-\x7E]*`;
const ENCLOSING = `(?:${IDENTIFIER}|${MODULE_SCOPE}|${DEFAULT_EXPORT_SCOPE})`;

/**
 * Each kind of name, as a pattern: the one authority. The published schema
 * (`proposal.schema.json`) carries each, written there from here by
 * `strings.test.ts`, which fails while they differ:
 * `pnpm exec vitest run src/proposal/strings.test.ts -u` from packages/loupe writes it.
 */
export const NAME_PATTERNS = {
  /** An imported component's name. */
  component: `^${IDENTIFIER}$`,
  /** The function around a call site, or the scope the loader names when there is none. */
  enclosing: `^${ENCLOSING}$`,
  /** A prop, as JSX writes it: `aria-label` and `xlink:href` too. */
  prop: String.raw`^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D:-]*$`,
  /** A path from the repo root. */
  path: `^${PATH}$`,
  /** Where Loupe's app is, from the repo root: empty for the root itself. */
  appPath: `^(?:${PATH})?$`,
  /** A call site's id, an unanchored Adapter's, or a held page change's route and component (`call-site.ts`). */
  anchor: `^${anchorPattern({ path: PATH, enclosing: ENCLOSING, component: IDENTIFIER, route: ROUTE })}$`,
  /** A page's pathname. */
  route: `^${ROUTE}$`,
  /** A page's origin and path: no query string, no fragment. */
  url: String.raw`^https?:\/\/[\x21\x24-\x3E\x40-\x5B\x5D-\x5F\x61-\x7E]+$`,
  /** A feature flag's key. */
  flag: String.raw`^[\p{L}\p{N}_$][\p{L}\p{N}\p{M}_$.:\/-]*$`,
  /** The repository's name. */
  repo: String.raw`^[\p{L}\p{N}_][\p{L}\p{N}\p{M}_.-]*$`,
  /** A git commit. */
  commit: "^[0-9a-f]{7,64}$",
} as const;

export type NameKind = keyof typeof NAME_PATTERNS;

const COMPILED = Object.fromEntries(
  Object.entries(NAME_PATTERNS).map(([kind, pattern]) => [kind, new RegExp(pattern, "u")]),
) as Record<NameKind, RegExp>;

/** Whether `text` is a name of this kind as Loupe writes one. */
export function isName(kind: NameKind, text: string): boolean {
  return COMPILED[kind].test(text);
}

/** A name as the JSON holds it: itself, or, when it isn't one, page text capped at 500. */
export function nameInJson(kind: NameKind, text: string): string {
  return isName(kind, text) ? text : capText(text).text;
}

/** A name in a line, bare: itself, or page text. */
export function nameText(kind: NameKind, text: string): string {
  return isName(kind, text) ? text : pageText(text);
}

/** Text from a Proposal on one line, quoted and whole, as `loupe locate` prints it, with the cut mark when it was cut. */
export function quotedLine(text: string, cut = false): string {
  return `${jsonLine(text)}${cut ? CUT_MARK : ""}`;
}

/** A name on a line of `loupe locate`'s report: itself, or, when it isn't one, quoted whole. */
export function nameLine(kind: NameKind, text: string): string {
  return isName(kind, text) ? text : quotedLine(text);
}

/** A name in a line, in a code span (`` `<Button>` ``, with `shape` for the brackets): or page text. */
export function codeName(kind: NameKind, text: string, shape: (name: string) => string = (name) => name): string {
  return isName(kind, text) ? `\`${shape(text)}\`` : pageText(text);
}

/** A page's URL as a Proposal keeps it: its origin and path, else null. */
export function urlInProposal(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const kept = `${url.origin}${url.pathname}`;
  return isName("url", kept) ? kept : null;
}
