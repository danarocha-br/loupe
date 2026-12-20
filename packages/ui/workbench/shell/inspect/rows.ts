// What the Part panel says of a pinned part (the inspect plan's slice 5b; its tickets 05, point 2,
// 06, points 1 to 5, and 07, point 5), and the tokens a read part's pills add: plain data, from
// the trace of the part on each board (`trace.ts`) and its literals explained (`explain/`).
//
// - A value reads as a label writes it, value first: CSS px with no unit (`13`, `17.5` at 20px), a
//   colour as `tokens.ts` writes it where a token gives it, an `oklch()` read as its rounded numbers
//   (`oklch(0.2442 0.0108 176.21 / 0.08)` as `0.24 0.011 176 / 8%`, `readout()`). Its token by its bare name
//   (`space-lg`), a type step by its role (`control`), a length's formula in full
//   (`space-2xl − space-3xs`, `size(14)`): the value is what is drawn, the formula what is written.
// - Rows are grouped Size, Spacing, Type, Shape and Colour. A box's four sides, or a gap's two,
//   read as one row where they agree (`padding`); a box's opposite sides as their logical shorthand
//   where they do (`padding-block`, `padding-inline`); else a row each.
// - A row gives its light value and its dark one, which the panel splits only where they differ.
// - A width or height that hugs its content or fills its container has no formula: it is laid
//   out. A value no token moves is a literal, with what the explain layer could verify: the tokens
//   it equals ("= radius-2xs, not the token") and its rule's file and line, else "source unclear".
//   A literal by design, written in its component's own source (the icon's `strokeWidth={1.25}`),
//   names its home instead, `icon.tsx`, at the line.
// - A literal that draws nothing (a zero margin, `none`, a transparent colour, a border colour with
//   no border) is no row: every part has dozens.
// - Under forced colours a colour row reads "system colour", untraced: the system draws it.
// - Motion (Tweak mode's T5): a transition's or an animation's durations and curves, each list read
//   once where its items agree, a duration in ms (`120ms`), with the `duration-*` and `ease-*` tokens
//   it moves with. No transition or animation, every duration `0s`, is no row, nor its curves: a
//   curve draws where its duration isn't `0s`, the default `ease` included.

import type { Explained } from "./explain/index.js";
import { BOX } from "./explain/values.js";
import { listOf } from "./lists.js";
import { fileName, type Location } from "./sources.js";
import { type Formula, formulaText, LAID_OUT, orderedTerms, pxOf, type Term, type Trace, type TracedValue } from "./trace.js";

/** A group of the panel's rows. */
export type Group = "Size" | "Spacing" | "Type" | "Shape" | "Colour" | "Motion";

/** The groups, in the panel's order. */
export const GROUPS: readonly Group[] = ["Size", "Spacing", "Type", "Shape", "Colour", "Motion"];

/**
 * One board's reading of the pinned part: its trace and its literals explained, and the homes of
 * its literals by design, where they were found: the line of the component's `.tsx` that writes
 * each, by property (`reading.ts`'s `withHomes`).
 */
export type Reading = { trace: Trace; explained: readonly Explained[]; homes?: Readonly<Record<string, Location>> };

/**
 * A value in one theme, as its cell says it, and the colour its swatch draws, for a colour; and,
 * where the words round what is written (an `oklch()`'s numbers), the value in full, its title.
 */
export type Cell = { text: string; swatch?: string; exact?: string };

/** One piece of a row's token words: a token, which opens where it is written, or the words between. */
export type Segment = { token: string; text: string } | { text: string; token?: undefined };

/** What a row's token cell says. */
export type TokenCell =
  /**
   * Written in tokens: the words, each token a segment of its own, and the CSS that writes it,
   * which the row copies; none where a token is a piece of what is written, a colour in a
   * `box-shadow`, so that the token alone is no such value.
   */
  | { kind: "tokens"; segments: readonly Segment[]; css: string | undefined }
  /** A size layout gives, hugging its content or filling its container: no formula. */
  | { kind: "laid-out" }
  /**
   * No token: the tokens it equals and its rule, where verified, or its element's own `style`; or,
   * a literal by design, its home: the line of the component's `.tsx` that writes it.
   */
  | { kind: "literal"; equals: readonly string[]; source: { selector: string; file: string | null; line: number | null } | null; inline: boolean; home: Location | null }
  /** A colour under forced colours: the system's. */
  | { kind: "system" };

