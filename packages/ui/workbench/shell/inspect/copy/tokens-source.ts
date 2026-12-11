// Where a token's value is written, and the line that changes it. The two `tokens.ts` files are plain
// objects of numbers and strings, one line to a token, so a token is found by its object's opening
// line and its key: `SPACE`'s `lg: 10,`; a colour or a shadow by its theme's block, `LIGHT_COLOR` or the
// `dark` of `COLOR`, `well: stone[98],`; a type role's three numbers on its one line, `TYPE.body`'s.
// The files' own layout (an object closes on a line indented as its opening line was) is what is read; a
// token this can't place is copied as a described line instead, never a guessed edit.
//
// Never shipped, nothing from Loupe.

import { escapeRegExp } from "./regexp.js";
import type { Files, TokenValueTweak, TweakTheme, TypeField } from "./record.js";

/** The design system's tokens, repo-relative: the file a token of the system is written in. */
export const UI_TOKENS = "packages/ui/src/tokens.ts";
/** The Toolbar's own tokens: the page's marks, the peek's glass, the page map's hues. */
export const PATTERNS_TOKENS = "packages/patterns/src/tokens.ts";

/** Where in a file a token's value is, as a way to find its line. */
type Slot = {
  file: string;
  /** What to find first, then inside what it opens, and so on: `export const COLOR`, then its `  dark: {`. For a `const` or an `array`, the line itself. */
  anchors: RegExp[];
  /** An object's key, an array's index, or nothing for `export const NAME = value;`. */
  key?: string | number;
  shape: "entry" | "const" | "array";
  /** A colour or shadow of the system is written as source text, a ramp step; any other string is a string literal. */
  source?: boolean;
  field?: TypeField;
};

/** The scales of `@loupe/ui`: a token `space-lg` is `SPACE`'s `lg`. */
const SCALES: Record<string, string> = { space: "SPACE", radius: "RADIUS", height: "HEIGHT", opacity: "OPACITY", duration: "DURATION", ease: "EASE" };

/** `bodyStrong` from `body-strong`: a custom property's name as the key an object writes it. */
const camel = (name: string) => name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

const open = (name: string) => new RegExp(`^(?:export )?const ${name}\\b`);

