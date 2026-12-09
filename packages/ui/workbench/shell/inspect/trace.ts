// The trace (the inspect plan's slice 5a, its ticket 01): which tokens a part's values are drawn
// from, and the formula each length is written in, asked of the browser rather than worked out
// from the stylesheet.
//
// A token reaches CSS by name only on the host: the surface's `tokens` layer declares every one of
// them in its `:host` rule (`ground.ts`), and every rule after it writes `var(--space-lg)`. So the
// trace perturbs them there. It sets each token, or a group of them, to a sentinel of its own type
// inline on the part's surface host, reads the part's computed values again, and puts the host's
// inline style back exactly as it was. A value that moves depends on the tokens that moved it, and
// the browser has done the cascade: layers, `:host()`, media queries, shorthands, aliases such as
// `--row-gap` and `--hue`, inheritance and `currentColor`, `::before` and `::after`.
//
// - Transitions are off while it reads, by the host's own switch (`data-loupe-switching`): a
//   transition that has just started reports the value it starts from. The switch reaches the
//   shadow root's elements, not their `::before` and `::after`, which transition nothing today.
// - A group that moves a value is halved until each token in it is found alone, every value read
//   on each pass, so one search serves them all.
// - A length token's own pass gives its coefficient: the change over the token's. A length whose
//   tokens all have whole coefficients, and which they add up to, has a formula: `size(12)` (the
//   coefficient on `--loupe-px`, the reader's text size over 16), `space-2xl − space-3xs`. So it
//   reads the same at 16px and at 20px: the value is what is drawn, the formula what is written.
// - A value no token moves is a literal: `opacity: 0.45`, a 1px ring, the icon's stroke.
//
// It costs a style recalculation, and a layout for a size, per pass: tens of milliseconds a part.
// Run it on a pick, never on a pointer's move. Never shipped, nothing from Loupe: the workbench
// shell's alone, for the Part panel and the pinned pills to draw (slice 5b).

import { SWITCHING_ATTRIBUTE } from "../../../src/surface/index.js";

/** One token in a formula: its bare name, and how many of it. `loupe-px` × 12 is `size(12)`. */
export type Term = { token: string; times: number };

/** A length as its tokens write it: the sum of its terms and a constant in px, 0 for most. */
export type Formula = { terms: readonly Term[]; constant: number };

/** One of a part's values, traced. */
export type TracedValue = {
  /** The CSS property, as `getComputedStyle` names it: `padding-bottom`. */
  property: string;
  /** Its computed value, as drawn: `13px`, `rgb(10, 10, 10)`, `15px` at 20px. */
  value: string;
  /** Every token it moves with, by bare name, in the host rule's order: `space-3xs`, `space-2xl`. */
  tokens: readonly string[];
  /** For a length its length tokens add up to, the largest share first: `space-2xl − space-3xs`, `size(14)`. */
  formula?: Formula;
  /** No token moves it: it is written as a value, not a token. */
  literal: boolean;
};

/** A part's values, traced. */
export type Trace = {
  values: readonly TracedValue[];
  /** The value of each token a value moves with, as the surface declares it in this board's theme: `#1B222014`, `10px`. */
  tokens: Readonly<Record<string, string>>;
  /** An animation ran on the part while it was read, so a value may be one of its frames. */
  animating: boolean;
};

/** What a trace reads, unless asked for others: the values the Part panel groups as Size, Spacing, Type, Shape and Colour. */
export const TRACED_PROPERTIES: readonly string[] = [
  "width",
  "height",
  "min-width",
  "min-height",
  "max-width",
  "max-height",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "row-gap",
  "column-gap",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "color",
  "background-color",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "outline-color",
  "fill",
  "stroke",
  "box-shadow",
  "opacity",
];

export type TraceOptions = {
  /** Trace the part's `::before` or `::after` instead of the part itself. */
  pseudo?: "::before" | "::after";
  /** The properties to trace; `TRACED_PROPERTIES` by default. */
  properties?: readonly string[];
};