/** One row of the panel. */
export type Row = {
  /** The property, or the shorthand its sides agree in: `padding-top`, `padding`, `gap`. */
  property: string;
  group: Group;
  light: Cell;
  dark: Cell;
  /** Whether the two themes draw it differently. */
  differs: boolean;
  token: TokenCell;
  /** The dark board's token cell, where it isn't the light one's: `lift-card` in light, `edge` in dark. */
  darkToken?: TokenCell;
};

/** The rows of one group, in the panel's order. */
export type Grouped = { group: Group; rows: readonly Row[] };

/** A transition's or an animation's duration or curve. */
const MOTION = /^(?:transition|animation)-(?:duration|timing-function)$/;

const COLOURS = new Set(["color", "background-color", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "outline-color", "fill", "stroke"]);

/** A property's group; undefined for one the panel doesn't list. */
export function groupOf(property: string): Group | undefined {
  if (/^(?:min-|max-)?(?:width|height)$/.test(property)) return "Size";
  if (/^(?:padding|margin)-|^(?:row|column)-gap$/.test(property)) return "Spacing";
  if (/^font-|^line-height$|^letter-spacing$/.test(property)) return "Type";
  if (/-radius$|^border-(?:top|right|bottom|left)-width$|^box-shadow$|^stroke-width$/.test(property)) return "Shape";
  if (COLOURS.has(property) || property === "opacity") return "Colour";
  if (MOTION.test(property)) return "Motion";
  return undefined;
}

/** Sides that read as one row where they agree, by the shorthand that writes them: a box's, as the explain layer knows them, and a gap's two. */
const SIDES: readonly (readonly [string, readonly string[]])[] = [...Object.entries(BOX), ["gap", ["row-gap", "column-gap"]]];

/** A box's opposite sides, by the logical shorthand that writes the pair. */
const PAIRS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  padding: { "padding-block": ["padding-top", "padding-bottom"], "padding-inline": ["padding-right", "padding-left"] },
  margin: { "margin-block": ["margin-top", "margin-bottom"], "margin-inline": ["margin-right", "margin-left"] },
};

/**
 * The properties a row of `property` stands for: a shorthand its sides (`padding`, `gap`,
 * `padding-inline`), any other the property alone. A numbered dot on a board marks the row of the
 * property its label measures (`panel.tsx`).
 */
export function rowCovers(property: string): readonly string[] {
  const sides = SIDES.find(([shorthand]) => shorthand === property)?.[1];
  if (sides) return sides;
  for (const pairs of Object.values(PAIRS)) {
    const pair = pairs[property];
    if (pair) return pair;
  }
  return [property];
}

/** A property as its row is labelled, where its group already says the rest of it: `border-radius` in Shape is "radius". */
const LABELS: Readonly<Record<string, string>> = {
  "font-family": "font",
  "font-size": "size",
  "font-weight": "weight",
  "line-height": "line height",
  "letter-spacing": "spacing",
  "box-shadow": "shadow",
  "stroke-width": "stroke width",
  "background-color": "background",
  "outline-color": "outline",
  "transition-duration": "duration",
  "transition-timing-function": "curve",
  "animation-duration": "animation duration",
  "animation-timing-function": "animation curve",
};

/**
 * What a row is labelled, in a reader's words: the property without what its group says,
 * `radius`, `top left radius`, `border width`, `text` for an HTML part's `color`. A name a reader
 * writes as it is, `padding-inline`, stays. The row's title has the property in full.
 */
export function rowLabel(property: string, svg = false): string {
  if (property === "color") return svg ? "color" : "text";
  const known = LABELS[property];
  if (known) return known;
  const border = /^border-(?:(top|right|bottom|left)-)?(?:(left|right)-)?(radius|width|color)$/.exec(property);
  if (!border) return property;
  const [, side, corner, what] = border;
  return [side, corner, what === "radius" ? undefined : "border", what].filter(Boolean).join(" ");
}

/** The custom property `size(N)` is N of. */
export const TEXT_UNIT = "loupe-px";

/** A token as a label names it: bare, a type step by its role (`font-control` is `control`). */
export const tokenName = (token: string): string => (token.startsWith("font-") ? token.slice("font-".length) : token);