/** The slots a token can be in: the Toolbar's own first, since a name like `duration-map` is one of them and not `DURATION`'s. */
function slotsOf(target: string, theme: TweakTheme, field: TypeField | undefined): Slot[] {
  const own = (anchors: RegExp[], key?: string | number, shape: Slot["shape"] = "entry"): Slot[] => [{ file: PATTERNS_TOKENS, anchors, key, shape }];
  const hue = /^map-hue-(\d+)$/.exec(target);
  if (hue) return own([open("MAP_HUES")], Number(hue[1]), "array");
  if (target === "duration-map") return own([open("MAP_DURATION")], undefined, "const");
  const shadow = /^page-(.+)-shadow$/.exec(target);
  if (shadow) return own([open("PAGE_SHADOW")], camel(shadow[1] as string));
  const page = /^page-(.+)$/.exec(target);
  if (page) return own([open("PAGE")], camel(page[1] as string));
  const peek = /^peek-(.+)$/.exec(target);
  if (peek) return own([open("PEEK")], camel(peek[1] as string));

  const [prefix = "", ...rest] = target.split("-");
  const key = rest.join("-");
  const scale = SCALES[prefix];
  if (scale && key) return [{ file: UI_TOKENS, anchors: [open(scale)], key, shape: "entry" }];
  if (prefix === "font" && key && field) return [{ file: UI_TOKENS, anchors: [open("TYPE")], key: camel(key), shape: "entry", field }];
  // A colour or a shadow: in its theme's block, the colours' before the shadows'.
  if (theme === null || prefix === "font") return [];
  const inTheme = (colour: boolean): RegExp[] => {
    const name = colour ? "COLOR" : "SHADOW";
    return theme === "light" ? [open(`LIGHT_${name}`)] : [open(name), /^ {2}dark: \{/];
  };
  return [true, false].map((colour) => ({ file: UI_TOKENS, anchors: inTheme(colour), key: target, shape: "entry", source: true }));
}

/** Whether a token differs by theme, so a tweak of it is made in one: a colour or a shadow of the system. */
export const isThemed = (target: string): boolean => slotsOf(target, "light", undefined).some((slot) => slot.source);

const indentOf = (line: string) => line.length - line.trimStart().length;

/** The first line in `[from, to)` that an anchor matches, and the line where what it opens closes: the first after it that is indented as it is and starts with `}`. */
function block(lines: readonly string[], anchor: RegExp, from: number, to: number): [number, number] | null {
  for (let at = from; at < to; at++) {
    if (!anchor.test(lines[at] as string)) continue;
    const indent = indentOf(lines[at] as string);
    // An object written on one line (`SPACE = { lg: 10 };`) has no line of its own entries.
    const text = lines[at] as string;
    if ((text.match(/\{/g)?.length ?? 0) <= (text.match(/\}/g)?.length ?? 0)) return null;
    for (let end = at + 1; end < to; end++) if (indentOf(lines[end] as string) === indent && (lines[end] as string).trimStart().startsWith("}")) return [at, end];
    return null;
  }
  return null;
}

/** The 0-based index of the line a slot names, or null where the file doesn't have it. */
function find(lines: readonly string[], slot: Slot): number | null {
  let [from, to] = [0, lines.length];
  const { anchors } = slot;
  for (const [at, anchor] of anchors.entries()) {
    const last = at === anchors.length - 1;
    // A `const` or an `array` is its line alone, not a block.
    if (last && slot.shape !== "entry") {
      const line = lines.findIndex((text, index) => index >= from && index < to && anchor.test(text));
      return line < 0 ? null : line;
    }
    const found = block(lines, anchor, from, to);
    if (!found) return null;
    [from, to] = [found[0] + 1, found[1]];
  }
  const indent = indentOf(lines[from - 1] as string) + 2;
  const entry = new RegExp(`^ {${indent}}(?:"${escapeRegExp(String(slot.key))}"|${escapeRegExp(String(slot.key))})\\s*:`);
  for (let line = from; line < to; line++) if (entry.test(lines[line] as string)) return line;
  return null;
}

/** A value as the file writes it. */
function written(slot: Slot, value: number | string): string {
  return typeof value === "number" || slot.source ? String(value) : JSON.stringify(value);
}

/** A ramp step as the file writes it: `grey[20]`. */
const RAMP_STEP = /^[A-Za-z_][A-Za-z0-9_]*\[\d+\]$/;
/** `alpha(grey[100], 0.07)`: a step at an opacity, one space after the comma, as the file writes it. */
const RAMP_ALPHA = /^alpha\([A-Za-z_][A-Za-z0-9_]*\[\d+\], \d+(?:\.\d+)?\)$/;
/** That call as the only interpolation a lift's template may contain. */
const TEMPLATE_ALPHA = /^\$\{alpha\([A-Za-z_][A-Za-z0-9_]*\[\d+\], \d+(?:\.\d+)?\)\}/;

/**
 * A colour or a shadow as `tokens.ts` writes it. A source slot is pasted into that file as an
 * expression, and the dev server imports the file, so a `to` of any other shape is left unplaced:
 * `"none"` or `"transparent"`, `grey[20]`, `alpha(grey[100], 0.07)`, or a template literal whose
 * only interpolations are `${alpha(name[step], number)}`.
 */
function sourceForm(value: string): boolean {
  if (value === '"none"' || value === '"transparent"') return true;
  if (RAMP_STEP.test(value) || RAMP_ALPHA.test(value)) return true;
  return shadowTemplate(value);
}

/** A template literal, backticks included, whose `${...}` are only `alpha(name[step], number)`. */
function shadowTemplate(value: string): boolean {
  if (value.length < 2 || value[0] !== "`" || value[value.length - 1] !== "`") return false;
  let at = 1;
  const end = value.length - 1;
  while (at < end) {
    // A raw backtick ends the literal; a backslash could hide one, or a `${`. A line separator
    // splits the line. The file's lifts have none of these.
    if (value[at] === "`" || value[at] === "\\" || value[at] === "\u2028" || value[at] === "\u2029") return false;
    if (value.startsWith("${", at)) {
      const call = TEMPLATE_ALPHA.exec(value.slice(at));
      if (!call) return false;
      at += call[0].length;
      continue;
    }
    at += 1;
  }
  return true;
}

/** A type role's number of `field` on its line, as a whole number: `4e2` or `0x10` is not `4` or `0` with something after it. */
const fieldNumber = (field: TypeField) => new RegExp(`(\\b${field}:\\s*)(-?\\d+(?:\\.\\d+)?)(?=\\s*(?:,|\\}|//|$))`, "g");
/** An object's entry: its key, its value, the comma, and a comment after. */
const ENTRY = /^(\s*(?:"[^"]+"|[\w-]+)\s*:\s*)(.*?)(,)(\s*\/\/.*)?$/;
/** `export const NAME = value;`, with a type and a comment after. */
const CONSTANT = /^(\s*(?:export )?const \w+(?:\s*:[^=]+)?\s*=\s*)(.*?)(;)(\s*\/\/.*)?$/;
/** An array on its line: what comes before its `[`, its items, and its `]` on. */
const ARRAY = /^(.*?\[)(.*)(\].*)$/;

/** The line with the slot's value replaced, or null where it is not shaped as this reads. */
function replaced(line: string, slot: Slot, value: number | string): string | null {
  const next = written(slot, value);
  // One line stays one line: an expression across lines is described, not patched.
  if (/[\r\n]/.test(next)) return null;
  // Anything but a form `tokens.ts` already writes would run when the dev server imports the file.
  if (slot.source && !sourceForm(next)) return null;
  if (slot.field) {
    const number = fieldNumber(slot.field);
    const hits = line.match(number)?.length ?? 0;
    return hits === 1 && typeof value === "number" ? line.replace(number, (_, head: string) => `${head}${next}`) : null;
  }
  if (slot.shape === "entry") {
    const entry = ENTRY.exec(line);
    return entry ? `${entry[1]}${next}${entry[3]}${entry[4] ?? ""}` : null;
  }
  if (slot.shape === "const") {
    const constant = CONSTANT.exec(line);
    return constant ? `${constant[1]}${next}${constant[3]}${constant[4] ?? ""}` : null;
  }
  const array = ARRAY.exec(line);
  if (!array || typeof slot.key !== "number") return null;
  const items = (array[2] as string).split(",").map((item) => item.trim());
  if (slot.key >= items.length) return null;
  items[slot.key] = next;
  return `${array[1]}${items.join(", ")}${array[3]}`;
}

/** A string literal's text, `"ease-out"` read as `ease-out`; anything else as it is written. */
function unquoted(raw: string): string {
  if (/^"(?:[^"\\\n]|\\.)*"$/.test(raw)) {
    try {
      return JSON.parse(raw) as string;
    } catch {
      // An escape JSON doesn't have (`\x41`): read as written, so a `from` checked against it never matches by accident.
      return raw;
    }
  }
  return /^'([^'\\\n]*)'$/.exec(raw)?.[1] ?? raw;
}

