// @vitest-environment jsdom
// Swatch, by role, inside a real shadow root (ADR 0003): a square hidden from assistive
// technology, beside words that say what it marks, drawn by its variant's attribute.

import { afterEach, describe, expect, it } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Swatch, type SwatchVariant } from "./swatch.js";
import CSS from "./swatch.css?inline";

afterEach(cleanup);

const VARIANTS: SwatchVariant[] = ["fill", "dashed", "outline", "half"];

describe("Swatch", () => {
  it("is hidden, and the words beside it are what a screen reader hears", () => {
    const screen = renderInSurface(
      <ul>
        <li>
          <Swatch data-testid="swatch" />
          Shows now
        </li>
      </ul>,
    );
    expect(screen.getByRole("listitem").textContent).toBe("Shows now");
    const swatch = screen.getByTestId("swatch");
    expect(swatch.getAttribute("aria-hidden")).toBe("true");
    expect(swatch.textContent).toBe("");
    expect(swatch.tabIndex).toBe(-1);
  });

  it("draws its variant through an attribute, `fill` unless given", () => {
    const screen = renderInSurface(
      <>
        {VARIANTS.map((variant) => (
          <Swatch key={variant} variant={variant} data-testid={variant} />
        ))}
        <Swatch data-testid="plain" />
      </>,
    );
    for (const variant of VARIANTS) expect(screen.getByTestId(variant).getAttribute("data-swatch")).toBe(variant);
    expect(screen.getByTestId("plain").getAttribute("data-swatch")).toBe("fill");
  });

  it("passes axe in every variant", async () => {
    const screen = renderInSurface(
      <ul>
        {VARIANTS.map((variant) => (
          <li key={variant}>
            <Swatch variant={variant} />
            {variant}
          </li>
        ))}
      </ul>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Swatch's CSS", () => {
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, "");

  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states, not Loupe's classes or ARIA, and takes its colour from the text and its corner from the tokens", () => {
    expect(body).not.toMatch(/(^|[\s>+~,(])\.[a-z]/im);
    expect(body).not.toMatch(/aria-/);
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|var\(--(?!radius-2xs)|border-radius: *\d/i);
    expect(body).toContain("border-radius: var(--radius-2xs)");
    for (const variant of VARIANTS) expect(body).toContain(`[data-swatch="${variant}"]`);
  });

  it("keeps each variant's shape under forced colours: borders they draw, fills in CanvasText", () => {
    expect(body).not.toMatch(/box-shadow/);
    const at = body.indexOf("@media (forced-colors: active)");
    const [always, forced] = [body.slice(0, at), body.slice(at)];
    expect(always).toMatch(/\[data-swatch="dashed"\] \{ border: 1\.5px dashed currentColor; \}/);
    expect(always).toMatch(/\[data-swatch="outline"\] \{ border: 1\.5px solid currentColor; \}/);
    expect(always).toMatch(/\[data-swatch="half"\] \{ border: 1\.5px solid currentColor; background: linear-gradient\(to right, currentColor 50%, transparent 50%\); \}/);
    expect(always).toMatch(/\[data-swatch="fill"\] \{ background: currentColor; \}/);
    // The fills opt out of forced colours and take CanvasText as their colour, which every variant draws in.
    expect(forced).toMatch(/\[data-swatch="fill"\], \[data-swatch="half"\] \{ forced-color-adjust: none; color: CanvasText; \}/);
  });
});
