// The explain layer (`index.ts`) on primitives, in Chromium: it walks the surface's real adopted
// sheet, whose cascade layers, `:host` and `@container` rules jsdom has none of. For a part's
// literals it names the winning rule, its file and its line, and the token the value equals; and
// where the walk and the probe disagree, or can't judge, it says nothing but "unclear". Its
// pattern half is `@loupe/patterns`' (`workbench/explain.browser.test.tsx`).
//
// The `.css` files are read as Vite serves them (`?raw`), as the Part panel will be given them. An
// expected line is read out of the file's own text, so an edit to a `.css` moves it too.

import { afterEach, describe, expect, it } from "vitest";
import { Button, Chip, ChipGroup, PointerIcon, Row, RowLine, RowName } from "../../../../src/index.js";
import { cleanup, type Rendered, renderInSurface } from "../../../../src/surface/render.fixture.js";
import { type Trace, trace } from "../trace.js";
import { cssSources, type Explained, explain } from "./index.js";

afterEach(cleanup);

const SOURCES = cssSources(import.meta.glob("../../../../src/**/*.css", { query: "?raw", import: "default", eager: true }) as Record<string, string>);

/** The line a `.css` file holds `needle` on, from 1. */
function lineOf(file: string, needle: string): number {
  const source = SOURCES.find((candidate) => candidate.file.endsWith(`/${file}`));
  if (!source) throw new Error(`No ${file} among the sources.`);
  const at = source.text.split("\n").findIndex((line) => line.includes(needle));
  if (at < 0) throw new Error(`${file} has no "${needle}".`);
  return at + 1;
}

/** One explained value, by property. */
function of(list: readonly Explained[], property: string): Explained {
  const found = list.find((value) => value.property === property);
  if (!found) throw new Error(`${property} wasn't explained (it is no literal).`);
  return found;
}

/** A part's literals explained, as a pick would. */
const explained = (part: Element, options: Parameters<typeof explain>[2] = {}) => explain(part, trace(part, options), { sources: SOURCES, ...options });

/** Adds a sheet of the test's own after the surface's: an app's rule, a `<style>` the page adds. */
function adopt(screen: Rendered, css: string): void {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  screen.shadow.adoptedStyleSheets = [...screen.shadow.adoptedStyleSheets, sheet];
}

