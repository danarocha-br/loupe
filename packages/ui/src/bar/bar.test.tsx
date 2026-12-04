// @vitest-environment jsdom
// Bar, by role, inside a real shadow root (ADR 0003): a title, a detail, a lead a screen reader
// skips and the caller's action. No live role and no timer: the caller shows it, and its
// announcer speaks for it. On an inverse slab, in system colours under forced colours.

import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { Button } from "../button/button.js";
import { CheckIcon } from "../icon/icon.js";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Bar, BarOk } from "./bar.js";
import CSS from "./bar.css?inline";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Bar", () => {
  it("draws its title alone, with no lead, detail or action", () => {
    const screen = renderInSurface(<Bar title="Reset 3 Overrides" />);
    const bar = screen.shadow.querySelector("[data-bar]")!;
    expect(screen.getByText("Reset 3 Overrides").hasAttribute("data-bar-title")).toBe(true);
    expect(["[data-bar-lead]", "[data-bar-detail]", "[data-bar-action]"].map((part) => bar.querySelector(part))).toEqual([null, null, null]);
    expect([bar.hasAttribute("data-with-detail"), bar.hasAttribute("data-with-action")]).toEqual([false, false]);
  });

  it("puts its detail under the title", () => {
    const screen = renderInSurface(<Bar title="Copied “Button variant”" detail="Paste it into your coding agent." />);
    const detail = screen.getByText("Paste it into your coding agent.");
    expect(detail.hasAttribute("data-bar-detail")).toBe(true);
    expect(detail.previousElementSibling?.textContent).toBe("Copied “Button variant”");
    expect(screen.shadow.querySelector("[data-bar]")!.hasAttribute("data-with-detail")).toBe(true);
  });

  it("hides its lead from a screen reader, since the title says it", () => {
    const screen = renderInSurface(
      <>
        <Bar lead={<CheckIcon size={16} />} title="Reset 3 Overrides" />
        <Bar lead={<BarOk />} title="Copied" />
      </>,
    );
    const leads = [...screen.shadow.querySelectorAll("[data-bar-lead]")];
    expect(leads.map((lead) => lead.getAttribute("aria-hidden"))).toEqual(["true", "true"]);
    expect(leads[1]!.querySelector("[data-bar-ok] svg")).not.toBeNull();
    expect(screen.queryAllByRole("img")).toEqual([]);
  });

  it("takes the caller's action, which a keyboard reaches and a press runs", () => {
    const onUndo = vi.fn();
    const screen = renderInSurface(
      <Bar
        lead={<CheckIcon size={16} />}
        title="Reset 3 Overrides"
        action={
          <Button onClick={onUndo}>
            Undo
          </Button>
        }
      />,
    );
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(undo.closest("[data-bar-action]")).not.toBeNull();
    expect(screen.shadow.querySelector("[data-bar]")!.hasAttribute("data-with-action")).toBe(true);
    undo.focus();
    expect(screen.shadow.activeElement).toBe(undo);
    act(() => undo.click());
    expect(onUndo).toHaveBeenCalledOnce();
  });

  it("has no live role and no timer: it says nothing itself and stands until its caller takes it away", () => {
    vi.useFakeTimers();
    const screen = renderInSurface(<Bar lead={<BarOk />} title="Copied" detail="Paste it into your coding agent." />);
    const bar = screen.shadow.querySelector("[data-bar]")!;
    // The surface's own announcer is a status region; the bar adds none, on itself or inside.
    expect([bar.getAttribute("role"), bar.getAttribute("aria-live"), bar.querySelector("[role], [aria-live]")]).toEqual([null, null, null]);
    for (const role of ["status", "alert", "log"]) expect(screen.queryAllByRole(role).filter((region) => region.contains(bar))).toEqual([]);
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByText("Copied").isConnected).toBe(true);
  });

  it("is hidden whole from a screen reader when its caller's announcer says it", () => {
    const screen = renderInSurface(<Bar aria-hidden lead={<BarOk />} title="Copied" data-toast="" />);
    const bar = screen.shadow.querySelector("[data-bar]")!;
    expect([bar.getAttribute("aria-hidden"), bar.hasAttribute("data-toast")]).toEqual(["true", true]);
    expect(screen.queryByText("Copied")).not.toBeNull();
  });

  it("takes itself and its action out of reach when inert, for a bar on its way out", () => {
    const screen = renderInSurface(<Bar inert title="Reset 3 Overrides" action={<Button>Undo</Button>} />);
    const bar = screen.shadow.querySelector<HTMLElement>("[data-bar]")!;
    expect(bar.hasAttribute("inert")).toBe(true);
    expect(screen.shadow.querySelector("button")?.closest("[inert]")).toBe(bar);
  });

  it.each(["light", "dark"] as const)("passes axe in each of its states, %s", async (theme) => {
    const screen = renderInSurface(
      <div>
        <Bar title="Reset 3 Overrides" />
        <Bar title="Copied “Button variant”" detail="Paste it into your coding agent." />
        <Bar lead={<CheckIcon size={16} />} title="Reset 3 Overrides" action={<Button>Undo</Button>} />
        <Bar lead={<BarOk />} title="Copied “Button variant”" detail="Paste it into your coding agent." />
      </div>,
      { theme },
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Bar's CSS", () => {
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  const at = body.indexOf("@media (forced-colors: active)");
  const [always, forced] = [body.slice(0, at), body.slice(at)];

  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states and parts, not Loupe's classes or ARIA, and takes its size, type and colours from the tokens", () => {
    expect(body).not.toMatch(/(^|[\s>+~,(])\.[a-z]/im);
    expect(body).not.toMatch(/aria-/);
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    for (const token of [
      "--height-xl", "--radius-2xl", "--space-sm", "--space-2xl", "--space-xl", "--space-3xs", "--inverse", "--on-inverse", "--on-inverse-muted",
      "--lift-bar", "--font-title", "--font-body-strong", "--font-small", "--height-md", "--radius-full", "--ok", "--on-ok",
    ]) expect(always).toContain(`var(${token})`);
  });

  it("stands at least 48 tall in the window's corners, growing with its words rather than clipping them", () => {
    expect(always).toMatch(/\[data-bar\] \{[^}]*min-height: var\(--height-xl\);[^}]*border-radius: var\(--radius-2xl\)/);
    expect(always).not.toMatch(/(^|[\s;{])height: var\(--height-xl\)|overflow: hidden|text-overflow|white-space: nowrap/);
  });

  it("draws the slab in Canvas and CanvasText under forced colours, with a transparent border they draw", () => {
    expect(always).toMatch(/\[data-bar\] \{[^}]*border: 1px solid transparent/);
    expect(forced).toMatch(/\[data-bar\] \{ background: Canvas; color: CanvasText; border: 1px solid transparent; \}/);
    expect(forced).toMatch(/\[data-bar-detail\] \{ color: CanvasText; \}/);
  });
});
