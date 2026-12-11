// The explain layer (the inspect plan's slice 8, its ticket 01): for a part's literals, the values
// the trace found no token behind, which rule wrote them and where; and whether the value is one a
// token holds, written out by hand: "= radius-2xs, not the token".
//
// It is a best guess, checked against the probe, and says nothing it can't check. The CSSOM has no
// matched-rules API, so the rules that apply are found here (`cascade.ts`): every rule of the
// surface's sheets, tested against the part, ordered as the cascade orders them. The winning
// declaration is named only where it agrees with what the browser drew and what the probe found:
// - it names no token the probe said the value doesn't move with;
// - it computes, as the browser serializes it, to the value drawn;
// - no rule the walk can't evaluate (an `@container`, nesting) could have won instead, and nothing
//   else wrote it: a `style` attribute, an SVG presentation attribute, an animation.
// Anything else is "source unclear", with the reason in `unclear`. Never a guess.
//
// Its file and line are the `.css` files', found by what a rule is (`source.ts`): from sources the
// caller gives, as Vite serves them, and only where exactly one rule in them is it. A rule written
// in TypeScript (the ground's, UI SDK's) has a selector and a layer, and no file.
//
// Beside it, `declarationOf` (Tweak mode's token swaps, 12's T3) names the winning declaration
// of one property on a part, token or literal, with its file and line, and checks nothing against
// what was drawn: its caller holds it to the trace.
//
// Plain data, no UI: the Part panel (slice 5b) draws it. It runs on a pick, as the trace does, in a
// real browser: jsdom has no cascade layers to walk. Never shipped, nothing from Loupe.

import { unforced } from "../states/rewrite.js";
import { tokensOf, type Trace } from "../trace.js";
import { beats, collect, type Entry, type Key, matchesSelector, moreSpecific, type Specificity, selectorsOf, specificityOf } from "./cascade.js";
import { type CssSource, indexSources, type Index } from "./source.js";
import { familyOf, INHERITED, longhandOf, shorthandsOf, withComputing } from "./values.js";

export { type CssSource, cssSources } from "./source.js";

/** Where a literal is written: the winning rule, and where in the files it is. */
export type Source = {
  /** The selector that matched, as the browser writes it: `[data-chip][data-default]::after`. */
  selector: string;
  /** The declared value of the property, as written: `2px`. */
  written: string;
  /** The cascade layer it sits in, `primitives` or `patterns`; null for none. */
  layer: string | null;
  important: boolean;
  /** Set on an ancestor of the part (or its host) and inherited, not on the part. */
  inherited: boolean;
  /** The `.css` file, as the caller named it, and the line of the declaration; null where the sources don't say. */
  file: string | null;
  line: number | null;
};

/**
 * Why the source is unclear.
 * - `none`: no rule of the surface sets it: the browser's initial value, or one the page's own CSS gives.
 * - `inline`: the part's own `style` attribute sets it (UI SDK does, for a popover's offset).
 * - `attribute`: an SVG presentation attribute, `stroke-width="1.5"`.
 * - `animating`: an animation was running while it was read.
 * - `shorthand`: a shorthand with a `var()` hides this property's own value, and isn't one this divides.
 * - `keyword`: `inherit`, `initial` and the like: it comes from somewhere else.
 * - `token`: the winning declaration names a token, which the probe says moves nothing here.
 * - `custom-property`: it is written through a custom property this can't read.
 * - `value`: the winning declaration doesn't compute to the value drawn (a relative unit, a rule it can't see).
 * - `uncertain`: a rule the walk can't evaluate, such as one under `@container`, could win over it.
 */
export type Unclear = "none" | "inline" | "attribute" | "animating" | "shorthand" | "keyword" | "token" | "custom-property" | "value" | "uncertain";

/** One literal value of a part, explained or not. */
export type Explained = {
  /** The CSS property, as the trace names it: `border-top-left-radius`. */
  property: string;
  /** Its computed value, as drawn: `2px`. */
  value: string;
  /**
   * The tokens whose value this equals, in the surface's order: `["radius-2xs"]` for a 2px corner. Only
   * those of the property's own family (a radius, a space step), and for a colour, any. The value is
   * still no token's: the label says "= radius-2xs, not the token".
   */
  equals: readonly string[];
} & Outcome;

/**
 * Where a value no rule of the stylesheet writes is written instead, for `attribute` and `inline`:
 * the element that carries it, by its SVG presentation attribute or its own `style`, the name
 * there and the text. Given only where that text computes to the value drawn. The reading looks
 * for it in the component's own source (`home.ts`): a literal by design names its home there.
 */