describe("a literal's rule", () => {
  it("is named with its file, the line of its declaration, and the token its value equals", () => {
    const screen = renderInSurface(
      <ChipGroup label="Variant" value="a" onChoose={() => {}} variant="chips">
        <Chip value="a" isDefault>
          Primary
        </Chip>
      </ChipGroup>,
    );
    const chip = screen.shadow.querySelector("[data-chip]") as Element;
    // The default's dot: `border-radius: 2px` on `::after`, which is no token, though `radius-2xs` is 2px.
    const dot = of(explained(chip, { pseudo: "::after" }), "border-top-left-radius");
    expect(dot).toEqual({
      property: "border-top-left-radius",
      value: "2px",
      equals: ["radius-2xs"],
      unclear: null,
      source: {
        selector: '[data-variant="chips"] [data-chip][data-default]::after',
        written: "2px",
        layer: "primitives",
        important: false,
        inherited: false,
        file: "src/chip-group/chip-group.css",
        line: lineOf("chip-group.css", "border-radius: 2px"),
      },
    });
    // Its corners all come from the one declaration, and the width and height of 4px equal a space step, no token.
    expect(["top-right", "bottom-right", "bottom-left"].map((corner) => of(explained(chip, { pseudo: "::after" }), `border-${corner}-radius`).source?.line)).toEqual([dot.source?.line, dot.source?.line, dot.source?.line]);
    expect(of(explained(chip, { pseudo: "::after" }), "width").equals).toEqual(["space-xs"]);
  });

  it("is read out of a shorthand a var() keeps whole: padding 0 var(--space-lg) is 0 above and below", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    const top = of(explained(screen.getByRole("button")), "padding-top");
    expect(top.equals).toEqual([]);
    expect(top.source).toMatchObject({ selector: '[data-button][data-size="md"]', written: "0", layer: "primitives", file: "src/button/button.css", line: lineOf("button.css", "padding: 0 var(--space-lg)") });
  });

  it("is a rule of a state, not of the part at rest", () => {
    const screen = renderInSurface(<Button disabled>Keep</Button>);
    expect(of(explained(screen.getByRole("button")), "opacity").source).toMatchObject({ selector: "[data-button][data-disabled]", written: "0.45", file: "src/button/button.css", line: lineOf("button.css", "opacity: 0.45") });
  });

  it("is named in the ground's layer, with no file, where TypeScript wrote the rule", () => {
    // A bare button: Button gives its own edge's width (`--button-edge`), below.
    const screen = renderInSurface(<button type="button">Widen</button>);
    // `button { border: 0 }` is in `ground.ts`: a selector and a layer, and no file the sources hold.
    expect(of(explained(screen.getByRole("button")), "border-top-width")).toMatchObject({ unclear: null, source: { selector: "button", layer: "tokens", written: "0px", file: null, line: null } });
  });

  it("is read through a custom property's fallback where nothing sets it: Button's edge", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    const edge = of(explained(screen.getByRole("button")), "border-top-width");
    expect(edge.value).toBe("0px");
    expect(edge.source).toMatchObject({ selector: "[data-button]", written: "var(--button-edge, 0px)", layer: "primitives", file: "src/button/button.css", line: lineOf("button.css", "border-width: var(--button-edge, 0px)") });
  });

  it("is read through a local custom property, which equals a token and isn't it", () => {
    const screen = renderInSurface(
      <Row>
        <RowLine>
          <RowName>variant</RowName>
          <PointerIcon size={14} />
        </RowLine>
      </Row>,
    );
    // `min-height: var(--row-line)`, `--row-line: 20px`: the same as `height-sm`.
    const line = of(explained(screen.shadow.querySelector("[data-row-line]") as Element), "min-height");
    expect(line.equals).toEqual(["height-sm"]);
    expect(line.source).toMatchObject({ written: "var(--row-line)", file: "src/row/row.css" });
  });
});

describe("the cascade the walk follows", () => {
  const chipGroup = () =>
    renderInSurface(
      <ChipGroup label="Variant" value="a" onChoose={() => {}} variant="chips">
        <Chip value="a">Primary</Chip>
      </ChipGroup>,
    );

  it("lets an unlayered rule of the app win over a layered one of any specificity", () => {
    const screen = chipGroup();
    const chip = screen.shadow.querySelector("[data-chip]") as Element;
    expect(of(explained(chip), "min-width").source).toMatchObject({ layer: "primitives", written: "auto" });
    adopt(screen, "[data-chip] { min-width: 5px }");
    expect(of(explained(chip), "min-width")).toMatchObject({ value: "5px", unclear: null, source: { selector: "[data-chip]", layer: null, written: "5px", file: null, line: null } });
  });

  it("lets specificity decide before the order two rules of one layer appear in", () => {
    const screen = chipGroup();
    const chip = screen.shadow.querySelector("[data-chip]") as Element;
    // After the primitives' sheet, in its layer, but with nothing of its specificity.
    adopt(screen, "@layer primitives { :where([data-chip]) { min-width: 6px } }");
    expect(of(explained(chip), "min-width")).toMatchObject({ value: "auto", source: { selector: '[data-variant="chips"] [data-chip]', written: "auto" } });
  });

  it("takes a value from the nearest ancestor that sets it", () => {
    const screen = renderInSurface(
      <Row>
        <RowLine>
          <RowName>variant</RowName>
        </RowLine>
      </Row>,
    );
    adopt(screen, "[data-row] { letter-spacing: 3px }");
    // The line inherits the row's 3px: no rule of its own.
    const found = of(explained(screen.shadow.querySelector("[data-row-line]") as Element), "letter-spacing");
    expect(found.value).toBe("3px");
    expect(found).toMatchObject({ unclear: null, source: { selector: "[data-row]", written: "3px", inherited: true } });
  });
});

