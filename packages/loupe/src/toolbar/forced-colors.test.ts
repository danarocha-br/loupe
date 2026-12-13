// What forced colours (Windows High Contrast) keep of the toolbar, family by family (accessibility
// review 2026-11-23). They drop backgrounds and box-shadows and redraw borders,
// outlines, text, fill and stroke in system colours, so each family says what it draws in
// them. A family's row moves with the primitive or pattern that draws it.

import { describe, expect, it } from "vitest";
import { STYLESHEET as CSS } from "./surface/index.js";

interface Rule {
  selector: string;
  body: string;
}

/** Every rule as selector and body, at any depth of `@media` and `@layer`. */
function rules(css: string): Rule[] {
  const found: Rule[] = [];
  for (const match of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}@;]+)\{([^{}]*)\}/g)) {
    found.push({ selector: (match[1] as string).trim(), body: match[2] as string });
  }
  return found;
}

const QUERY = "@media (forced-colors: active)";

/** The stylesheet split in two: the rules inside its `@media (forced-colors: active)` blocks, and the CSS outside them. */
function splitForced(css: string): { forced: Rule[]; outside: string } {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const forced: Rule[] = [];
  let outside = "";
  let from = 0;
  for (let at = plain.indexOf(QUERY); at !== -1; at = plain.indexOf(QUERY, from)) {
    // The block runs to the brace that closes the one after the query.
    const open = plain.indexOf("{", at);
    let depth = 0;
    let end = open;
    for (let i = open; i < plain.length; i++) {
      if (plain[i] === "{") depth++;
      if (plain[i] === "}" && --depth === 0) {
        end = i;
        break;
      }
    }
    forced.push(...rules(plain.slice(open + 1, end)));
    outside += plain.slice(from, at);
    from = end + 1;
  }
  return { forced, outside: outside + plain.slice(from) };
}

const all = rules(CSS);
const { forced, outside } = splitForced(CSS);
/** The rules that hold whether or not forced colours are on. */
const always = rules(outside);

/**
 * What a family draws in forced colours: a selector (one of a rule's list is enough) and what
 * its body holds. `forced` rules sit in a `@media (forced-colors: active)` block; `always`
 * rules hold in every mode, a border or an outline that forced colours redraw.
 */
interface Draws {
  selector: string;
  body: RegExp;
  in: "forced" | "always";
}

const FILL = /forced-color-adjust: none;[^}]*background: Highlight;[^}]*color: HighlightText/;

/**
 * The families, over today's rules. `chosen` … `idle and left-out rows` are the redesign's
 * families; the rest are today's rules no family covers yet, and each joins one when the
 * primitive or pattern that draws it moves.
 */