export type Written = { element: Element; via: "attribute" | "style"; name: string; text: string };

/** Whether two literals are written in the same place, the same way, with the same text. */
export const sameWritten = (a: Written | undefined, b: Written | undefined): boolean =>
  a !== undefined && b !== undefined && a.element === b.element && a.via === b.via && a.name === b.name && a.text === b.text;

/** Where a value is written, or why it isn't known. */
type Outcome = { source: Source; unclear: null; written?: undefined } | { source: null; unclear: Unclear; written?: Written };

export type ExplainOptions = {
  /** The `.css` files the stylesheet is made of, for each rule's file and line: `cssSources(import.meta.glob(…, { query: "?raw" }))`. Without them a rule is named, and no file. */
  sources?: readonly CssSource[];
  /** The part's `::before` or `::after`, as the trace was asked for. */
  pseudo?: "::before" | "::after";
};

/** A source set's index, made once: parsing every file is the costly part. A new array, after a `.css` is edited, is a new index. */
const indexes = new WeakMap<readonly CssSource[], Index>();

/** A rule that matched, with the selector that did it. `unsure`: it may not apply (a condition, or a selector the browser won't evaluate). */
type Match = { entry: Entry; selector: string; specificity: Specificity; unsure: boolean };

/** Where the walk looks for a value: an element, or its pseudo-element. */
type Step = { element: Element; pseudo?: "::before" | "::after" };

/** What one step's declarations come to. */
type Decision = { kind: "none" } | { kind: "unclear"; reason: Unclear } | { kind: "winner"; key: Key; text: string; opaque: boolean; match: Match | null };

/** What a style declaration says about a property: its value, or the shorthand's text that holds it. */
type Declared = { text: string; important: boolean; opaque: boolean };

/** What `style` declares for `property`, directly or through a shorthand that has a `var()` in it, which the browser keeps whole. */
function declaredIn(style: CSSStyleDeclaration, property: string): Declared | undefined {
  const direct = style.getPropertyValue(property);
  if (direct !== "") return { text: direct, important: style.getPropertyPriority(property) === "important", opaque: false };
  for (const shorthand of shorthandsOf(property)) {
    const whole = style.getPropertyValue(shorthand);
    if (whole === "") continue;
    const part = shorthand === "all" ? whole : longhandOf(shorthand, whole, property);
    return { text: part ?? whole, important: style.getPropertyPriority(shorthand) === "important", opaque: part === undefined };
  }
  return undefined;
}

/** The cascade of a surface's sheets, as a walk asks it: what the rules that match a step make of a property, and where a rule is written. */
type Walk = {
  collected: ReturnType<typeof collect>;
  index: Index | undefined;
  decide(step: Step, property: string): Decision;
};

/** The walk of the sheets of `root`, its rules collected once and each step matched once, however many properties are asked of it. */
function walkOf(root: ShadowRoot, view: Window & typeof globalThis, sources: readonly CssSource[]): Walk {
  const collected = collect([...root.styleSheets, ...root.adoptedStyleSheets], view);
  let index: Index | undefined;
  if (sources.length > 0) {
    index = indexes.get(sources) ?? indexSources(sources, view);
    indexes.set(sources, index);
  }
  /** The rules of the surface that match a step, each once. */
  const matchRules = (step: Step): Match[] => {
    const found: Match[] = [];
    for (const entry of collected.entries) {
      if (entry.applies === "no") continue;
      let best: { selector: string; specificity: Specificity } | null = null;
      let unsure = entry.applies === "unknown" || entry.nested;
      for (const selector of selectorsOf(entry.rule.selectorText)) {
        const hit = matchesSelector(step.element, selector, step.pseudo);
        if (hit === false) continue;
        if (hit === undefined) unsure = true;
        const specificity = specificityOf(selector);
        if (moreSpecific(specificity, best?.specificity ?? null)) best = { selector, specificity };
      }
      if (best) found.push({ entry, unsure, ...best });
    }
    return found;
  };
  const plain = new Map<Element, Match[]>();
  const pseudos = new Map<Element, Match[]>();
  const matchesFor = (step: Step): Match[] => {
    const cache = step.pseudo ? pseudos : plain;
    let found = cache.get(step.element);
    if (!found) {
      found = matchRules(step);
      cache.set(step.element, found);
    }
    return found;
  };
  return {
    collected,
    index,
    /** What the declarations on a step make of a property. */
    decide(step, property) {
      const certain: { key: Key; text: string; opaque: boolean; match: Match | null }[] = [];
      const unsure: Key[] = [];
      for (const match of matchesFor(step)) {
        const declared = declaredIn(match.entry.rule.style, property);
        if (!declared) continue;
        const key: Key = { important: declared.important, layer: collected.rank(match.entry.layer), inline: false, specificity: match.specificity, order: match.entry.order };
        if (match.unsure) unsure.push(key);
        else certain.push({ key, text: declared.text, opaque: declared.opaque, match });
      }
      // The style attribute is the element's own: never a pseudo-element's.
      const inline = step.pseudo || !("style" in step.element) ? undefined : declaredIn((step.element as HTMLElement).style, property);
      if (inline) certain.push({ key: { important: inline.important, layer: [Number.POSITIVE_INFINITY], inline: true, specificity: [0, 0, 0], order: Number.POSITIVE_INFINITY }, text: inline.text, opaque: inline.opaque, match: null });
      const best = certain.reduce<(typeof certain)[number] | undefined>((won, next) => (won === undefined || beats(next.key, won.key) ? next : won), undefined);
      if (unsure.some((key) => best === undefined || beats(key, best.key))) return { kind: "unclear", reason: "uncertain" };
      if (!best) return { kind: "none" };
      if (best.match === null) return { kind: "unclear", reason: "inline" };
      return { kind: "winner", ...best };
    },
  };
}