describe("where it says source unclear", () => {
  it("won't name a rule where the part's own style attribute wins", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    const button = screen.getByRole("button");
    button.style.paddingTop = "9px";
    // What its style writes, for the reading to look for in its component's source (`home.ts`).
    expect(of(explained(button), "padding-top")).toMatchObject({ value: "9px", source: null, unclear: "inline", written: { element: button, via: "style", name: "padding-top", text: "9px" } });
  });

  it("lets an important style attribute win over an important layered rule, and says it is the attribute's", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    const button = screen.getByRole("button");
    adopt(screen, "@layer primitives { [data-button] { padding-top: 5px !important } }");
    button.style.setProperty("padding-top", "9px", "important");
    expect(of(explained(button), "padding-top")).toMatchObject({ value: "9px", source: null, unclear: "inline" });
  });

  it("reads a rule written as :host(x) and a part inside, in the dark theme's too", () => {
    const screen = renderInSurface(<Button>Widen</Button>, { theme: "dark" });
    adopt(screen, '[data-button] { padding-top: 3px } :host([data-loupe-theme="dark"]) [data-button] { padding-top: 11px }');
    expect(of(explained(screen.getByRole("button")), "padding-top")).toMatchObject({ value: "11px", unclear: null, source: { selector: ':host([data-loupe-theme="dark"]) [data-button]', written: "11px" } });
  });

  it("won't name one a rule it can't evaluate could have won: the browser applied an @container's, the probe saw a literal", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    adopt(screen, ":host { display: block; container-type: inline-size } @container (min-width: 1px) { [data-button] { padding-top: 7px } }");
    const button = screen.getByRole("button");
    const found = of(explained(button), "padding-top");
    // The browser drew 7px, no token moves it, and the walk can see a rule that might say so, but not that it does.
    expect(found).toMatchObject({ value: "7px", source: null, unclear: "uncertain" });
  });

  it("won't name a rule whose value isn't the one drawn: the walk and the browser disagree", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    // 50% of the block round it, which the browser resolved to pixels and the walk reads as the page's own: no token moves it, and the two don't match.
    adopt(screen, "[data-button] { padding-top: 50% }");
    const found = of(explained(screen.getByRole("button")), "padding-top");
    expect(found.value).toMatch(/^\d+(?:\.\d+)?px$/);
    expect(found).toMatchObject({ source: null, unclear: "value" });
  });

  it("won't name a rule that writes a token where the probe found none", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    const button = screen.getByRole("button");
    const real = trace(button);
    // A probe that took a token's corner for a literal: the winning declaration is `var(--radius-md)`.
    const forged: Trace = { ...real, values: real.values.map((value) => (value.property === "border-top-left-radius" ? { ...value, tokens: [], formula: undefined, literal: true } : value)) };
    expect(of(explain(button, forged, { sources: SOURCES }), "border-top-left-radius")).toMatchObject({ value: "8px", source: null, unclear: "token" });
  });

  it("won't name one while an animation ran: the value may be a frame of it", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    const button = screen.getByRole("button");
    expect(of(explain(button, { ...trace(button), animating: true }, { sources: SOURCES }), "padding-top")).toMatchObject({ source: null, unclear: "animating" });
  });

  it("won't name the one written in a shorthand it can't divide", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    // A var() in an elliptical radius: the browser keeps the whole text and no longhand, and this divides no `/`.
    adopt(screen, "[data-button] { border-radius: 3px / var(--vertical, 5px) }");
    expect(of(explained(screen.getByRole("button")), "border-top-left-radius")).toMatchObject({ value: "3px 5px", source: null, unclear: "shorthand" });
  });

  it("says an SVG's attribute is the home of a stroke, and a value nothing sets is none", () => {
    const screen = renderInSurface(
      <Row>
        <RowLine>
          <RowName>variant</RowName>
          <PointerIcon size={14} />
        </RowLine>
      </Row>,
    );
    const shape = screen.shadow.querySelector("[data-icon] > *") as Element;
    // The `<svg>` it inherits from carries it: the reading looks for it in `icon.tsx` (`home.ts`).
    const svg = screen.shadow.querySelector("[data-icon]");
    expect(explain(shape, trace(shape, { properties: ["stroke-width"] }), { sources: SOURCES })).toMatchObject([
      { property: "stroke-width", value: "1.25px", source: null, unclear: "attribute", written: { element: svg, via: "attribute", name: "stroke-width", text: "1.25" } },
    ]);
    // On the `<svg>` itself, the part the parts tree names, alike; and now in a whole trace.
    expect(of(explained(svg as Element), "stroke-width")).toMatchObject({ value: "1.25px", unclear: "attribute", written: { element: svg, text: "1.25" } });
    const row = screen.shadow.querySelector("[data-row]") as Element;
    expect(of(explained(row), "opacity")).toMatchObject({ value: "1", source: null, unclear: "none" });
  });
});