const FAMILIES: Record<string, { what: string; draws: Draws[] }> = {
  chosen: {
    what: "the chosen chip, a pressed toggle, a ticked box, a switch on: Highlight fill, HighlightText on it (its thumb)",
    draws: [
      { selector: '[data-variant="chips"] [data-chip][data-checked]', body: FILL, in: "forced" },
      { selector: '[data-variant="chips"] [data-chip][data-checked][data-default]::after', body: /background: HighlightText/, in: "forced" },
      { selector: "[data-toggle][data-variant][data-pressed]:not([data-unmarked])", body: FILL, in: "forced" },
      // The `changed` toggle's lock, in the pressed fill's text.
      { selector: "[data-toggle][data-tone][data-pressed]:not([data-unmarked]) > [data-icon]:first-child", body: /color: inherit/, in: "forced" },
      { selector: "[data-checkbox-box][data-checked]", body: /forced-color-adjust: none;[^}]*background: Highlight;[^}]*color: HighlightText/, in: "forced" },
      { selector: "[data-checkbox-box][data-indeterminate]", body: /forced-color-adjust: none;[^}]*background: Highlight;[^}]*color: HighlightText/, in: "forced" },
      { selector: "[data-switch][data-checked]", body: /background: Highlight/, in: "forced" },
      { selector: "[data-switch-thumb][data-checked]", body: /background: HighlightText/, in: "forced" },
    ],
  },
  focus: {
    what: "every focus ring: a `focus` outline, which forced colours redraw; Highlight where a part sets its own",
    draws: [
      { selector: ":focus-visible", body: /outline: 2px solid var\(--focus\)/, in: "always" },
      { selector: "[data-chip]:focus-visible", body: /outline: 2px solid var\(--focus\)/, in: "always" },
      { selector: '[data-variant="chips"] [data-chip][data-chip]:focus-visible', body: /outline: 2px solid Highlight/, in: "forced" },
      { selector: '[data-variant="bare"] [data-chip][data-chip]:focus-visible', body: /outline: 2px solid Highlight/, in: "forced" },
      { selector: "[data-field-control]:focus-visible", body: /outline-color: Highlight/, in: "forced" },
      { selector: "[data-launcher]:focus-visible", body: /outline-color: Highlight/, in: "forced" },
    ],
  },
  "stroke, on controls": {
    what: "a chip's ring, dotted for one on some Instances, a field's edge, the switch's track and its thumb off",
    draws: [
      { selector: '[data-variant="chips"] [data-chip]', body: /border: 1px solid ButtonText/, in: "forced" },
      { selector: '[data-variant="chips"] [data-chip][data-mixed]:not([data-checked])', body: /border: 1px dotted ButtonText/, in: "forced" },
      { selector: '[data-variant="field"] [data-field-control]', body: /border: 1px solid CanvasText/, in: "forced" },
      { selector: "[data-switch]", body: /forced-color-adjust: none;[^}]*background: Canvas;[^}]*box-shadow: inset 0 0 0 2px ButtonText/, in: "forced" },
      { selector: "[data-switch-thumb]", body: /forced-color-adjust: none;[^}]*background: ButtonText/, in: "forced" },
    ],
  },
  "stroke, on marks": {
    what: "the empty reach dot: CanvasText; a current ring keeps the colour it is given; the app's value: a dashed chip ring, apart from a plain one",
    draws: [
      { selector: '[data-dot="off"]', body: /border: [\d.]+px solid/, in: "always" },
      { selector: '[data-dot="current-ring"]', body: /border: [\d.]+px solid currentColor/, in: "always" },
      { selector: '[data-variant="chips"] [data-chip][data-app-value]:not([data-checked])', body: /border: 1px dashed ButtonText/, in: "forced" },
    ],
  },
  "changed, error and ok marks": {
    what: "changed and failure marks, dots and glyphs: CanvasText; the words carry the meaning",
    draws: [
      ...["error", "changed", "current"].map((tone): Draws => ({ selector: `[data-dot="${tone}"]`, body: /forced-color-adjust: none;[^}]*background: CanvasText/, in: "forced" })),
      { selector: '[data-variant="chips"] [data-chip][data-default]::after', body: /forced-color-adjust: none;[^}]*background: CanvasText/, in: "forced" },
      { selector: "[data-prop][data-overridden] [data-row-name]::after", body: /forced-color-adjust: none;[^}]*background: CanvasText/, in: "forced" },
      { selector: '[data-legend-mark="shown"]', body: /color: CanvasText/, in: "forced" },
      { selector: '[data-legend-mark="default"]', body: /forced-color-adjust: none;[^}]*background: CanvasText/, in: "forced" },
    ],
  },
  swatches: {
    what: "a swatch keeps its variant's shape: filled, a dashed border, a solid border, half filled, all in currentColor, which is CanvasText",
    draws: [
      // The header's capsule colours its swatch with its component's hue, so it says CanvasText again.
      { selector: "[data-header-capsule] [data-swatch]", body: /(^|;)\s*color: CanvasText/, in: "forced" },
      { selector: '[data-swatch="fill"]', body: /background: currentColor/, in: "always" },
      { selector: '[data-swatch="dashed"]', body: /border: [\d.]+px dashed currentColor/, in: "always" },
      { selector: '[data-swatch="outline"]', body: /border: [\d.]+px solid currentColor/, in: "always" },
      { selector: '[data-swatch="half"]', body: /border: [\d.]+px solid currentColor;[^}]*linear-gradient\(to right, currentColor 50%, transparent 50%\)/, in: "always" },
      ...['[data-swatch="fill"]', '[data-swatch="half"]'].map((selector): Draws => ({ selector, body: /forced-color-adjust: none;[^}]*color: CanvasText/, in: "forced" })),
      // The list's row colours its swatch with its component's hue, so it says CanvasText again.
      { selector: "[data-group-row] [data-collapsible-trigger] > [data-swatch]", body: /color: CanvasText/, in: "forced" },
    ],
  },
  "bare chips": {
    what: "a select tool or a start tile, drawn by its caller: the checked one keeps a ButtonText outline inside its edge once its fill goes, Highlight while armed",
    draws: [
      { selector: '[data-variant="bare"] [data-chip][data-checked]', body: /outline: 2px solid ButtonText;[^}]*outline-offset: -2px/, in: "forced" },
      { selector: '[data-variant="bare"] [data-chip][data-armed]', body: /outline-color: Highlight/, in: "forced" },
    ],
  },
  "inverse slabs": {
    what: "a change's badge and the bars: Canvas, their words CanvasText, and a transparent border forced colours draw round them; a disabled badge, GrayText",
    draws: [
      { selector: "[data-badge]", body: /border: 1px solid transparent/, in: "always" },
      { selector: "[data-badge]", body: /background: Canvas;[^}]*color: CanvasText;[^}]*border: 1px solid transparent/, in: "forced" },
      { selector: "[data-badge][data-disabled]", body: /border-color: GrayText;[^}]*color: GrayText/, in: "forced" },
      { selector: "[data-bar]", body: /border: 1px solid transparent/, in: "always" },
      { selector: "[data-bar]", body: /background: Canvas;[^}]*color: CanvasText;[^}]*border: 1px solid transparent/, in: "forced" },
      { selector: "[data-bar-detail]", body: /color: CanvasText/, in: "forced" },
    ],
  },
  "idle and left-out rows": {
    what: "the idle ring of a held Override, a left-out Instance in the scope's list, a left-out or hovered Instance on the page: GrayText, or a border they keep",
    draws: [
      { selector: '[data-dot="idle"]', body: /border: [\d.]+px solid/, in: "always" },
      { selector: '[data-ring="out"]', body: /border-color: GrayText/, in: "forced" },
      { selector: '[data-ring="hover"]', body: /border-color: GrayText/, in: "forced" },
      { selector: "[data-scope-who][data-out]", body: /color: GrayText/, in: "forced" },
      { selector: "[data-scope-out]", body: /color: GrayText/, in: "forced" },
      { selector: "[data-scope-chip][data-out]", body: /color: GrayText/, in: "forced" },
      { selector: "[data-scope-chip]", body: /border-color: ButtonText/, in: "forced" },
    ],
  },
  "tags and keys": {
    what: "a tag's pill and a key's box: an outline, drawn once the fill goes",
    draws: [
      { selector: "[data-tag-variant]", body: /outline: 1px solid transparent/, in: "always" },
      { selector: "[data-kbd]", body: /outline: 1px solid transparent/, in: "always" },
    ],
  },
  buttons: {
    what: "a button with a fill or a ring (every variant but the tool): a ButtonText border, once they go",
    draws: ["primary", "secondary", "soft", "select"].map(
      (variant): Draws => ({ selector: `[data-button][data-variant="${variant}"]`, body: /border: 1px solid ButtonText/, in: "forced" }),
    ),
  },
  surfaces: {
    what: "the sheet, the header's capsules, footer, popover and the page's tags: a transparent border forced colours draw; a card, the status strip among them, a transparent outline",
    draws: [
      ...["[data-sheet]", "[data-header-capsule]", "[data-footer]", "[data-popover]", "[data-ring-label]", "[data-pick-tag]"].map(
        (selector): Draws => ({ selector, body: /border: 1px solid transparent/, in: "forced" }),
      ),
      { selector: "[data-card]", body: /outline: 1px solid transparent/, in: "always" },
    ],
  },
  "start tiles": {
    what: "a start tile's edge, a transparent border forced colours draw; the mode's twice as thick in ButtonText, the armed one's in Highlight",
    draws: [
      { selector: "[data-start-tool]::after", body: /border: 1px solid transparent/, in: "always" },
      { selector: "[data-start-tool][data-checked]::after", body: /forced-color-adjust: none;[^}]*border-width: 2px;[^}]*border-color: ButtonText/, in: "forced" },
      { selector: "[data-start-tool][data-armed]::after", body: /forced-color-adjust: none;[^}]*border-width: 2px;[^}]*border-color: Highlight/, in: "forced" },
    ],
  },
  "select tools": {
    what: "the header's select tools, as the start's tiles: a transparent border forced colours draw; the mode's twice as thick in ButtonText, the armed one's in Highlight",
    draws: [
      { selector: "[data-select-tool]::after", body: /border: 1px solid transparent/, in: "always" },
      { selector: "[data-select-tool][data-checked]::after", body: /forced-color-adjust: none;[^}]*border-width: 2px;[^}]*border-color: ButtonText/, in: "forced" },
      { selector: "[data-select-tool][data-armed]::after", body: /forced-color-adjust: none;[^}]*border-width: 2px;[^}]*border-color: Highlight/, in: "forced" },
    ],
  },
  "tree elbows": {
    what: "the Inside tree's elbows: two borders, which forced colours keep and redraw",
    draws: [
      { selector: "[data-identity-inside] li:not(:first-child)::before", body: /border-inline-start: 1px solid var\(--tree\);[^}]*border-block-end: 1px solid var\(--tree\)/, in: "always" },
    ],
  },
  "the page map": {
    what: "the map's card, a transparent outline forced colours draw; each block a CanvasText border, a lit one filled and bordered Highlight, with no ring of its own, its focus ring Highlight too",
    draws: [
      { selector: "[data-page-map]", body: /outline: 1px solid transparent/, in: "always" },
      { selector: "[data-map-block]", body: /border: 1px solid CanvasText/, in: "forced" },
      { selector: "[data-map-block][data-lit]", body: /forced-color-adjust: none;[^}]*border-color: Highlight;[^}]*background: Highlight;[^}]*box-shadow: none/, in: "forced" },
      { selector: "[data-map-block][data-lit]:focus-visible", body: /outline-color: Highlight/, in: "forced" },
    ],
  },
  "the dotted marks": {
    what: "a left-out or hovered Instance's outline on the page: GrayText, so the dots stay apart from the members' dashes",
    draws: ['[data-ring="out"]', '[data-ring="hover"]'].map((selector): Draws => ({ selector, body: /border-color: GrayText/, in: "forced" })),
  },
  "the peek": {
    what: "the glass: forced colours would make it opaque, so the sheet fades as it did, with no ghost and no hint",
    draws: [
      { selector: "[data-sheet][data-peek]", body: /opacity: 0\.08/, in: "forced" },
      { selector: "[data-peek-ghost]", body: /display: none/, in: "forced" },
      { selector: "[data-peek-hint]", body: /display: none/, in: "forced" },
    ],
  },
  handle: {
    what: "the collapsed pill: ButtonFace on ButtonText, with no lift",
    draws: [
      { selector: "[data-launcher]", body: /forced-color-adjust: none;[^}]*color: ButtonFace/, in: "forced" },
      { selector: "[data-launcher]::after", body: /box-shadow: none/, in: "forced" },
      { selector: "[data-launcher-goo] rect", body: /fill: ButtonText/, in: "forced" },
    ],
  },
};