/** The custom property that turns a type step's size into the reader's: `size(N)` is N of it. */
const TEXT_UNIT = "loupe-px";

/** The surface host an element draws in: the host of the shadow root it is in. */
function hostOf(element: Element): HTMLElement {
  const root = element.getRootNode();
  if (!(root instanceof ShadowRoot) || !(root.host instanceof HTMLElement)) throw new Error("A trace needs a part inside a surface's shadow root.");
  return root.host;
}

/** Every rule of a sheet, through its layer blocks, media and supports rules. */
function* rulesOf(list: CSSRuleList, layer: readonly string[] = []): Generator<{ rule: CSSRule; layer: readonly string[] }> {
  for (const rule of list) {
    yield { rule, layer };
    if (rule instanceof CSSLayerBlockRule) yield* rulesOf(rule.cssRules, [...layer, rule.name]);
    else if (rule instanceof CSSGroupingRule) yield* rulesOf(rule.cssRules, layer);
  }
}

/**
 * The tokens a surface declares, by bare name, in its order: the custom properties of the `:host`
 * rule in its stylesheet's `tokens` layer, the system's and a consumer's own (a pattern's
 * `map-hue-0`). A primitive's own `:host` rule in a later layer (Row's `--row-glyph`) declares no
 * token: what it names is a local value.
 */
export function tokensOf(root: ShadowRoot): string[] {
  const sheets: CSSStyleSheet[] = [...root.adoptedStyleSheets, ...[...root.styleSheets]];
  for (const sheet of sheets) {
    for (const { rule, layer } of rulesOf(sheet.cssRules)) {
      if (layer.at(-1) !== "tokens" || !(rule instanceof CSSStyleRule) || rule.selectorText !== ":host") continue;
      return [...rule.style].filter((name) => name.startsWith("--")).map((name) => name.slice(2));
    }
  }
  return [];
}

/** How a token is perturbed: by the type of its value, so its sentinel is never invalid where it is used. */
type TokenType = "length" | "number" | "time" | "color" | "font" | "shadow" | "easing";

/** A token as the trace perturbs it. */
type Probe = { name: string; kind: TokenType; value: string; px?: number; sentinel: string };

const PX = /^(-?\d*\.?\d+(?:e-?\d+)?)px$/;
const NUMBER = /^-?\d*\.?\d+$/;
const TIME = /^(-?\d*\.?\d+)(ms|s)$/;

/** A token's kind, by what its value is. Undefined for one the trace can't give a sentinel to, which it leaves alone. */
function kindOf(value: string): TokenType | undefined {
  if (value === "") return undefined;
  if (PX.test(value) || value === "0") return "length";
  if (NUMBER.test(value)) return "number";
  if (TIME.test(value)) return "time";
  if (CSS.supports("color", value)) return "color";
  if (CSS.supports("font", value)) return "font";
  if (CSS.supports("box-shadow", value)) return "shadow";
  if (CSS.supports("transition-timing-function", value)) return "easing";
  return undefined;
}

/**
 * A length's sentinel moves it by this much and a fraction more per token: the fractional part of
 * the token's index times the golden ratio, so no two tokens a group moves at once move by the
 * same amount, and no small sum of them (`a − b`, `2a − b − c`) cancels out. More than a pixel: a
 * size is laid out in sixty-fourths of one, which a pixel's change would leave too coarse a
 * coefficient.
 */
const STEP = 3;
const GOLDEN = (Math.sqrt(5) - 1) / 2;
const stepOf = (index: number) => STEP + ((index + 1) * GOLDEN) % 1;

