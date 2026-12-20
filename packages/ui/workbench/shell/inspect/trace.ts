// The trace (the inspect plan's slice 5a, its ticket 01): which tokens a part's values are drawn
// from, and the formula each length is written in, asked of the browser rather than worked out
// from the stylesheet.
//
// A token reaches CSS by name only on the host: the surface's `tokens` layer declares every one of
// them in its `:host` rule (`ground.ts`), and every rule after it writes `var(--space-lg)`. So the
// trace perturbs them there. It sets each token to a sentinel of its own type inline on the
// part's surface host, reads the part's computed values again, and puts the host's inline style
// back exactly as it was. A value that moves depends on the token that moved it, and the browser
// has done the cascade: layers, `:host()`, media queries, shorthands, aliases such as `--row-gap`
// and `--hue`, inheritance and `currentColor`, `::before` and `::after`.
//
// - Transitions are off while it reads, by the host's own switch (`data-loupe-switching`): a
//   transition that has just started reports the value it starts from. The switch reaches the
//   shadow root's elements, not their `::before` and `::after`, which transition nothing today.
// - One token a pass, every value read on each, so one pass serves them all.
// - A length token's own pass gives its coefficient: the change over the token's. A length whose
//   tokens, written in px, all have whole coefficients has a formula: `size(12)` (the coefficient
//   on `--loupe-px`, the reader's text size over 16), `space-2xl − space-3xs`. So it reads the
//   same at 16px and at 20px: the value is what is drawn, the formula what is written. The
//   browser confirms it: its tokens moved together must move the value by the sum of their moves
//   alone (two tied branches of a `max()` don't), and a width or height must be declared, not laid
//   out round its content or its container.
// - A value no token moves is a literal: `opacity: 0.45`, a 1px ring, the icon's stroke.
//
// It costs a style recalculation, and a layout for a size, per token: tens of milliseconds a part.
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
  /** The value of each token a value moves with, as the surface declares it in this board's theme: `oklch(0.2442 0.0108 176.21 / 0.08)`, `10px`. */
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
  "stroke-width",
  "box-shadow",
  "opacity",
];

export type TraceOptions = {
  /** Trace the part's `::before` or `::after` instead of the part itself. */
  pseudo?: "::before" | "::after";
  /** The properties to trace; `TRACED_PROPERTIES` by default. */
  properties?: readonly string[];
};

/**
 * What a trace of motion reads (`traceMotion`): the durations and curves of a part's transitions
 * and animations, the Part panel's Motion. Apart from `TRACED_PROPERTIES`: the host's switch, which
 * every other value is read under, turns transitions off, durations and all.
 */
export const MOTION_PROPERTIES: readonly string[] = ["transition-duration", "transition-timing-function", "animation-duration", "animation-timing-function"];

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

/**
 * A token as the trace perturbs it. A length's sentinel moves it by `step` px, so a value's change
 * over it is the token's coefficient; `px` is its value, where it is written in px (`10px`) and
 * not in a unit only layout resolves (`0.75rem`, `50%`).
 */
type Probe = { name: string; type: TokenType; value: string; sentinel: string; step?: number; px?: number };

const PX = /^(-?\d*\.?\d+(?:e-?\d+)?)px$/;
const NUMBER = /^-?\d*\.?\d+$/;
const TIME = /^(-?\d*\.?\d+)(ms|s)$/;

/** A token's type, by what its value is. Undefined for one the trace can't give a sentinel to, which it leaves alone. */
function typeOf(value: string): TokenType | undefined {
  if (value === "") return undefined;
  if (NUMBER.test(value) && value !== "0") return "number";
  if (TIME.test(value)) return "time";
  // A length in any unit: a keyword (`auto`) has no digit, and is no length a sentinel can move.
  if (/\d/.test(value) && CSS.supports("width", value)) return "length";
  if (CSS.supports("color", value)) return "color";
  if (CSS.supports("font", value)) return "font";
  if (CSS.supports("box-shadow", value)) return "shadow";
  if (CSS.supports("transition-timing-function", value)) return "easing";
  return undefined;
}

/**
 * A length's sentinel moves it by this much and a fraction more per token: the fractional part of
 * the token's index times the golden ratio, so no two tokens moved at once move by the same amount,
 * and no small sum of them (`a − b`, `2a − b − c`) cancels out. More than a pixel: a size is laid
 * out in sixty-fourths of one, which a pixel's change would leave too coarse a coefficient.
 */
