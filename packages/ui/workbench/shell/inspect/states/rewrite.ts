// Forced states (the inspect plan's tickets 10, point 5, and 12's T5): a state the reader holds a
// part in to look at it, Hover, Focus ring or Active, by Storybook's pseudo-states approach. The
// browser can't be made to match `:hover` on an element the pointer isn't over, so the board's
// surface draws, while a state is forced, from a workbench-only copy of its stylesheet in which each
// of those pseudo-classes also matches an attribute: `:hover` is `:is(:hover, [data-wb-hover])`.
// The attribute goes on the picked part (`apply.ts`), and the part draws as the state draws it.
//
// The copy is the whole sheet, every rule in its place, in its layer and under its conditions, each
// pseudo-class rewritten where it is written: so a rule after it still wins over it as it did, a
// `:not(:hover)` stops matching as the state is forced, and a real hover still matches. `:is()`
// takes its most specific argument's specificity, a pseudo-class's or an attribute's, both
// (0, 1, 0): the cascade is unchanged. A selector the browser won't take rewritten (inside a
// pseudo-element's argument, say) is kept as it was.
//
// A state forces what a reader's input would match: a hover, the part and every part round it; a
// keyboard's focus, `:focus` and `:focus-visible` on the part, `:focus-within` on it and round it;
// a press, `:active` on the part and round it.
//
// Never shipped, nothing from Loupe. A view setting, never a tweak: never copied out.

import { listOf } from "../lists.js";

/** A state the reader can hold a part in. */
export type ForcedState = "hover" | "focus" | "active";

/** The states, in the State section's order, with the words its toggles say. */
export const FORCED_STATES: readonly { state: ForcedState; words: string }[] = [
  { state: "hover", words: "Hover" },
  { state: "focus", words: "Focus ring" },
  { state: "active", words: "Active" },
];

/** One pseudo-class a state forces: the attribute it is rewritten to, and whether it spreads from the part to the parts round it. */
type Pseudo = { pseudo: string; state: ForcedState; attribute: string; spreads: boolean };

/** Every pseudo-class rewritten, longest first, so `:focus` never takes `:focus-visible`'s place. */
export const PSEUDOS: readonly Pseudo[] = [
  { pseudo: "focus-visible", state: "focus", attribute: "data-wb-focus-visible", spreads: false },
  { pseudo: "focus-within", state: "focus", attribute: "data-wb-focus-within", spreads: true },
  { pseudo: "focus", state: "focus", attribute: "data-wb-focus", spreads: false },
  { pseudo: "hover", state: "hover", attribute: "data-wb-hover", spreads: true },
  { pseudo: "active", state: "active", attribute: "data-wb-active", spreads: true },
];

const PSEUDO = /:(focus-visible|focus-within|focus|hover|active)(?![\w-])/g;

/**
 * A selector with each forced pseudo-class rewritten: `button:hover` is `button:is(:hover,
 * [data-wb-hover])`. Strings and attribute selectors are left as they are, and `::` is a
 * pseudo-element's, never a pseudo-class's.
 */
export function forcedSelector(selector: string): string {
  let out = "";
  let at = 0;
  let quote = "";
  let brackets = 0;
  while (at < selector.length) {
    const char = selector[at] as string;
    if (quote) {
      out += char;
      if (char === "\\") out += selector[++at] ?? "";
      else if (char === quote) quote = "";
      at++;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === "[") brackets++;
    else if (char === "]") brackets--;
    else if (char === ":" && brackets === 0 && selector[at - 1] !== ":" && selector[at + 1] !== ":") {
      PSEUDO.lastIndex = at;
      const match = PSEUDO.exec(selector);
      if (match?.index === at) {
        const found = PSEUDOS.find(({ pseudo }) => pseudo === match[1]) as Pseudo;
        out += `:is(${match[0]}, [${found.attribute}])`;
        at += match[0].length;
        continue;
      }
    }
    out += char;
    at++;
  }
  return out;
}