/** The surface `element` draws in, or a throw: the walk needs its shadow root. */
function rootOf(element: Element): ShadowRoot {
  const root = element.getRootNode();
  if (!(root instanceof ShadowRoot)) throw new Error("Explaining a value needs a part inside a surface's shadow root.");
  return root;
}

/** The layer a rule sits in, as a reader names it: `primitives`, or null for none. */
const layerName = (entry: Entry) => entry.layer.filter((name) => !name.startsWith("\0")).join(".") || null;

/**
 * A declaration a part's own rule writes for a property, and where it is written: the rule that
 * wins on the element itself, among the surface's sheets, and the name of the declaration as
 * the file writes it (`padding` for `padding-top`, where the shorthand is what set it).
 */
export type Declaration = {
  selector: string;
  /** The declared value of the property, as written; a whole shorthand where the browser keeps it whole (`gap: var(--a) var(--b)`). */
  written: string;
  /** Whether `written` is a whole shorthand, not this property's own value. */
  opaque: boolean;
  layer: string | null;
  important: boolean;
  /** The `.css` file, as the caller named it, the line of the declaration and the property it names there; null where the sources don't say. */
  file: string | null;
  line: number | null;
  name: string | null;
};

/**
 * Where `element`'s own rules write `property` (Tweak mode's token swaps, 12's T3): the winning
 * declaration on the element itself, for a token's value as well as a literal's, and its file and
 * line. Null where none of the surface's rules is plainly it: nothing sets it there (it is
 * inherited, or initial), the element's own `style` does, or a rule the walk can't evaluate could win.
 * It checks nothing against the drawn value: the caller holds it to what the trace found.
 */
export function declarationOf(element: Element, property: string, { pseudo, sources = [] }: ExplainOptions = {}): Declaration | null {
  return declarationsIn(element, sources)(element, property, pseudo);
}

/**
 * `declarationOf` for many parts of one surface, on one walk of its rules: `element`'s surface, read as its
 * rules stand now. A swap counts the parts its rule draws with it (`tweaks/swaps.ts`).
 */
export function declarationsIn(element: Element, sources: readonly CssSource[] = []): (element: Element, property: string, pseudo?: ExplainOptions["pseudo"]) => Declaration | null {
  const walk = walkOf(rootOf(element), element.ownerDocument.defaultView as Window & typeof globalThis, sources);
  return (part, property, pseudo) => declared(walk, part, property, pseudo);
}

function declared(walk: Walk, element: Element, property: string, pseudo: ExplainOptions["pseudo"]): Declaration | null {
  const found = walk.decide({ element, pseudo }, property);
  if (found.kind !== "winner" || !found.match) return null;
  const { entry, selector } = found.match;
  const where = walk.index?.locate(entry, [property, ...shorthandsOf(property)]) ?? null;
  return {
    // A rule of a surface held in a forced state (`../states/rewrite.ts`) is named as it was written.
    selector: unforced(selector),
    written: found.text.trim(),
    opaque: found.opaque,
    layer: layerName(entry),
    important: found.key.important,
    file: where?.file ?? null,
    line: where?.line ?? null,
    name: where?.name ?? null,
  };
}

/**
 * Explains the literals of a trace: for each value no token moves, the rule that wrote it and
 * where, where that agrees with the browser and the probe, and the tokens it equals.
 */