/** A term of a formula as CSS writes it: `var(--space-lg)`, `var(--loupe-px) * 12`. */
const termCss = ({ token, times }: Term) => (Math.abs(times) === 1 ? `var(--${token})` : `var(--${token}) * ${Math.abs(times)}`);

/** A formula as CSS writes it: `var(--space-lg)` alone, else `calc(var(--space-2xl) - var(--space-3xs))`. */
export function formulaCss({ terms, constant }: Formula): string {
  const sorted = orderedTerms(terms);
  if (sorted.length === 1 && sorted[0]?.times === 1 && constant === 0) return termCss(sorted[0]);
  const body = sorted.map((term, index) => (index === 0 ? (term.times < 0 ? `-1 * ${termCss(term)}` : termCss(term)) : `${term.times < 0 ? "-" : "+"} ${termCss(term)}`));
  if (constant !== 0) body.push(`${constant < 0 ? "-" : "+"} ${Math.abs(constant)}px`);
  return `calc(${body.join(" ")})`;
}

/** A formula as segments, a token each and the signs between, reading as `formulaText` writes it. */
function formulaSegments(formula: Formula): Segment[] {
  const segments: Segment[] = [];
  orderedTerms(formula.terms).forEach((term, index) => {
    if (index > 0) segments.push({ text: ` ${term.times < 0 ? "−" : "+"} ` });
    else if (term.times < 0) segments.push({ text: "−" });
    // `formulaText` of the term alone, its sign put aside: `size(12)`, `space-lg`, `2 × space-lg`.
    segments.push({ token: term.token, text: formulaText({ terms: [{ ...term, times: Math.abs(term.times) }], constant: 0 }) });
  });
  if (formula.constant !== 0) segments.push({ text: ` ${formula.constant < 0 ? "−" : "+"} ${Math.abs(formula.constant)}` });
  return segments;
}

/** The tokens a value names besides its formula's: a type step's role beside its `size(N)`. */
const others = (value: TracedValue) => value.tokens.filter((token) => token !== TEXT_UNIT && !value.formula?.terms.some((term) => term.token === token));

/**
 * Whether a shadow names a token for a piece of it, not the whole: `inset 0 0 0 1px
 * var(--select-edge)`, whose token is a colour, where a shadow token (`lift-card`) has its lengths.
 */
const piece = (value: TracedValue, reading: Reading) => value.property === "box-shadow" && value.tokens.some((token) => !/\dpx/.test(reading.trace.tokens[token] ?? ""));

/** What a value's token cell says, when it has tokens. */
function tokensCell(value: TracedValue, reading: Reading): TokenCell {
  if (value.formula) {
    const rest = others(value);
    const segments = formulaSegments(value.formula);
    for (const token of rest) segments.push({ text: " · " }, { token, text: tokenName(token) });
    // A type step's value is written by its role, `font: var(--font-control)`: the row copies the role.
    const role = rest.find((token) => token.startsWith("font-"));
    return { kind: "tokens", segments, css: role ? `var(--${role})` : formulaCss(value.formula) };
  }
  if (LAID_OUT.has(value.property)) return { kind: "laid-out" };
  const named = value.tokens.filter((token) => token !== TEXT_UNIT);
  const shown = named.length > 0 ? named : value.tokens;
  const segments: Segment[] = [];
  shown.forEach((token, index) => {
    if (index > 0) segments.push({ text: " · " });
    segments.push({ token, text: tokenName(token) });
  });
  // A list of durations or curves that names several tokens is no one token's value.
  const several = MOTION.test(value.property) && shown.length > 1;
  return { kind: "tokens", segments, css: piece(value, reading) || several ? undefined : `var(--${shown[0]})` };
}

/**
 * A width or height no token gives and no rule writes: the layout's, a flex item's stretch or its
 * content's size, which reads as laid out, not as a literal of unclear source.
 */
function laidOut(value: TracedValue, reading: Reading): boolean {
  if (!LAID_OUT.has(value.property) || !value.literal) return false;
  const explained = reading.explained.find((each) => each.property === value.property);
  // Written in its element's own `style` (a sheet's width from its sample), or in its component's source, it is no layout's.
  return !explained?.source && explained?.unclear !== "inline" && !reading.homes?.[value.property];
}

