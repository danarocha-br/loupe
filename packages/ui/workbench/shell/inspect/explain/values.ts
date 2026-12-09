// The words the explain layer reads values in: a value as the browser writes it, so two spellings of
// one compare equal; the shorthands that hide a property's own value; which tokens a literal may
// be said to equal.

/** A value as the browser computes it for a property, or undefined where it is none: not valid there. */
export type Compute = (property: string, value: string) => string | undefined;

/**
 * Runs `run` with `compute`, which gives a value as the browser computes it for that property
 * (`#0a0a0a` and `transparent` as `rgb(10, 10, 10)` and `rgba(0, 0, 0, 0)`, `0` as `0px`,
 * `calc(1px * 12)` as `12px`), so two spellings of one value compare equal. It reads them on a hidden
 * element of the document's own, put in the page for the one call and taken out again after it: a
 * value that depends on where it sits (`1em`, `50%`, `currentcolor`) is the document's, not the
 * part's, so it will not equal the part's, and the caller leaves it unclear.
 */
export function withComputing<T>(document: Document, run: (compute: Compute) => T): T {
  const element = document.createElement("div");
  element.style.display = "none";
  (document.body ?? document.documentElement).append(element);
  const view = document.defaultView as Window;
  try {
    return run((property, value) => {
      element.style.setProperty(property, value);
      const computed = element.style.getPropertyValue(property) === "" ? "" : view.getComputedStyle(element).getPropertyValue(property);
      element.style.removeProperty(property);
      return computed === "" ? undefined : computed;
    });
  } finally {
    element.remove();
  }
}

/** Splits a value at its top-level spaces: `0 var(--a, 1px) 2px` is three. */
export function words(value: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let from = -1;
  for (let at = 0; at <= value.length; at++) {
    const char = value[at];
    const space = char === undefined || (depth === 0 && /\s/.test(char));
    if (!space && from < 0) from = at;
    if (char === "(") depth++;
    else if (char === ")") depth--;
    if (space && from >= 0) {
      found.push(value.slice(from, at));
      from = -1;
    }
  }
  return found;
}

/** The properties a shorthand sets, in the order its values go round the box: top, right, bottom, left. */
export const BOX: Readonly<Record<string, readonly string[]>> = {
  padding: ["padding-top", "padding-right", "padding-bottom", "padding-left"],
  margin: ["margin-top", "margin-right", "margin-bottom", "margin-left"],
  "border-radius": ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"],
  "border-width": ["border-top-width", "border-right-width", "border-bottom-width", "border-left-width"],
  "border-color": ["border-top-color", "border-right-color", "border-bottom-color", "border-left-color"],
};

const LINE_STYLE = /^(?:none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/i;

/** The shorthands that can set a property, nearest first. `all` sets every one. */
export function shorthandsOf(property: string): string[] {
  const own = Object.entries(BOX).find(([, longhands]) => longhands.includes(property))?.[0];
  const others: string[] = [];
  if (property === "row-gap" || property === "column-gap") others.push("gap");
  else if (/^border-(?:top|right|bottom|left)-(?:width|color)$/.test(property)) others.push(property.slice(0, property.lastIndexOf("-")), "border");
  else if (/^font-|^line-height$/.test(property)) others.push("font");
  else if (property === "background-color") others.push("background");
  else if (property === "outline-color") others.push("outline");
  return [...(own ? [own] : []), ...others, "all"];
}

/**
 * The value a box shorthand written with a `var()` gives one of its properties: the browser keeps
 * the whole text and none of the longhands (`padding: 0 var(--space-lg)`), so it is divided here by
 * the shorthand's own rule. Undefined for a shorthand or a form this doesn't divide (`border-radius: 2px / 4px`, `gap`).
 */
export function longhandOf(shorthand: string, value: string, property: string): string | undefined {
  const side = /^border(?:-(top|right|bottom|left))?$/.exec(shorthand);
  const edge = /^border-(top|right|bottom|left)-(width|color)$/.exec(property);
  if (side && edge) {
    if (side[1] && side[1] !== edge[1]) return undefined;
    // `border: 1px dashed var(--changed)`: a width, a line style and a colour, in any order.
    const given = words(value);
    const width = (word: string) => /^(?:\d*\.?\d+[a-z]*|thin|medium|thick)$/i.test(word);
    return given.find((word) => (edge[2] === "width" ? width(word) : !width(word) && !LINE_STYLE.test(word)));
  }
  const longhands = BOX[shorthand];
  const at = longhands?.indexOf(property) ?? -1;
  if (!longhands || at < 0 || value.includes("/")) return undefined;
  const given = words(value);
  if (given.length === 0 || given.length > 4) return undefined;
  // CSS's one to four values: all; vertical and horizontal; top, horizontal and bottom; each.
  const mapped = [[0, 0, 0, 0], [0, 1, 0, 1], [0, 1, 2, 1], [0, 1, 2, 3]][given.length - 1] as number[];
  return given[mapped[at] as number];
}

/** What a literal may be said to equal, by the token's name: a radius is "= radius-2xs, not the token" and no space step. Undefined: no token is named for it. */
export function familyOf(property: string): readonly string[] | "any" | undefined {
  if (/-radius$/.test(property)) return ["radius-"];
  if (/^(?:padding|margin)-|^(?:row|column)-gap$/.test(property)) return ["space-"];
  if (/^(?:min-|max-)?(?:height|width)$/.test(property)) return ["height-", "space-"];
  if (property === "opacity") return ["opacity-"];
  if (/(?:^|-)color$|^(?:fill|stroke)$/.test(property)) return "any";
  return undefined;
}

/** The properties a child takes from its parent unless a rule says otherwise: the trace's, and the SVG and text ones a part may carry. */
export const INHERITED: ReadonlySet<string> = new Set([
  "color",
  "cursor",
  "direction",
  "fill",
  "fill-opacity",
  "font-family",
  "font-size",
  "font-style",
  "font-variant-numeric",
  "font-weight",
  "letter-spacing",
  "line-height",
  "stroke",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-opacity",
  "stroke-width",
  "text-align",
  "text-indent",
  "text-transform",
  "visibility",
  "white-space",
  "word-spacing",
]);
