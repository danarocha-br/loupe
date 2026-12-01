// @vitest-environment jsdom
// Badge, by role, inside a real shadow root (ADR 0003): one image named by its caller, its
// number drawn inside, a disabled look through an attribute. On the inverse slab, in system
// colours under forced colours.

import { afterEach, describe, expect, it } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Badge } from "./badge.js";
import CSS from "./badge.css?inline";

afterEach(cleanup);

describe("Badge", () => {
  it("is one image, named by its caller, its number drawn inside", () => {
    const screen = renderInSurface(
      <>
        <Badge n={1} label="Change 1" title="Change 1 in the Proposal" />
        <Badge n={12} label="Change 12" />
      </>,
    );
    const one = screen.getByRole("img", { name: "Change 1" });
    expect([one.title, one.textContent, one.hasAttribute("data-disabled")]).toEqual(["Change 1 in the Proposal", "1", false]);
    expect(screen.getByRole("img", { name: "Change 12" }).textContent).toBe("12");
    expect(screen.getAllByRole("img")).toHaveLength(2);
  });

  it("is never focusable, and never a bare number to a screen reader", () => {
    const screen = renderInSurface(<Badge n={2} label="Change 2" />);
    const two = screen.getByRole("img");
    expect(two.tabIndex).toBe(-1);
    expect(screen.queryByRole("img", { name: "2" })).toBeNull();
  });

  it("disabled, keeps its role and name and draws through an attribute", () => {
    const screen = renderInSurface(
      <p>
        <Badge n={3} label="Change 3" disabled /> Not mounted
      </p>,
    );
    const three = screen.getByRole("img", { name: "Change 3" });
    expect([three.hasAttribute("data-disabled"), three.hasAttribute("aria-disabled"), three.textContent]).toEqual([true, false, "3"]);
  });

  it("passes axe, numbered and disabled", async () => {
    const screen = renderInSurface(
      <ul>
        <li>
          <Badge n={1} label="Change 1" /> Button variant
        </li>
        <li>
          <Badge n={12} label="Change 12" disabled /> Not mounted
        </li>
      </ul>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Badge's CSS", () => {
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  const at = body.indexOf("@media (forced-colors: active)");
  const [always, forced] = [body.slice(0, at), body.slice(at)];

  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states, not Loupe's classes or ARIA, and takes its size, type and colours from the tokens", () => {
    expect(body).not.toMatch(/(^|[\s>+~,(])\.[a-z]/im);
    expect(body).not.toMatch(/aria-/);
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    for (const token of ["--height-sm", "--radius-sm", "--inverse", "--on-inverse", "--font-label", "--stroke", "--faint"]) expect(always).toContain(`var(${token})`);
    expect(always).toMatch(/font-variant-numeric: tabular-nums/);
  });

  it("is a 20px slab at least, growing with its number's line rather than spilling it", () => {
    expect(always).toMatch(/\[data-badge\] \{[^}]*min-width: var\(--height-sm\);[^}]*min-height: var\(--height-sm\)/);
    expect(always).not.toMatch(/(^|[\s;{])(width|height): /);
  });

  it("draws the slab in Canvas and CanvasText under forced colours, with a transparent border they draw; disabled in GrayText", () => {
    expect(always).toMatch(/\[data-badge\] \{[^}]*border: 1px solid transparent/);
    expect(body).not.toMatch(/box-shadow|forced-color-adjust/);
    expect(forced).toMatch(/\[data-badge\] \{ background: Canvas; color: CanvasText; border: 1px solid transparent; \}/);
    expect(forced).toMatch(/\[data-badge\]\[data-disabled\] \{ border-color: GrayText; color: GrayText; \}/);
  });
});