/** A rule names `selector` when it is the rule's selector or one of its list. */
const named = (rule: Rule, selector: string) => rule.selector.split(",").some((one) => one.trim() === selector);

describe("the families under forced colours", () => {
  it.each(Object.entries(FAMILIES))("draws %s as it should", (_, { what, draws }) => {
    const missing = draws.filter(({ selector, body, in: where }) => !(where === "forced" ? forced : always).some((rule) => named(rule, selector) && body.test(rule.body)));
    expect(missing.map(({ selector, body }) => `${selector} ${body}`), what).toEqual([]);
  });
});

describe("focus under forced colours", () => {
  it("keeps an outline forced colours draw on every field that trades its outline for a ring", () => {
    // Every text field is Field's (ui/field): it drops the outline once, and each variant draws its own ring.
    const fields = all.filter((rule) => /outline: none/.test(rule.body) && /(input|textarea|\.text|\[data-field-control\])\s*$/.test(rule.selector));
    expect(fields.map((rule) => rule.selector)).toEqual(["[data-field-control]"]);
    for (const variant of ["field", "well"]) {
      const selector = `[data-variant="${variant}"] [data-field-control]`;
      const focus = all.find((rule) => rule.selector === `${selector}:focus` || rule.selector === `${selector}:focus-visible`);
      expect(focus?.body, variant).toMatch(/box-shadow:/);
      expect(focus?.body, variant).toMatch(/outline: 2px solid transparent/);
    }
  });

  it("hides no focus outright: a rule for focus that drops the ring keeps an outline forced colours draw", () => {
    const hidden = all.filter((rule) => /:focus(-visible)?$/.test(rule.selector) && /outline: none/.test(rule.body));
    expect(hidden.map((rule) => rule.selector)).toEqual([]);
    // The view's heading, On this page's in the list, draws the ground's ring, as every heading focus lands on does:
    // forced colours draw its outline.
    expect(all.filter((rule) => /(h2|\[data-view-heading\]|\[data-on-this-page\][^,]*):focus/.test(rule.selector))).toEqual([]);
    expect(all.find((rule) => rule.selector === ":focus-visible")?.body).toMatch(/outline: 2px solid/);
  });
});

describe("marks under forced colours (Dot, Swatch, Badge, Tag, Kbd)", () => {
  const of = (attribute: string) => all.filter((rule) => rule.selector.includes(attribute));

  it("draws no mark with a box-shadow, which forced colours drop", () => {
    for (const element of ["[data-dot", "[data-swatch", "[data-badge", "[data-tag-variant]", "[data-kbd]"]) expect(of(element).filter((rule) => /box-shadow/.test(rule.body)), element).toEqual([]);
  });

  it("leaves none of the views' old dot, tag or key classes, nor a delta's, behind", () => {
    const old = all.filter((rule) => /(^|[\s,])(\.dot|\.tag|\.key|\.delta|kbd)\b(?![-\w])/.test(rule.selector));
    expect(old.map((rule) => rule.selector)).toEqual([]);
  });
});
