// @vitest-environment jsdom
// Row, by role, inside a real shadow root (ADR 0003): a line read in order, name then
// value, meta, then action, its glyph hidden in a column of its own, a list item in a list,
// and the line's controls reached by their own roles.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Button } from "../button/button.js";
import { Card } from "../card/card.js";
import { Switch } from "../switch/switch.js";
import { Tag } from "../tag/tag.js";
import { Row, RowAction, RowLine, type RowVariant, RowMeta, RowName, RowValue } from "./row.js";
import CSS from "./row.css?inline";

afterEach(cleanup);

const VARIANTS: RowVariant[] = ["inset", "ruled", "pair", "item"];

const Glyph = () => (
  <svg width="18" height="18" viewBox="0 0 18 18">
    <circle cx="9" cy="9" r="6" />
  </svg>
);

describe("Row", () => {
  it("reads its line in order, name, what qualifies it, value, meta, action, with its glyph hidden", () => {
    const screen = renderInSurface(
      <Row glyph={<Glyph />} data-testid="row">
        <RowLine>
          <RowName title="Variant">variant</RowName>
          <Tag>State prop</Tag>
          <RowValue>"ghost"</RowValue>
          <RowMeta title="Set in code">Same on all 4</RowMeta>
          <RowAction>
            <Button>Reset</Button>
          </RowAction>
        </RowLine>
        <p>Under the line</p>
      </Row>,
    );
    const row = screen.getByTestId("row");
    expect([row.tagName, row.getAttribute("role"), row.getAttribute("data-row"), row.hasAttribute("data-glyphed")]).toEqual(["DIV", null, "inset", true]);
    // The glyph is the row's first child, hidden: a screen reader reads the words alone.
    const glyph = row.firstElementChild as HTMLElement;
    expect([glyph.hasAttribute("data-row-glyph"), glyph.getAttribute("aria-hidden")]).toEqual([true, "true"]);
    expect(row.textContent).toBe('variantState prop"ghost"Same on all 4ResetUnder the line');
    expect(screen.getByTitle("Variant").textContent).toBe("variant");
    expect(screen.getByTitle("Set in code").hasAttribute("data-row-meta")).toBe(true);
    expect(screen.getByRole("button", { name: "Reset" }).closest("[data-row-action]")).not.toBeNull();
  });

  it("is a list item in a list, and has no glyph column without a glyph", () => {
    const screen = renderInSurface(
      <ul aria-label="Changed modules">
        <Row as="li" variant="ruled">
          <RowLine>
            <span>Button, Card</span>
            <RowMeta title="components/button.tsx">components/button.tsx</RowMeta>
          </RowLine>
        </Row>
      </ul>,
    );
    const item = screen.getByRole("listitem");
    expect([item.getAttribute("data-row"), item.hasAttribute("data-glyphed"), item.querySelector("[data-row-glyph]")]).toEqual(["ruled", false, null]);
    expect(screen.getByTitle("components/button.tsx").textContent).toBe("components/button.tsx");
  });

  it("leaves its action's keys to the action: a switch at the line's end turns from the keyboard", async () => {
    const onCheckedChange = vi.fn();
    const screen = renderInSurface(
      <Row glyph={<Glyph />}>
        <RowLine>
          <RowName>open</RowName>
          <RowAction>
            <Switch label="open" checked={false} onCheckedChange={onCheckedChange} />
          </RowAction>
        </RowLine>
      </Row>,
    );
    const user = userEvent.setup({ document });
    const toggle = screen.getByRole("switch", { name: "open" });
    toggle.focus();
    expect(screen.shadow.activeElement).toBe(toggle);
    await user.keyboard(" ");
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it("takes a role from the view when it is more than a line", () => {
    const screen = renderInSurface(
      <Row glyph={<Glyph />} role="note">
        <h3>Rendered on the server</h3>
        <p>Its props can't change here.</p>
      </Row>,
    );
    expect(screen.getByRole("note").textContent).toBe("Rendered on the server" + "Its props can't change here.");
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Rendered on the server");
  });

  it("runs as the list items of a list card, each its words in order", () => {
    const screen = renderInSurface(
      <Card variant="list">
        <ul aria-label="Seen, not mounted">
          {["Dialog", "Tooltip"].map((name) => (
            <Row key={name} as="li" variant="item">
              {name}
              <span>Open it on the page to inspect it.</span>
            </Row>
          ))}
        </ul>
      </Card>,
    );
    const items = within(screen.getByRole("list", { name: "Seen, not mounted" })).getAllByRole("listitem");
    expect(items.map((item) => [item.getAttribute("data-row"), item.textContent])).toEqual([
      ["item", "Dialog" + "Open it on the page to inspect it."],
      ["item", "Tooltip" + "Open it on the page to inspect it."],
    ]);
  });

  it("draws its variant through an attribute and passes class and data-* through", () => {
    const screen = renderInSurface(
      <>
        {VARIANTS.map((variant) => (
          <Row key={variant} variant={variant} className={`${variant}-row`} data-testid={variant}>
            <RowLine>
              <RowName>{variant}</RowName>
              <RowValue>value</RowValue>
            </RowLine>
          </Row>
        ))}
      </>,
    );
    for (const variant of VARIANTS) {
      const row = screen.getByTestId(variant);
      expect([row.getAttribute("data-row"), row.className]).toEqual([variant, `${variant}-row`]);
    }
  });

  it("passes axe in every variant, with and without a glyph", async () => {
    const screen = renderInSurface(
      <ul aria-label="Props">
        {VARIANTS.map((variant) => (
          <Row key={variant} as="li" variant={variant} glyph={variant === "inset" ? <Glyph /> : undefined}>
            <RowLine>
              <RowName>size</RowName>
              <RowValue>"md"</RowValue>
              <RowMeta>Same on all 4</RowMeta>
              <RowAction>
                <Switch label={`${variant} on`} checked onCheckedChange={() => {}} />
              </RowAction>
            </RowLine>
          </Row>
        ))}
      </ul>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Row's CSS", () => {
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, "");

  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states, not Loupe's classes or ARIA, and takes its type, space and colours from the tokens", () => {
    expect(body).not.toMatch(/(^|[\s>+~,(])\.[a-z]/im);
    expect(body).not.toMatch(/aria-|role=/);
    expect(body).not.toMatch(/font(-size)?: *\d|#[0-9a-f]{3,8}\b|rgba?\(|border-radius|letter-spacing: *-|(padding|gap)[a-z-]*: *[^;]*\b\d+px/i);
    for (const step of ["code-name", "mono", "mono-small"]) expect(body).toContain(`var(--font-${step})`);
    expect(body).not.toContain("letter-spacing");
    for (const variant of VARIANTS.filter((variant) => variant !== "inset")) expect(body).toContain(`[data-row="${variant}"]`);
  });

  it("runs an item edge to edge in a list card, its text 14px in, what is under its line 2px apart", () => {
    expect(body).toMatch(/\[data-row="item"\] \{ --row-gap: var\(--space-2xs\); padding: var\(--space-md\) var\(--space-2xl\); \}/);
  });

  it("keeps the glyph column a fixed 18px with a large gap, so the names line up across rows", () => {
    expect(body).toMatch(/:host \{ --row-glyph: 18px; \}/);
    expect(body).toMatch(/\[data-row\]\[data-glyphed\] \{[^}]*grid-template-columns: var\(--row-glyph\) minmax\(0, 1fr\); column-gap: var\(--space-lg\)/);
    expect(body).toMatch(/\[data-row-glyph\] \{[^}]*height: var\(--row-line\)/);
    expect(body).toMatch(/\[data-row-line\] \{[^}]*min-height: var\(--row-line\)/);
  });

  it("keeps a tool on the line to the line's height, wraps it a step under, and sets one that ends the line on the row's edge", () => {
    expect(body).toMatch(/\[data-row-line\] \[data-button\]\[data-variant="tool"\] \{ margin-block: calc\(\(var\(--row-line\) - var\(--height-md\)\) \/ 2\); \}/);
    expect(body).toMatch(/\[data-row-line\]:has\(\[data-button\]\[data-variant="tool"\]\) \{ row-gap: var\(--space-xs\); \}/);
    expect(body).toMatch(/\[data-row-line\] > \[data-button\]\[data-variant="tool"\]:not\(\[data-icon-only\]\):last-child \{ margin-right: calc\(-1 \* var\(--space-lg\)\); \}/);
    expect(body).toMatch(/\[data-row-line\] > :last-child:not\(\[data-row-action\]\) > \[data-button\]\[data-variant="tool"\]\[data-icon-only\]:last-child \{ margin-right:/);
  });

  it("sets a name in code-name mono that breaks anywhere, a value in ink mono and a meta faint and small", () => {
    expect(body).toMatch(/\[data-row-name\] \{[^}]*font: var\(--font-code-name\); overflow-wrap: anywhere/);
    expect(body).toMatch(/\[data-row-value\] \{[^}]*font: var\(--font-mono\); color: var\(--ink\)/);
    expect(body).toMatch(/\[data-row-meta\] \{[^}]*font: var\(--font-mono-small\); color: var\(--faint\)/);
  });

  it("sizes the value from its own width, so one that doesn't fit beside the name takes a line of its own", () => {
    expect(body).toMatch(/\[data-row-value\] \{[^}]*flex: 1 1 auto/);
  });

  it("keeps a pair's value to what the name's column leaves, so meta that doesn't fit wraps under rather than squeeze it", () => {
    expect(body).toMatch(/\[data-row="pair"\] \{[^}]*--row-name-column: max\(96px, 38%\)/);
    expect(body).toMatch(/\[data-row="pair"\] \[data-row-name\] \{ flex: 0 0 var\(--row-name-column\)/);
    expect(body).toMatch(/\[data-row="pair"\] \[data-row-line\] \{[^}]*column-gap: var\(--row-column-gap\)/);
    expect(body).toMatch(/\[data-row="pair"\] \[data-row-value\] \{ max-width: calc\(100% - var\(--row-name-column\) - var\(--row-column-gap\)\)/);
    // The line stays Row's wrapping flex line: a grid's `auto` meta column takes its text's whole width first.
    expect(body).not.toMatch(/\[data-row="pair"\] \[data-row-line\] \{[^}]*(display|flex-wrap)/);
  });

  it("draws its hairline as a border, which forced colours keep", () => {
    expect(body).toMatch(/\[data-row="ruled"\], \[data-row="pair"\], \[data-row="item"\] \{ border-top: 1px solid var\(--rule\); \}/);
    expect(body).not.toMatch(/box-shadow/);
  });
});
