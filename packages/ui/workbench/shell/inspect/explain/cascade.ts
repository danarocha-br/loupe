// The stylesheet walk the explain layer stands on: every style rule of a shadow root's sheets in
// the order the cascade reads them, with the layer it sits in, the conditions it sits under and
// whether those conditions hold, and the cascade's own order between two declarations of one
// property (CSS Cascade 5, §6.1: importance, layer, the style attribute, specificity, order).
//
// The CSSOM has no matched-rules API and no specificity, so both are worked out here: a selector
// is tested with `Element.matches` and its specificity read by `parsel-js`, a dependency-free
// selector parser (`:host(x)` is `:host` plus `x`, written for it as `:host:is(x)`).

import { specificity as parselSpecificity } from "parsel-js";

/** Whether a rule's conditions hold: a media query or `@supports` the browser can answer, or one it can't (`@container`). */
export type Applies = "yes" | "no" | "unknown";

/** One style rule of a sheet, in the place the cascade reads it. */
export type Entry = {
  rule: CSSStyleRule;
  /** The layers it sits in, outermost first: `["primitives"]`. Empty for an unlayered rule. */
  layer: readonly string[];
  /** The conditions it sits under, as written: `@media (prefers-reduced-motion: reduce)`. */
  chain: readonly string[];
  applies: Applies;
  /** Its place in the sheets' order. */
  order: number;
  /** Written inside another style rule: nesting, which the walk can't place. */
  nested: boolean;
};

/** The rules of some sheets, and the order of the layers they declare. */
export type Collected = {
  entries: readonly Entry[];
  /** A layer's rank in the cascade: a later layer's is higher. Unlayered is `[Infinity]`. */
  rank(layer: readonly string[]): readonly number[];
};

/** A grouping rule's own prelude as written, without its body: `@media (min-width: 1px)`. */
const preludeOf = (rule: CSSRule) => rule.cssText.slice(0, rule.cssText.indexOf("{")).trim();

/**
 * Every style rule of `sheets`, through layer, media, supports, container and scope blocks.
 * `view` answers the media queries. Layers are ranked in the order their names first appear,
 * a nested one within its parent.
 */
export function collect(sheets: Iterable<CSSStyleSheet>, view: Window): Collected {
  const entries: Entry[] = [];
  const children = new Map<string, string[]>();
  let anonymous = 0;

  const register = (path: readonly string[]) => {
    path.forEach((name, at) => {
      const parent = path.slice(0, at).join("\0");
      const known = children.get(parent) ?? [];
      if (!known.includes(name)) children.set(parent, [...known, name]);
    });
  };

  const walk = (list: CSSRuleList, layer: readonly string[], chain: readonly string[], applies: Applies, nested: boolean) => {
    for (const rule of list) {
      if (rule instanceof CSSStyleRule) {
        entries.push({ rule, layer, chain, applies, nested, order: entries.length });
        // Nesting: the rules written inside this one.
        if (rule.cssRules.length > 0) walk(rule.cssRules, layer, chain, "unknown", true);
      } else if (rule instanceof CSSLayerStatementRule) {
        for (const name of rule.nameList) register([...layer, ...name.split(".")]);
      } else if (rule instanceof CSSLayerBlockRule) {
        const inner = [...layer, ...(rule.name === "" ? [`\0anonymous-${anonymous++}`] : rule.name.split("."))];
        register(inner);
        walk(rule.cssRules, inner, chain, applies, nested);
      } else if (rule instanceof CSSMediaRule) {
        const holds = view.matchMedia(rule.media.mediaText).matches ? applies : "no";
        walk(rule.cssRules, layer, [...chain, preludeOf(rule)], holds, nested);
      } else if (rule instanceof CSSSupportsRule) {
        const holds = CSS.supports(rule.conditionText) ? applies : "no";
        walk(rule.cssRules, layer, [...chain, preludeOf(rule)], holds, nested);
      } else if (rule instanceof CSSGroupingRule) {
        // `@starting-style` styles only an element's first frame; `@container` and `@scope` can't be answered from here.
        const holds = rule.constructor.name === "CSSStartingStyleRule" ? "no" : applies === "no" ? "no" : "unknown";
        walk(rule.cssRules, layer, [...chain, preludeOf(rule)], holds, nested);
      }
    }
  };
  for (const sheet of sheets) walk(sheet.cssRules, [], [], "yes", false);

  return {
    entries,
    rank: (layer) => (layer.length === 0 ? [Number.POSITIVE_INFINITY] : layer.map((name, at) => (children.get(layer.slice(0, at).join("\0")) ?? []).indexOf(name))),
  };
}