/** What a pill adds after its value: its words, each token a segment of its own, and whether all it measures are literals. */
export type PillWords = { segments: readonly Segment[]; literal: boolean };

/** Segments as one line of text. */
export const segmentsText = (segments: readonly Segment[]): string => segments.map((segment) => segment.text).join("");

/** The words a pill adds for one value: its formula, its tokens, `laid out`, `literal`, or a literal by design's home, `icon.tsx`. */
function pillWord(value: TracedValue, reading: Reading): readonly Segment[] {
  if (laidOut(value, reading)) return [{ text: "laid out" }];
  const home = value.literal ? reading.homes?.[value.property] : undefined;
  if (home) return [{ text: fileName(home.file) }];
  if (value.literal) return [{ text: "literal" }];
  const cell = tokensCell(value, reading);
  return cell.kind === "tokens" ? cell.segments : [{ text: "laid out" }];
}

/**
 * What a part's pill adds after its value, for the properties it measures: `height-md`,
 * `size(14)`, `laid out × height-md` for a width and a height (one word where they agree), and
 * whether every one is a literal, which draws the pill muted and dashed. Undefined where the trace
 * read none of them. Its reading's explanation tells a width the layout gave from one a rule wrote.
 */
export function pillTokens(reading: Reading, properties: readonly string[]): PillWords | undefined {
  const values = properties.flatMap((property) => reading.trace.values.find((value) => value.property === property) ?? []);
  if (values.length === 0) return undefined;
  const words = values.map((value) => pillWord(value, reading));
  const literal = values.every((value) => value.literal && !laidOut(value, reading));
  const [first, ...rest] = words as [readonly Segment[], ...(readonly Segment[])[]];
  const alike = rest.every((word) => segmentsText(word) === segmentsText(first));
  return { segments: alike ? first : [...first, ...rest.flatMap((word) => [{ text: " × " }, ...word])], literal };
}

/** What a value is, in a theme, for the row: its cell and its token cell, with what it compares by. */
type Drawn = { cell: Cell; token: TokenCell; same: string; drawsNothing: boolean };

/** A value as each board draws it. */
type Themed = { light: Drawn; dark: Drawn };

/** A transparent colour: nothing drawn. */
const CLEAR = new Set(["rgba(0, 0, 0, 0)", "transparent"]);

/** A value that draws nothing where no token gives it: none, normal, auto, zero. */
function blank(property: string, value: string): boolean {
  if (value === "none" || value === "normal" || value === "auto" || CLEAR.has(value)) return true;
  // No transition or animation: every duration `0s`. A curve is never blank of itself: its duration says (`drawnIn`).
  if (MOTION.test(property)) return property.endsWith("-duration") && stillIn(value);
  if (property === "opacity") return value === "1";
  return pxOf(value) === 0 && property !== "width" && property !== "height";
}

/** How one value reads in one theme. */
function drawnIn(value: TracedValue, reading: Reading, forced: boolean, svg: boolean, beside: ReadonlyMap<string, string>): Drawn {
  const { property } = value;
  // A stroke's width where nothing is stroked: a filled glyph's.
  const stroked = property !== "stroke-width" || reading.trace.values.find((each) => each.property === "stroke")?.value !== "none";
  const colour = COLOURS.has(property);
  // A border's colour where the side has no width, a fill or stroke off an SVG, an outline's colour
  // no token gives, a curve whose durations are all `0s`: nothing a reader sees.
  const side = /^border-(top|right|bottom|left)-color$/.exec(property);
  const curve = /^(transition|animation)-timing-function$/.exec(property);
  const unseen =
    (side !== null && beside.get(`border-${side[1]}-width`) === "0px") ||
    (curve !== null && stillIn(beside.get(`${curve[1]}-duration`) ?? "0s")) ||
    ((property === "fill" || property === "stroke" || property === "stroke-width") && !svg) ||
    (property === "outline-color" && value.literal);
  const drawsNothing = unseen || !stroked || (value.literal && blank(property, value.value));
  if (colour && forced) return { cell: { text: "system colour" }, token: { kind: "system" }, same: "system", drawsNothing };
  const token: TokenCell = laidOut(value, reading) ? { kind: "laid-out" } : value.literal ? literalCell(property, reading) : tokensCell(value, reading);
  // A colour or shadow a token gives reads as `tokens.ts` writes it, a shadow it is a piece of as
  // drawn; a length in px without its unit.
  const written = !value.literal && value.tokens.length === 1 && (colour || (property === "box-shadow" && !piece(value, reading))) ? reading.trace.tokens[value.tokens[0] as string] : undefined;
  const length = pxOf(value.value);
  const text = written ?? (MOTION.test(property) ? motionText(value.value) : length === undefined ? firstFamily(property, value.value) : cellPx(length));
  const shown = colour ? readout(text) : text;
  // Light and dark compare by what is written, not by its rounding: two values that read alike stay two.
  const cell: Cell = colour ? { text: shown, swatch: value.value, ...(shown === text ? {} : { exact: text }) } : { text };
  return { cell, token, same: `${text}\n${JSON.stringify(token)}`, drawsNothing };
}

