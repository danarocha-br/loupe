// @vitest-environment jsdom
// Tag, by role, inside a real shadow root (ADR 0003): words on a slab, read where they
// stand, drawn by their variant's attribute, keeping their slab under forced colours; with a
// mark before them, a status chip whose mark is never read.

import { afterEach, describe, expect, it } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { CheckIcon, WarningIcon } from "../icon/icon.js";
import { Tag, type TagVariant } from "./tag.js";
import CSS from "./tag.css?inline";

afterEach(cleanup);

const VARIANTS: TagVariant[] = ["plain", "ok", "idle", "dashed", "empty"];

describe("Tag", () => {
  it("is its words, read in place in the row it qualifies", () => {
    const screen = renderInSurface(
      <ul aria-label="Props">
        <li>
          open <Tag>State prop</Tag>
        </li>
      </ul>,
    );
    expect(screen.getByRole("listitem").textContent).toBe("open State prop");
    const tag = screen.getByText("State prop");
    expect([tag.tagName, tag.getAttribute("role"), tag.getAttribute("data-tag-variant")]).toEqual(["SPAN", null, "plain"]);
    expect(tag.tabIndex).toBe(-1);
    // No mark: a tag, not a status chip.
    expect(tag.hasAttribute("data-tag-icon")).toBe(false);
  });

  it("with a mark is a status chip: the mark leads, hidden, and only the words are read", async () => {
    // Each chip in a heading, whose name is computed from what it holds: what a reader hears.
    const screen = renderInSurface(
      <>
        <h3>
          <Tag variant="ok" icon={<CheckIcon size={12} />}>
            Supported
          </Tag>
        </h3>
        <h3>
          <Tag icon={<WarningIcon size={12} />}>Not generated yet</Tag>
        </h3>
        <h3>
          <Tag
            icon={
              <svg role="img" aria-label="Warning" width="12" height="12">
                <circle cx="6" cy="6" r="5" />
              </svg>
            }
          >
            Named mark
          </Tag>
        </h3>
      </>,
    );
    for (const words of ["Supported", "Not generated yet", "Named mark"]) {
      const chip = screen.getByText(words);
      const wrapper = chip.firstElementChild;
      expect([chip.hasAttribute("data-tag-icon"), wrapper?.hasAttribute("data-tag-mark"), wrapper?.getAttribute("aria-hidden"), wrapper?.firstElementChild?.tagName.toLowerCase()]).toEqual([
        true,
        true,
        "true",
        "svg",
      ]);
      // Read as its words alone: the mark, named or not, adds nothing.
      expect(screen.getByRole("heading", { level: 3, name: words })).toBeTruthy();
    }
    // Tag hides the mark itself: a glyph that names itself is still never read.
    expect(screen.queryByRole("img", { name: "Warning" })).toBeNull();
    expect(screen.getByText("Supported").getAttribute("data-tag-variant")).toBe("ok");
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("draws its variant through an attribute, has no tooltip, and passes data-* through", () => {
    const screen = renderInSurface(
      <>
        {VARIANTS.map((variant) => (
          <Tag key={variant} variant={variant} data-testid={variant}>
            {variant}
          </Tag>
        ))}
      </>,
    );
    for (const variant of VARIANTS) {
      const tag = screen.getByTestId(variant);
      // A tag is never focusable, so a tooltip on it would reach neither a keyboard nor a touch screen.
      expect([tag.getAttribute("data-tag-variant"), tag.hasAttribute("title"), tag.textContent]).toEqual([variant, false, variant]);
    }
    // A Tag carries its variant, never a bare `data-tag`, which a page mark or a pattern might mistake for its own.
    expect(screen.shadow.querySelector("[data-tag]")).toBeNull();
  });

  it("passes axe in every variant, with a mark and without", async () => {
    const screen = renderInSurface(
      <p>
        {VARIANTS.map((variant) => (
          <Tag key={variant} variant={variant}>
            {variant}
          </Tag>
        ))}
        {VARIANTS.map((variant) => (
          <Tag key={`${variant}-icon`} variant={variant} icon={<CheckIcon size={12} />}>
            {variant} chip
          </Tag>
        ))}
      </p>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Tag's CSS", () => {
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, "");

  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states, not Loupe's classes or ARIA, and takes its type, colours and corners from the tokens", () => {
    expect(body).not.toMatch(/(^|[\s>+~,(])\.[a-z]/im);
    expect(body).not.toMatch(/aria-|\[data-tag\]/);
    expect(body).not.toMatch(/font(-size)?: *\d|#[0-9a-f]{3,8}\b|rgba?\(|border-radius: *\d|999px|radius-pill|height: *\d/i);
    expect(body).toContain("var(--font-meta)");
    expect(body).toMatch(/\[data-tag-icon\] \{[^}]*font: var\(--font-label\)/);
    expect(body).toMatch(/\[data-tag-variant\] \{[^}]*min-height: var\(--height-sm\)[^}]*border-radius: var\(--radius-sm\)/);
    for (const variant of VARIANTS.filter((variant) => variant !== "plain")) expect(body).toContain(`[data-tag-variant="${variant}"]`);
  });

  it("draws every edge as an outline, which forced colours keep once they drop the fill", () => {
    expect(body).not.toMatch(/box-shadow|border:/);
    expect(body).toMatch(/\[data-tag-variant\] \{[^}]*outline: 1px solid transparent/);
  });
});