describe("the files", () => {
  const button = () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    return screen.getByRole("button");
  };
  const text = (SOURCES.find((candidate) => candidate.file.endsWith("/button.css")) as { text: string }).text;

  it("name no file for a rule two of them hold, and the rule still", () => {
    const part = button();
    const found = of(explain(part, trace(part), { sources: [{ file: "a.css", text }, { file: "b.css", text }] }), "padding-top");
    expect(found).toMatchObject({ unclear: null, source: { selector: '[data-button][data-size="md"]', written: "0", file: null, line: null } });
  });

  it("leave out a file whose rules the browser reads differently from the scanner: no line of it is trusted", () => {
    const part = button();
    // A rule with a selector the browser drops: every line after it would be off by one rule.
    const broken = `[data-button]:not-a-pseudo(1) { color: red }\n${text}`;
    expect(of(explain(part, trace(part), { sources: [{ file: "broken.css", text: broken }] }), "padding-top").source).toMatchObject({ file: null, line: null });
    expect(of(explain(part, trace(part), { sources: [{ file: "button.css", text }] }), "padding-top").source).toMatchObject({ file: "button.css", line: lineOf("button.css", "padding: 0 var(--space-lg)") });
  });

  it("name no file for a rule the files no longer hold, as when one is edited after the page loaded", () => {
    const part = button();
    // The same rule, with the declaration the part's value comes from taken out: no line is another's.
    const changed = text.replace("padding: 0 var(--space-lg); ", "");
    expect(of(explain(part, trace(part), { sources: [{ file: "other.css", text: changed }] }), "padding-top").source).toMatchObject({ file: null, line: null });
  });
});

describe("what it leaves as it found it", () => {
  it("changes nothing: not the part, its host, the page, nor the sources' rules", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    const button = screen.getByRole("button");
    const before = { part: button.outerHTML, host: screen.host.outerHTML, page: document.body.children.length, sheets: screen.shadow.adoptedStyleSheets.length };
    const result = trace(button);
    explain(button, result, { sources: SOURCES });
    expect({ part: button.outerHTML, host: screen.host.outerHTML, page: document.body.children.length, sheets: screen.shadow.adoptedStyleSheets.length }).toEqual(before);
  });

  it("explains nothing for a part with no literals, and knows no file without the sources", () => {
    const screen = renderInSurface(<Button>Widen</Button>);
    const button = screen.getByRole("button");
    expect(explain(button, { values: [], tokens: {}, animating: false })).toEqual([]);
    const found = of(explain(button, trace(button)), "padding-top");
    expect(found).toMatchObject({ unclear: null, source: { selector: '[data-button][data-size="md"]', file: null, line: null } });
  });
});