/** A selector list's selectors, split at its top-level commas. */
export function selectorsOf(text: string): string[] {
  const list: string[] = [];
  let depth = 0;
  let quote = "";
  let from = 0;
  for (let at = 0; at < text.length; at++) {
    const char = text[at] as string;
    if (quote) {
      if (char === "\\") at++;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (char === "," && depth === 0) {
      list.push(text.slice(from, at).trim());
      from = at + 1;
    }
  }
  list.push(text.slice(from).trim());
  return list;
}

/** The argument of a whole `:host(…)` selector, or null for anything else. */
function hostArgument(selector: string): string | null {
  if (!selector.startsWith(":host(") || !selector.endsWith(")")) return null;
  let depth = 0;
  for (let at = ":host".length; at < selector.length; at++) {
    if (selector[at] === "(") depth++;
    else if (selector[at] === ")" && --depth === 0) return at === selector.length - 1 ? selector.slice(":host(".length, -1) : null;
  }
  return null;
}

/** A selector's specificity, `:host(x)` counted as `:host` and `x` (CSS Scoping §3.2.1). */
export function specificityOf(selector: string): readonly [number, number, number] {
  const text = hostArgument(selector) === null ? selector : `:host:is(${hostArgument(selector)})`;
  const [a = 0, b = 0, c = 0] = parselSpecificity(text);
  return [a, b, c];
}

/** The pseudo-element a selector ends in, if it is one a part draws: `::before` or `::after`. */
const PSEUDO = /::(before|after)$/;

/**
 * Whether `selector` matches the element, or its pseudo-element: true, false, or undefined where
 * the browser can't say (a selector it won't parse).
 * - A selector naming a pseudo-element matches only a trace of that pseudo-element, and the other
 *   way round (`::selection` and the like match no part).
 * - A surface's host is matched by `:host` and `:host(x)` alone: `matches` never says yes to a
 *   bare `:host`, and the rest of a `:host …` selector is for what is inside it.
 */
export function matchesSelector(element: Element, selector: string, pseudo?: "::before" | "::after"): boolean | undefined {
  const ends = PSEUDO.exec(selector)?.[0];
  const base = ends ? selector.slice(0, -ends.length) || "*" : selector;
  if (ends ? ends !== pseudo : selector.includes("::") || /:(before|after)\b/.test(selector) || pseudo) return false;
  const root = element.getRootNode();
  if (root instanceof ShadowRoot && root.host === element) {
    if (base === ":host") return true;
    const argument = hostArgument(base);
    if (argument === null) return false;
    try {
      return element.matches(argument);
    } catch {
      return undefined;
    }
  }
  try {
    return element.matches(base);
  } catch {
    return undefined;
  }
}

/** What decides between two declarations of one property. */
export type Key = {
  important: boolean;
  layer: readonly number[];
  /** Written in the element's own `style` attribute. */
  inline: boolean;
  specificity: readonly [number, number, number];
  order: number;
};

function compareLists(a: readonly number[], b: readonly number[]): number {
  for (let at = 0; at < Math.max(a.length, b.length); at++) {
    // A rule in a layer itself comes after its sublayers: the missing step is the highest.
    const left = a[at] ?? Number.POSITIVE_INFINITY;
    const right = b[at] ?? Number.POSITIVE_INFINITY;
    if (left !== right) return left < right ? -1 : 1;
  }
  return 0;
}

/**
 * Whether `a` wins over `b` by the cascade's order: an important declaration beats a normal one;
 * of two normal ones the later layer wins, unlayered above all, and of two important ones the
 * earlier layer, unlayered last; then the style attribute, specificity and the order they appear in.
 */
export function beats(a: Key, b: Key): boolean {
  if (a.important !== b.important) return a.important;
  const layers = compareLists(a.layer, b.layer);
  if (layers !== 0) return a.important ? layers < 0 : layers > 0;
  if (a.inline !== b.inline) return a.inline;
  const [a0, a1, a2] = a.specificity;
  const [b0, b1, b2] = b.specificity;
  if (a0 !== b0) return a0 > b0;
  if (a1 !== b1) return a1 > b1;
  if (a2 !== b2) return a2 > b2;
  return a.order > b.order;
}