/** What the browser writes for a rewritten pseudo-class, its spacing and quoting aside. */
const REWRITTEN = /:is\(\s*:(focus-visible|focus-within|focus|hover|active)\s*,\s*\[\s*data-wb-[\w-]+\s*\]\s*\)/g;

/**
 * Text written from the forced copy, as it was before: `:is(:hover, [data-wb-hover])` is `:hover`
 * again. The explain layer finds a rule's file by its text, and names its selector, by it.
 */
export const unforced = (text: string): string => text.replace(REWRITTEN, ":$1");

/**
 * Whether the browser takes `selector`, a list or one; true where it can't say (no `CSS.supports`).
 * `selector()` takes one selector, never a list: each of the list's is asked about.
 */
function takes(selector: string): boolean {
  try {
    return typeof CSS === "undefined" || typeof CSS.supports !== "function" || listOf(selector).every((one) => CSS.supports(`selector(${one})`));
  } catch {
    return false;
  }
}

/** A grouping rule's own prelude as written, without its body: `@media (hover: hover)`, `@layer primitives`. */
const preludeOf = (rule: CSSRule) => rule.cssText.slice(0, rule.cssText.indexOf("{")).trim();

/** A list of rules as text, each forced pseudo-class rewritten, every other rule as it is. */
function textOf(rules: CSSRuleList): string {
  const out: string[] = [];
  for (const rule of rules) {
    if (rule instanceof CSSStyleRule) {
      const rewritten = forcedSelector(rule.selectorText);
      const selector = rewritten !== rule.selectorText && takes(rewritten) ? rewritten : rule.selectorText;
      // A rule as the browser wrote it, unless its selector or a rule nested in it changes.
      const nested = rule.cssRules?.length ? textOf(rule.cssRules) : "";
      out.push(selector === rule.selectorText && !nested.includes("data-wb-") ? rule.cssText : `${selector} { ${rule.style.cssText} ${nested} }`);
    } else if (typeof CSSGroupingRule !== "undefined" && rule instanceof CSSGroupingRule && rule.cssText.includes("{")) {
      out.push(`${preludeOf(rule)} { ${textOf(rule.cssRules)} }`);
    } else {
      out.push(rule.cssText);
    }
  }
  return out.join("\n");
}

/**
 * The forced copy of `sheet`, made in the document `view` draws: every rule in its place, each
 * forced pseudo-class rewritten. Made again each time it is asked for, so a stylesheet changed in
 * place (the workbench's own `.css` edited) is copied as it is now.
 */
export function forcedSheet(sheet: CSSStyleSheet, view: Window & typeof globalThis): CSSStyleSheet {
  const copy = new view.CSSStyleSheet();
  copy.replaceSync(textOf(sheet.cssRules));
  return copy;
}

/**
 * Draws `root` from the forced copies of its adopted sheets, each in its sheet's place, and gives
 * back what puts its own sheets back: a sheet adopted since (a new stylesheet) is left where it is.
 * Nothing where the root adopts none (jsdom draws a `<style>`, and no cascade to force).
 */
export function forceSheets(root: ShadowRoot): () => void {
  const view = root.ownerDocument.defaultView as (Window & typeof globalThis) | null;
  if (!view?.CSSStyleSheet || !("adoptedStyleSheets" in root) || root.adoptedStyleSheets.length === 0) return () => {};
  const originals = new Map<CSSStyleSheet, CSSStyleSheet>();
  try {
    root.adoptedStyleSheets = root.adoptedStyleSheets.map((sheet) => {
      const copy = forcedSheet(sheet, view);
      originals.set(copy, sheet);
      return copy;
    });
  } catch {
    return () => {};
  }
  return () => {
    root.adoptedStyleSheets = root.adoptedStyleSheets.map((sheet) => originals.get(sheet) ?? sheet);
  };
}