const STEP = 3;
const GOLDEN = (Math.sqrt(5) - 1) / 2;
const stepOf = (index: number) => STEP + ((index + 1) * GOLDEN) % 1;

/** A sentinel of the token's own type, distinct from every other token's and from its own value. */
function sentinelOf(type: TokenType, value: string, index: number): Pick<Probe, "sentinel" | "step" | "px"> {
  const n = index + 1;
  switch (type) {
    case "length": {
      const step = stepOf(index);
      const px = value === "0" ? 0 : pxOf(value);
      return { sentinel: px === undefined ? `calc(${value} + ${step}px)` : `${px + step}px`, step, px };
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

/** A sentinel for a token whose value is `value`, as the trace's first probe would have it; none for a value it leaves alone. */
export function sentinelFor(value: string): string | undefined {
  const type = typeOf(value);
  return type && sentinelOf(type, value, 0).sentinel;
}

/** Whether a token whose value is `value` is motion's, a duration or a curve: it moves no drawn value, only how one changes. */
export const isMotionValue = (value: string): boolean => isMotionType(typeOf(value));

/** Whether a token's type is motion's: a duration or a curve. */
const isMotionType = (type: TokenType | undefined): boolean => type === "time" || type === "easing";

/** The tokens of `root`'s surface, each with its value at `element` and a sentinel. */
function probesOf(root: ShadowRoot, element: Element): Probe[] {
  const style = getComputedStyle(element);
  return tokensOf(root).flatMap((name, index) => {
    const value = style.getPropertyValue(`--${name}`).trim();
    const type = typeOf(value);
    return type ? [{ name, type, value, ...sentinelOf(type, value, index) }] : [];
  });
}

/** A computed length in px, or undefined for anything else (`auto`, `normal`, a colour). */
export function pxOf(value: string): number | undefined {
  const match = PX.exec(value);
  return match ? Number(match[1]) : undefined;
}

/** Close enough to a whole number to be one: a value laid out in sixty-fourths, a line height's four-decimal ratio. */
const whole = (n: number, within = 0.02) => Math.abs(n - Math.round(n)) <= within;

/** Close enough to be the same length, as layout and a four-decimal ratio round it. */
const near = (a: number, b: number) => Math.abs(a - b) <= 0.05;

/** Rounded to a hundredth, without a negative zero. */
const hundredths = (n: number) => Math.round(n * 100) / 100 || 0;

/**
 * The sizes layout gives: a width or height is the box's, not its rule's. One that hugs its
 * content or fills its container moves with tokens it isn't written in (the text's size, a
 * child's height, the container's padding), so it has a formula only where a rule declares it.
 */
export const LAID_OUT: ReadonlySet<string> = new Set(["width", "height"]);

/** An element's own inline style, put back as the host's is: by its attribute. Tweak mode's count (`tweaks/apply.ts`) puts the host and the parts back the same way. */
export function keepStyle(element: Element): () => void {
  const style = element.getAttribute("style");
  return () => {
    // The attribute itself, not the declarations: Chromium writes a changed inline style back to its
    // attribute lazily, and a removed attribute would come back empty, as `style=""`.
    element.setAttribute("style", style ?? "");
    if (style === null) element.removeAttribute("style");
  };
}

/**
 * A part's token-backed values: for each property, every token it moves with, and for a length
 * its formula. Perturbs the tokens on the part's surface host with transitions off, and always
 * puts the host's inline style and its switch back exactly as they were, a throw included.
 */
export function trace(element: Element, { pseudo, properties = TRACED_PROPERTIES }: TraceOptions = {}): Trace {
  const host = hostOf(element);
  const root = host.shadowRoot as ShadowRoot;
  const restore = keepStyle(host);
  const switching = host.hasAttribute(SWITCHING_ATTRIBUTE);
  const computed = getComputedStyle(element, pseudo ?? null);
  const read = () => properties.map((property) => computed.getPropertyValue(property));
  /** The values with some tokens at their sentinels, the host's style put back before anything else runs. */
  const pass = (group: readonly Probe[]) => {
    try {
      for (const probe of group) host.style.setProperty(`--${probe.name}`, probe.sentinel);
      return read();
    } finally {
      restore();
    }
  };

  try {
    // Before the first read: a transition the switch cuts short would move a value between reads.
    if (!switching) host.setAttribute(SWITCHING_ATTRIBUTE, "");
    const probes = probesOf(root, element);
    const base = read();

    // Each token alone: which values it moves, and by how much for each step of a length token's.
    // One at a time, never a group at once: in a group, a clamp (`max(0px, a − b)`) can hold a
    // value still that one of its tokens alone would move.
    const moved = properties.map(() => new Map<Probe, number>());
    for (const probe of probes) {
      const now = pass([probe]);
      properties.forEach((_, at) => {
        if (now[at] === base[at]) return;
        const before = pxOf(base[at] as string);
        const after = pxOf(now[at] as string);
        moved[at]?.set(probe, before !== undefined && after !== undefined && probe.step ? (after - before) / probe.step : Number.NaN);
      });
    }

    const candidates = properties.map((property, at) => candidateOf(property, base[at] as string, moved[at] as Map<Probe, number>));
    confirm(candidates, base, pass, () => declaredSizes(element, computed, properties));

    const order = new Map(probes.map((probe, index) => [probe, index]));
    const values = properties.map((property, at): TracedValue => {
      const tokens = [...(moved[at] as Map<Probe, number>).keys()].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)).map((probe) => probe.name);
      return { property, value: base[at] as string, tokens, formula: candidates[at]?.formula, literal: tokens.length === 0 };
    });
    const tokens = Object.fromEntries(probes.filter((probe) => moved.some((found) => found.has(probe))).map((probe) => [probe.name, probe.value]));
    // The part's own animations, or its pseudo-element's, which run on its element marked with it.
    const animating = element
      .getAnimations(pseudo ? { subtree: true } : undefined)
      .some((animation) => {
        const effect = animation.effect as KeyframeEffect | null;
        return animation.playState === "running" && effect?.target === element && effect.pseudoElement === (pseudo ?? null);
      });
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
 * A part's motion (the inspect plan's ticket 10, point 6): for each of `MOTION_PROPERTIES`, every
 * duration and curve token it moves with. Perturbs only motion's tokens, on the part's surface
 * host, with transitions on: a duration or a curve changed starts no transition and moves no drawn
 * value, so nothing moves while it reads, and the switch that would turn every duration to `0s` is
 * left off. Puts the host's inline style back exactly, a throw included. No formula: a list of
 * durations is no length.
 */
export function traceMotion(element: Element): Trace {
  const host = hostOf(element);
  const root = host.shadowRoot as ShadowRoot;
  const restore = keepStyle(host);
  const computed = getComputedStyle(element);
  const read = () => MOTION_PROPERTIES.map((property) => computed.getPropertyValue(property));
  try {
    const probes = probesOf(root, element).filter((probe) => isMotionType(probe.type));
    const base = read();
    const moved = MOTION_PROPERTIES.map((): Probe[] => []);
    for (const probe of probes) {
      let now: string[];
      try {
        host.style.setProperty(`--${probe.name}`, probe.sentinel);
        now = read();
      } finally {
        restore();
      }
      now.forEach((value, at) => {
        if (value !== base[at]) moved[at]?.push(probe);
      });
    }
    const values = MOTION_PROPERTIES.map((property, at): TracedValue => {
      const tokens = (moved[at] as Probe[]).map((probe) => probe.name);
      return { property, value: base[at] as string, tokens, literal: tokens.length === 0 };
    });
    const tokens = Object.fromEntries(probes.filter((probe) => moved.some((found) => found.includes(probe))).map((probe) => [probe.name, probe.value]));
    return { values, tokens, animating: false };
  } finally {
    restore();
    computed.getPropertyValue("color");
  }
}

/** A formula a value may have, before it is confirmed: its length tokens, each with its step. */
type Candidate = { property: string; formula?: Formula; terms: readonly { probe: Probe; times: number }[] };

/**
 * A length's formula from its length tokens' coefficients, unconfirmed: none unless the value is a
 * length, it moves with at least one of them, each is written in px, and every coefficient is
 * whole. Whatever they don't add up to is a constant (`calc(var(--space-md) + 1px)`). Tokens of
 * other types it moves with (a type step's `font-control`) stay out of it.
 */
function candidateOf(property: string, value: string, found: ReadonlyMap<Probe, number>): Candidate | undefined {
  const px = pxOf(value);
  const lengths = [...found].filter(([probe]) => probe.type === "length");
  if (px === undefined || lengths.length === 0) return undefined;
  if (!lengths.every(([probe, times]) => probe.px !== undefined && Number.isFinite(times) && times !== 0 && whole(times))) return undefined;
  // The largest share first, what is taken away last: `space-xl + space-3xs`, `space-2xl − space-3xs`.
  const terms = lengths
    .map(([probe, times]) => ({ probe, times: Math.round(times), share: Math.round(times) * (probe.px as number) }))
    .sort((a, b) => b.share - a.share);
  const sum = terms.reduce((total, { share }) => total + share, 0);
  return { property, terms, formula: { terms: terms.map(({ probe, times }) => ({ token: probe.name, times })), constant: hundredths(px - sum) } };
}

/**
 * Drops each candidate formula the browser doesn't bear out:
 * - its tokens all moved at once must move the value by the sum of their single moves: two tied
 *   branches of a `max()` each look like a term alone, and together move it by one step, not two;
 * - a width or height must be declared, as a length, not laid out round its content or its container.
 */
function confirm(
  candidates: (Candidate | undefined)[],
  base: readonly string[],
  pass: (group: readonly Probe[]) => string[],
  declared: () => ReadonlyMap<string, string>,
): void {
  const open = () => candidates.flatMap((candidate, at) => (candidate?.formula ? [at] : []));
  if (open().length === 0) return;
  const together = pass([...new Set(open().flatMap((at) => candidates[at]?.terms.map(({ probe }) => probe) ?? []))]);
  for (const at of open()) {
    const candidate = candidates[at] as Candidate;
    const expected = candidate.terms.reduce((total, { probe, times }) => total + times * (probe.step as number), 0);
    const change = (pxOf(together[at] as string) ?? Number.NaN) - (pxOf(base[at] as string) as number);
    if (!near(change, expected)) candidates[at] = { ...candidate, formula: undefined };
  }
  if (!open().some((at) => LAID_OUT.has(candidates[at]?.property ?? ""))) return;
  const sizes = declared();
  for (const at of open()) {
    const candidate = candidates[at] as Candidate;
    if (LAID_OUT.has(candidate.property) && pxOf(sizes.get(candidate.property) ?? "") === undefined) candidates[at] = { ...candidate, formula: undefined };
  }
}

/**
 * The width and height a part's rules declare, read with the part not drawn: then
 * `getComputedStyle` gives the computed value (`28px`, `auto`, `50%`), not the laid-out box.
 * Hides the element, for its pseudo-element too, and puts its inline style back exactly.
 */
export function declaredSizes(element: Element, computed: CSSStyleDeclaration, properties: readonly string[]): ReadonlyMap<string, string> {
  if (!(element instanceof HTMLElement || element instanceof SVGElement)) return new Map();
  const restore = keepStyle(element);
  try {
    element.style.setProperty("display", "none", "important");
    return new Map(properties.filter((property) => LAID_OUT.has(property)).map((property) => [property, computed.getPropertyValue(property)]));
  } finally {
    restore();
  }
}

/** A term as a label writes it: `size(12)`, `space-lg`, `2 × space-lg`. Its sign is the formula's. */
const termText = ({ token, times }: Term) => {
  const count = Math.abs(times);
  if (token === TEXT_UNIT) return `size(${count})`;
  return count === 1 ? token : `${count} × ${token}`;
};

/** A formula's terms in the order it is written: the ones it adds first, then the ones it takes away. */
export const orderedTerms = (terms: readonly Term[]): Term[] => [...terms.filter((term) => term.times > 0), ...terms.filter((term) => term.times < 0)];

/**
 * A formula as a label writes it, its terms in order but the added ones first: `space-2xl −
 * space-3xs`, `size(18) + space-lg`, `size(14)`; a constant last, in px without its unit:
 * `space-md + 1`.
 */
export function formulaText({ terms, constant }: Formula): string {
  const parts = orderedTerms(terms).map((term, index) => (index === 0 ? (term.times < 0 ? `−${termText(term)}` : termText(term)) : `${term.times < 0 ? "−" : "+"} ${termText(term)}`));
  if (constant !== 0) parts.push(`${constant < 0 ? "−" : "+"} ${Math.abs(constant)}`);
  return parts.join(" ");
}