/** A sentinel of the token's own type, distinct from every other token's and from its own value. */
function sentinelOf(kind: TokenType, value: string, index: number): { sentinel: string; px?: number } {
  const n = index + 1;
  switch (kind) {
    case "length": {
      const px = value === "0" ? 0 : Number(PX.exec(value)?.[1]);
      return { sentinel: `${px + stepOf(index)}px`, px };
    }
    case "number":
      return { sentinel: String(Number(value) / 2 + n / 1000) };
    case "time": {
      const [, amount, unit] = TIME.exec(value) as unknown as [string, string, string];
      return { sentinel: `${(unit === "s" ? Number(amount) * 1000 : Number(amount)) + n}ms` };
    }
    case "color":
      return { sentinel: `rgb(${1 + (n % 251)}, ${3 + ((n * 7) % 251)}, ${5 + ((n * 13) % 251)})` };
    case "font":
      return { sentinel: `100 ${7 + n / 64}px/${2 + n / 100} fantasy` };
    case "shadow":
      return { sentinel: `0 0 0 ${n}px rgb(1, 2, 3)` };
    case "easing":
      return { sentinel: `steps(${n + 1})` };
  }
}

/** The tokens of `root`'s surface, each with its value at `element` and a sentinel. */
function probesOf(root: ShadowRoot, element: Element): Probe[] {
  const style = getComputedStyle(element);
  return tokensOf(root).flatMap((name, index) => {
    const value = style.getPropertyValue(`--${name}`).trim();
    const kind = kindOf(value);
    return kind ? [{ name, kind, value, ...sentinelOf(kind, value, index) }] : [];
  });
}

/** A computed length in px, or undefined for anything else (`auto`, `normal`, a colour). */
const pxOf = (value: string): number | undefined => {
  const match = PX.exec(value);
  return match ? Number(match[1]) : undefined;
};

/** Close enough to a whole number to be one: a value laid out in sixty-fourths, a line height's four-decimal ratio. */
const whole = (n: number, within = 0.02) => Math.abs(n - Math.round(n)) <= within;

/** Rounded to a hundredth, without a negative zero. */
const hundredths = (n: number) => Math.round(n * 100) / 100 || 0;

/**
 * A part's token-backed values: for each property, every token it moves with, and for a length
 * its formula. Perturbs the tokens on the part's surface host with transitions off, and always
 * puts the host's inline style and its switch back exactly as they were, a throw included.
 */