/**
 * A length in px as its cell reads it: no unit, two decimals at most, zeros left off (`1.25`,
 * `16.25`, `120`). A board's labels round to one (`labels.tsx`), where a measured box has room
 * for no more; the table says the value as written, so the icon's 1.25 stroke, or a 13px font at
 * a 20px text size, doesn't read as 1.3 or 16.3.
 */
export const cellPx = (value: number): string => places(value, 2);

/** A number to so many decimals at most, zeros left off: what a cell's length and a colour's figures share. */
const places = (n: number, digits: number): string => String(Number(n.toFixed(digits)));

/**
 * A colour as its cell reads it (2026-12-19): an `oklch()` as its three numbers, rounded to what a
 * reader tells apart, L to 2 places, C to 3 and the hue whole, and an alpha under 1 as a percentage:
 * `oklch(0.2442 0.0108 176.21 / 0.08)` reads `0.24 0.011 176 / 8%`, which fits the row beside its
 * token where the value in full doesn't. The swatch says it is a colour, and the value in full is
 * the cell's title. Any other colour (`rgb(…)`, a keyword) reads as it is written.
 */
export function readout(colour: string): string {
  const match = /^oklch\(\s*(\d*\.?\d+)(%?)\s+(\d*\.?\d+)\s+(\d*\.?\d+|none)\s*(?:\/\s*(\d*\.?\d+)(%?)\s*)?\)$/.exec(colour);
  if (!match) return colour;
  const [, l = "0", lPercent, c = "0", h = "0", a, aPercent] = match;
  const lightness = Number(l) / (lPercent ? 100 : 1);
  const alpha = a === undefined ? 1 : Number(a) / (aPercent ? 100 : 1);
  const hue = h === "none" ? "0" : places(Number(h), 0);
  return `${places(lightness, 2)} ${places(Number(c), 3)} ${hue}${alpha < 1 ? ` / ${Math.round(alpha * 100)}%` : ""}`;
}

/** Whether a list of durations is all `0s`: nothing moves. */
const stillIn = (durations: string): boolean => listOf(durations).every((item) => item === "0s");

/** A time as `tokens.ts` writes a duration: `0.12s` is `120ms`. Anything else as it is. */
function msOf(time: string): string {
  const match = /^(-?\d*\.?\d+)(ms|s)$/.exec(time);
  if (!match) return time;
  const ms = Number(match[1]) * (match[2] === "s" ? 1000 : 1);
  return `${Number(ms.toFixed(2))}ms`;
}

/** A list of durations or curves as its cell says it: each one once, in order, a duration in ms: `120ms`, `180ms, 160ms`. */
const motionText = (value: string) => [...new Set(listOf(value).map(msOf))].join(", ");