export function explain(element: Element, traced: Trace, { pseudo, sources = [] }: ExplainOptions = {}): Explained[] {
  const literals = traced.values.filter((value) => value.literal);
  if (literals.length === 0) return [];
  const root = rootOf(element);
  const document = element.ownerDocument;
  const view = document.defaultView as Window & typeof globalThis;
  const tokens = tokensOf(root);
  const { decide, index } = walkOf(root, view, sources);

  return withComputing(document, (compute) => {
    /** The element a part's inherited value comes from next: its parent, and at the top of the surface, its host, where the surface's own rules end. */
    const parentOf = (of: Element): Element | null => (of === root.host ? null : (of.parentElement ?? root.host));

    const explainOne = (property: string, value: string): Outcome => {
      if (traced.animating) return { source: null, unclear: "animating" };
      const steps: Step[] = [{ element, pseudo }];
      if (INHERITED.has(property)) {
        for (let up: Element | null = pseudo ? element : parentOf(element); up; up = parentOf(up)) steps.push({ element: up });
      }
      for (const [at, step] of steps.entries()) {
        const found = decide(step, property);
        if (found.kind === "none") continue;
        if (found.kind === "unclear") {
          // The element's own `style`: what it writes there for the property, the longhand's value where a shorthand set it.
          const text = found.reason === "inline" ? (step.element as HTMLElement).style.getPropertyValue(property) : "";
          return { source: null, unclear: found.reason, ...writtenAs(property, value, step.element, "style", text) };
        }
        return verify(property, value, step, found, at > 0);
      }
      // Nothing set it: an SVG presentation attribute, on the part or the nearest it inherits from, is the one thing a rule can't see.
      const carrier = pseudo ? undefined : steps.find(({ element: at }) => at instanceof SVGElement && at.hasAttribute(property))?.element;
      if (carrier) return { source: null, unclear: "attribute", ...writtenAs(property, value, carrier, "attribute", carrier.getAttribute(property) ?? "") };
      return { source: null, unclear: "none" };
    };

    /** What `element` writes of `property` outside the stylesheet, where its text computes to the value drawn. */
    const writtenAs = (property: string, value: string, element: Element, via: Written["via"], text: string): { written?: Written } => {
      const trimmed = text.trim();
      if (trimmed === "" || trimmed.includes("var(")) return {};
      const drawn = compute(property, value);
      return drawn !== undefined && compute(property, trimmed) === drawn ? { written: { element, via, name: property, text: trimmed } } : {};
    };

    /** Checks the winning declaration against the probe and the browser's own value, and finds where it is written. */
    const verify = (property: string, value: string, step: Step, won: Extract<Decision, { kind: "winner" }>, inherited: boolean): Outcome => {
      const match = won.match as Match;
      if (won.opaque) return { source: null, unclear: "shorthand" };
      const text = won.text.trim();
      if (/^(?:inherit|initial|unset|revert|revert-layer)$/i.test(text)) return { source: null, unclear: "keyword" };
      // The probe moved no token and this names one: one of the two is wrong, and it isn't the browser's.
      if ([...text.matchAll(/var\(\s*--([\w-]+)/g)].some(([, name]) => tokens.includes(name as string))) return { source: null, unclear: "token" };
      let resolved = text;
      if (text.includes("var(")) {
        const whole = /^var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)$/.exec(text);
        if (!whole) return { source: null, unclear: "custom-property" };
        resolved = getComputedStyle(step.element, step.pseudo ?? null).getPropertyValue(whole[1] as string).trim() || (whole[2] ?? "").trim();
        if (resolved === "") return { source: null, unclear: "custom-property" };
      }
      const written = compute(property, resolved);
      if (written === undefined || written !== compute(property, value)) return { source: null, unclear: "value" };
      const where = index?.locate(match.entry, [property, ...shorthandsOf(property)]) ?? null;
      return {
        source: { selector: unforced(match.selector), written: text, layer: layerName(match.entry), important: won.key.important, inherited, file: where?.file ?? null, line: where?.line ?? null },
        unclear: null,
      };
    };

    /** The tokens of the property's family whose value is this one. */
    const equalsOf = (property: string, value: string): string[] => {
      const family = familyOf(property);
      const wanted = family && compute(property, value);
      if (!family || wanted === undefined) return [];
      const style = getComputedStyle(element, pseudo ?? null);
      return tokens.filter((name) => {
        if (family !== "any" && !family.some((prefix) => name.startsWith(prefix))) return false;
        const held = style.getPropertyValue(`--${name}`).trim();
        return held !== "" && compute(property, held) === wanted;
      });
    };

    return literals.map(({ property, value }): Explained => ({ property, value, equals: equalsOf(property, value), ...explainOne(property, value) }));
  });
}