export function trace(element: Element, { pseudo, properties = TRACED_PROPERTIES }: TraceOptions = {}): Trace {
  const host = hostOf(element);
  const root = host.shadowRoot as ShadowRoot;
  const style = host.getAttribute("style");
  const switching = host.hasAttribute(SWITCHING_ATTRIBUTE);
  const restore = () => {
    // The attribute itself, not the declarations: Chromium writes a changed inline style back to its
    // attribute lazily, and a removed attribute would come back empty, as `style=""`.
    host.setAttribute("style", style ?? "");
    if (style === null) host.removeAttribute("style");
  };
  const computed = getComputedStyle(element, pseudo ?? null);
  const read = () => properties.map((property) => computed.getPropertyValue(property));

  try {
    // Before the first read: a transition the switch cuts short would move a value between reads.
    host.setAttribute(SWITCHING_ATTRIBUTE, "");
    const probes = probesOf(root, element);
    const base = read();

    // Which tokens move which values, and each length token's change on them.
    const moved = properties.map(() => new Map<Probe, number>());
    /** The values with a group of tokens at their sentinels, the host's style put back before anything else runs. */
    const pass = (group: readonly Probe[]) => {
      try {
        for (const probe of group) host.style.setProperty(`--${probe.name}`, probe.sentinel);
        return read();
      } finally {
        restore();
      }
    };
    const search = (group: readonly Probe[], watched: readonly number[]) => {
      if (group.length === 0 || watched.length === 0) return;
      const now = pass(group);
      const changed = watched.filter((at) => now[at] !== base[at]);
      if (changed.length === 0) return;
      if (group.length > 1) {
        const half = Math.ceil(group.length / 2);
        search(group.slice(0, half), changed);
        search(group.slice(half), changed);
        return;
      }
      const probe = group[0] as Probe;
      const step = probe.kind === "length" ? (pxOf(probe.sentinel) as number) - (probe.px as number) : 0;
      for (const at of changed) {
        const before = pxOf(base[at] as string);
        const after = pxOf(now[at] as string);
        moved[at]?.set(probe, before !== undefined && after !== undefined && step ? (after - before) / step : Number.NaN);
      }
    };
    search(probes, properties.map((_, at) => at));

    const order = new Map(probes.map((probe, index) => [probe, index]));
    const values = properties.map((property, at): TracedValue => {
      const found = [...(moved[at] as Map<Probe, number>)].sort(([a], [b]) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
      const value = base[at] as string;
      const tokens = found.map(([probe]) => probe.name);
      return { property, value, tokens, formula: formulaOf(property, value, found), literal: tokens.length === 0 };
    });
    const tokens = Object.fromEntries(probes.filter((probe) => moved.some((found) => found.has(probe))).map((probe) => [probe.name, probe.value]));
    // A pseudo-element's animations are its element's subtree's, marked with it.
    const animating = element
      .getAnimations(pseudo ? { subtree: true } : undefined)
      .some((animation) => animation.playState === "running" && (animation.effect as KeyframeEffect | null)?.pseudoElement === (pseudo ?? null));
    return { values, tokens, animating };
  } finally {
    restore();
    // A style recalculation with the host as it was, before transitions are back on: otherwise
    // the next one would see the sentinels' values turn into the tokens', and ease between them.
    try {
      computed.getPropertyValue("color");
    } finally {
      if (!switching) host.removeAttribute(SWITCHING_ATTRIBUTE);
    }
  }
}

/**
 * The sizes layout gives: a width or height is the box's, not its rule's, so one that hugs its
 * text or fills its container moves with tokens it isn't written in (the text's size, the
 * container's padding). Only a size declared in tokens alone adds up to them exactly.
 */
const LAID_OUT = new Set(["width", "height"]);

/**
 * A length's formula, from its length tokens' coefficients: undefined unless the value is a
 * length, it moves with at least one of them, and every coefficient is whole. Whatever they don't
 * add up to is a constant (`calc(var(--space-md) + 1px)`), but for a size layout gives, which they
 * must add up to exactly: a hug or filled size has none. Tokens of other types it moves with (a
 * type step's `font-control`) stay out of it.
 */
function formulaOf(property: string, value: string, found: readonly (readonly [Probe, number])[]): Formula | undefined {
  const px = pxOf(value);
  const lengths = found.filter(([probe]) => probe.kind === "length");
  if (px === undefined || lengths.length === 0) return undefined;
  if (!lengths.every(([, times]) => Number.isFinite(times) && times !== 0 && whole(times))) return undefined;
  // The largest share first, what is taken away last: `space-xl + space-3xs`, `space-2xl − space-3xs`.
  const shares = lengths
    .map(([probe, times]) => ({ token: probe.name, times: Math.round(times), share: Math.round(times) * (probe.px as number) }))
    .sort((a, b) => b.share - a.share);
  const sum = shares.reduce((total, { share }) => total + share, 0);
  const constant = hundredths(px - sum);
  if (constant !== 0 && LAID_OUT.has(property)) return undefined;
  return { terms: shares.map(({ token, times }) => ({ token, times })), constant };
}

/** A term as a label writes it: `size(12)`, `space-lg`, `2 × space-lg`. Its sign is the formula's. */
const termText = ({ token, times }: Term) => {
  const count = Math.abs(times);
  if (token === TEXT_UNIT) return `size(${count})`;
  return count === 1 ? token : `${count} × ${token}`;
};

/**
 * A formula as a label writes it, its terms in order but the added ones first: `space-2xl −
 * space-3xs`, `size(18) + space-lg`, `size(14)`; a constant last, in px without its unit:
 * `space-md + 1`.
 */
export function formulaText({ terms, constant }: Formula): string {
  const ordered = [...terms.filter((term) => term.times > 0), ...terms.filter((term) => term.times < 0)];
  const parts = ordered.map((term, index) => (index === 0 ? (term.times < 0 ? `−${termText(term)}` : termText(term)) : `${term.times < 0 ? "−" : "+"} ${termText(term)}`));
  if (constant !== 0) parts.push(`${constant < 0 ? "−" : "+"} ${Math.abs(constant)}`);
  return parts.join(" ");
}