/** A font stack read as its first family, as a reader names it: `system-ui`, `__loupe-Geist Mono`. */
const firstFamily = (property: string, value: string) => (property === "font-family" ? (value.split(",")[0] as string).trim().replace(/^["']|["']$/g, "") : value);

/** A literal's token cell, from what the explain layer found. */
function literalCell(property: string, reading: Reading): TokenCell {
  const explained = reading.explained.find((each) => each.property === property);
  const source = explained?.source ? { selector: explained.source.selector, file: explained.source.file, line: explained.source.line } : null;
  return { kind: "literal", equals: explained?.equals ?? [], source, inline: explained?.unclear === "inline", home: reading.homes?.[property] ?? null };
}

/** What a board the part isn't read on shows: a dash, and nothing it draws. */
const MISSING: Drawn = { cell: { text: "—" }, token: { kind: "laid-out" }, same: "—", drawsNothing: true };

/**
 * The pinned part's rows, grouped, from its reading on each board; undefined for a board it isn't
 * read on (its component drew no such part, or its values couldn't be read), whose cells are a dash.
 * `svg`: the part is drawn in SVG, so its fill and stroke draw; `forced`: forced colours are on.
 */
export function rowsOf(light: Reading | undefined, dark: Reading | undefined, { forced = false, svg = false }: { forced?: boolean; svg?: boolean } = {}): Grouped[] {
  // The values that say whether another draws: a side's border width, a transition's or animation's durations.
  const besideOf = (reading: Reading) => new Map(reading.trace.values.filter((value) => /^border-\w+-width$|-duration$/.test(value.property)).map((value) => [value.property, value.value]));
  const drawn = (reading: Reading | undefined, property: string): Drawn => {
    const value = reading?.trace.values.find((each) => each.property === property);
    return reading && value ? drawnIn(value, reading, forced, svg, besideOf(reading)) : MISSING;
  };
  const reads = new Map<string, Themed>();
  for (const value of (light ?? dark)?.trace.values ?? []) {
    if (!groupOf(value.property)) continue;
    reads.set(value.property, { light: drawn(light, value.property), dark: drawn(dark, value.property) });
  }
  // A shorthand's group is its sides': `padding` is Spacing as `padding-top` is.
  const rowOf = (property: string, side: string, both: Themed): Row => {
    // A board it isn't read on has no token: the other's is the row's.
    const [token, other] = both.light === MISSING ? [both.dark.token, undefined] : [both.light.token, both.dark === MISSING ? undefined : both.dark.token];
    return {
      property,
      group: groupOf(side) as Group,
      light: both.light.cell,
      dark: both.dark.cell,
      differs: both.light.cell.text !== both.dark.cell.text || both.light.cell.swatch !== both.dark.cell.swatch,
      token,
      ...(other && JSON.stringify(other) !== JSON.stringify(token) ? { darkToken: other } : {}),
    };
  };
  // Alike where each side draws the same, and draws at all on the same sides: a top border alone is no `border-color`.
  const alike = (list: readonly Themed[]) =>
    list.every(
      (each) =>
        each.light.same === list[0]?.light.same &&
        each.light.drawsNothing === list[0]?.light.drawsNothing &&
        each.dark.same === list[0]?.dark.same &&
        each.dark.drawsNothing === list[0]?.dark.drawsNothing,
    );
  const quiet = (each: Themed) => each.light.drawsNothing && each.dark.drawsNothing;
  const rows: Row[] = [];
  const taken = new Set<string>();
  for (const [property, both] of reads) {
    if (taken.has(property)) continue;
    const family = SIDES.find(([, sides]) => sides.includes(property));
    const sides = family?.[1].filter((side) => reads.has(side)) ?? [property];
    for (const side of sides) taken.add(side);
    const all = sides.map((side) => [side, reads.get(side) as Themed] as const);
    const shown = all.filter(([, each]) => !quiet(each));
    if (shown.length === 0) continue;
    const [first] = shown[0] as readonly [string, Themed];
    if (family && sides.length === family[1].length && alike(all.map(([, each]) => each))) {
      rows.push(rowOf(family[0], first, both));
      continue;
    }
    // Opposite sides alike read as their logical shorthand, `padding-inline`; a pair that draws nothing is no row.
    const pairs = family && sides.length === family[1].length ? PAIRS[family[0]] : undefined;
    if (pairs) {
      for (const [shorthand, pair] of Object.entries(pairs)) {
        const each = pair.map((side) => [side, reads.get(side) as Themed] as const);
        if (each.every(([, one]) => quiet(one))) continue;
        if (alike(each.map(([, one]) => one))) rows.push(rowOf(shorthand, pair[0] as string, (each[0] as readonly [string, Themed])[1]));
        else for (const [side, one] of each) if (!quiet(one)) rows.push(rowOf(side, side, one));
      }
      continue;
    }
    for (const [side, each] of shown) rows.push(rowOf(side, side, each));
  }
  return GROUPS.map((group) => ({ group, rows: rows.filter((row) => row.group === group) })).filter((grouped) => grouped.rows.length > 0);
}