/**
 * The slot's value as the line writes it, `replaced`'s inverse: a number's digits, a colour's or a shadow's
 * source text (`grey[20]`), a string literal's text, an array's item. The text a record's `from` is: a Save
 * checks one against the other. Null where the line is not shaped as this reads.
 */
function read(line: string, slot: Slot): string | null {
  if (slot.field) {
    const hits = [...line.matchAll(fieldNumber(slot.field))];
    return hits.length === 1 ? ((hits[0] as RegExpExecArray)[2] as string) : null;
  }
  let raw: string | undefined;
  if (slot.shape === "entry") raw = ENTRY.exec(line)?.[2];
  else if (slot.shape === "const") raw = CONSTANT.exec(line)?.[2];
  else if (typeof slot.key === "number") raw = ARRAY.exec(line)?.[2]?.split(",").map((item) => item.trim())[slot.key];
  if (raw === undefined) return null;
  return slot.source ? raw : unquoted(raw);
}

/** A token's line, found and edited. */
type TokenEdit = {
  file: string;
  /** 1-based. */
  line: number;
  /** The line as the file has it. */
  before: string;
  /** The value the line holds now, as a record's `from` writes it (`10`, `grey[20]`, `ease-out`), or null where the line isn't shaped as this reads it. */
  now: string | null;
  /** The line with this tweak's value written into `current`, the line as earlier tweaks left it (two numbers of a type role are one line); null where `current` is no longer shaped as this reads. */
  rewrite(current: string): string | null;
};

/**
 * The edit a token-value tweak makes, in the text of the files: where its line is, and the line with its
 * value written. Null where the token isn't in the files' layout, so the caller describes it.
 */
export function editToken(files: Files, tweak: TokenValueTweak): TokenEdit | null {
  for (const slot of slotsOf(tweak.target, tweak.theme, tweak.field)) {
    const text = files[slot.file];
    if (text === undefined) continue;
    const lines = text.split(/\r?\n/);
    const at = find(lines, slot);
    if (at === null) continue;
    const before = lines[at] as string;
    const rewrite = (current: string) => replaced(current, slot, tweak.to);
    if (rewrite(before) !== null) return { file: slot.file, line: at + 1, before, now: read(before, slot), rewrite };
  }
  return null;
}

/**
 * A theme-bound token's value as its theme's block writes it, the source text a tweak of it is from:
 * `grey[20]`, `alpha(grey[100], 0.07)`, a shadow's template literal, `"none"`. Null for a token
 * that isn't theme-bound, or whose line isn't one entry of its block.
 */
export function valueSource(files: Files, target: string, theme: "light" | "dark"): string | null {
  for (const slot of slotsOf(target, theme, undefined)) {
    const text = files[slot.file];
    if (!slot.source || text === undefined) continue;
    const lines = text.split(/\r?\n/);
    const at = find(lines, slot);
    if (at === null) continue;
    const entry = /^\s*(?:"[^"]+"|[\w-]+)\s*:\s*(.*?),(?:\s*\/\/.*)?$/.exec(lines[at] as string);
    if (entry?.[1]) return entry[1];
  }
  return null;
}

/**
 * Where a token's line is, for a record's own file and line: the same search as `editToken`, with the
 * value as it stands.
 */
export function placeToken(files: Files, tweak: TokenValueTweak): { file: string; line: number } | null {
  const edit = editToken(files, tweak);
  return edit && { file: edit.file, line: edit.line };
}
