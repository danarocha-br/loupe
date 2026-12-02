// @vitest-environment jsdom
// Toggle, by role, inside a real shadow root (ADR 0003): a button that says whether it's
// pressed, asks the caller for the other state on a click, Enter or Space, and draws
// pressed through an attribute, unless what it presses shows elsewhere.

import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Toggle } from "./toggle.js";
import CSS from "./toggle.css?inline";

afterEach(cleanup);

const setup = () => userEvent.setup({ document });

function Marks({ onPressedChange = () => {} }: { onPressedChange?(pressed: boolean): void }) {
  const [hidden, setHidden] = useState(false);
  return (
    <Toggle
      look="tool"
      iconOnly
      pressed={hidden}
      onPressedChange={(next) => {
        onPressedChange(next);
        setHidden(next);
      }}
    >
      <svg aria-hidden="true" />
      <span className="sr-only">Hide marks</span>
    </Toggle>
  );
}

describe("Toggle", () => {
  it("is a button that says whether it's pressed, named the same either way", async () => {
    const user = setup();
    const screen = renderInSurface(<Marks />);
    const toggle = screen.getByRole("button", { name: "Hide marks", pressed: false });
    await user.click(toggle);
    expect(screen.getByRole("button", { name: "Hide marks", pressed: true })).toBe(toggle);
    expect(toggle.hasAttribute("data-pressed")).toBe(true);
  });

  it("asks for the other state on a click, on Enter and on Space", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(<Marks onPressedChange={asked} />);
    const toggle = screen.getByRole("button", { name: "Hide marks" });
    await user.click(toggle);
    toggle.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(asked.mock.calls).toEqual([[true], [false], [true]]);
  });

  it("follows the caller: nothing changes until the caller passes the new state", async () => {
    const user = setup();
    const asked = vi.fn();
    const screen = renderInSurface(
      <Toggle pressed={false} onPressedChange={asked} size="md">
        Hold open
      </Toggle>,
    );
    const toggle = screen.getByRole("button", { name: "Hold open" });
    await user.click(toggle);
    expect(asked).toHaveBeenCalledWith(true);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("draws Button's look, and leaves pressed unmarked when it shows elsewhere", () => {
    const screen = renderInSurface(
      <>
        <Toggle pressed onPressedChange={() => {}} size="md">
          Hold open
        </Toggle>
        <Toggle pressed onPressedChange={() => {}} size="lg" iconOnly round marksPressed={false}>
          <span className="sr-only">Dark theme</span>
        </Toggle>
      </>,
    );
    const holding = screen.getByRole("button", { name: "Hold open", pressed: true });
    expect([holding.getAttribute("data-look"), holding.getAttribute("data-size"), holding.hasAttribute("data-unmarked")]).toEqual(["soft", "md", false]);
    const theme = screen.getByRole("button", { name: "Dark theme", pressed: true });
    expect([theme.getAttribute("data-size"), theme.hasAttribute("data-icon-only"), theme.hasAttribute("data-unmarked")]).toEqual(["lg", true, true]);
  });

  it("draws a lock before its words only while a `changed` toggle shows it's pressed, its name the same", async () => {
    const user = setup();
    function Hold({ marksPressed }: { marksPressed?: boolean }) {
      const [held, setHeld] = useState(false);
      return (
        <Toggle tone="changed" marksPressed={marksPressed} pressed={held} onPressedChange={setHeld}>
          Hold open
        </Toggle>
      );
    }
    const screen = renderInSurface(<Hold />);
    const toggle = screen.getByRole("button", { name: "Hold open", pressed: false });
    const lock = () => toggle.querySelector("[data-icon]");
    expect([toggle.getAttribute("data-tone"), lock()]).toEqual(["changed", null]);
    await user.click(toggle);
    expect(screen.getByRole("button", { name: "Hold open", pressed: true })).toBe(toggle);
    expect(toggle.firstElementChild).toBe(lock());
    expect([lock()?.getAttribute("data-size"), lock()?.getAttribute("aria-hidden"), toggle.textContent]).toEqual(["12", "true", "Hold open"]);
    expect(await axeViolations(screen.host)).toEqual([]);
    await user.click(toggle);
    expect(lock()).toBeNull();

    cleanup();
    const unmarked = renderInSurface(<Hold marksPressed={false} />);
    const silent = unmarked.getByRole("button", { name: "Hold open" });
    await user.click(silent);
    expect([silent.getAttribute("aria-pressed"), silent.querySelector("[data-icon]")]).toEqual(["true", null]);
  });

  it("draws no tone and no lock unless asked", () => {
    const screen = renderInSurface(
      <Toggle pressed onPressedChange={() => {}}>
        Hide marks
      </Toggle>,
    );
    const toggle = screen.getByRole("button", { name: "Hide marks", pressed: true });
    expect([toggle.hasAttribute("data-tone"), toggle.querySelector("[data-icon]")]).toEqual([false, null]);
  });

  it("passes axe, pressed and not", async () => {
    const screen = renderInSurface(<Marks />);
    expect(await axeViolations(screen.host)).toEqual([]);
    await setup().click(screen.getByRole("button", { name: "Hide marks" }));
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Toggle's CSS", () => {
  it("comes after Button's in the primitives layer, so pressed draws over the look", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("[data-button][data-look=\"soft\"]"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  // jsdom has no cascade: read the rules, and weigh their selectors. Same layer, so the later rule wins a tie.
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = (css: string) => [...css.matchAll(/^\s*(\[data-toggle\][^{]*)\{([^}]*)\}/gm)].map((match) => ({ selector: (match[1] as string).trim(), declarations: (match[2] as string).trim() }));
  const rest = rules(body.slice(0, body.indexOf("@media")));
  const forced = rules(body.slice(body.indexOf("@media (forced-colors: active)")));
  /** Its attribute selectors and pseudo-classes: `:not()` weighs as what it holds. */
  const weight = (selector: string) => (selector.match(/\[|:first-child/g) ?? []).length;
  const onLock = (selector: string) => selector.includes("> [data-icon]");

  it("draws pressed in `chosen` on every look, and the `changed` tone in its wash, only where pressed shows", () => {
    expect(rest.map((rule) => rule.selector).filter((selector) => !selector.includes("[data-pressed]:not([data-unmarked])"))).toEqual([]);
    expect(rest.map((rule) => rule.declarations)).toEqual([
      "background: var(--chosen); color: var(--on-chosen); box-shadow: none;",
      "background: var(--changed-wash-strong); color: var(--changed-text);",
      "color: var(--changed);",
    ]);
    const [chosen, changed] = rest as [(typeof rest)[number], (typeof rest)[number]];
    // The tone's wash draws over `chosen`, and `chosen` over the looks' hovers (two attributes, a pseudo-class and `:hover`).
    expect(changed.selector).toContain('[data-tone="changed"]');
    expect(weight(changed.selector)).toBeGreaterThanOrEqual(weight(chosen.selector));
    expect(weight(chosen.selector)).toBeGreaterThanOrEqual(4);
  });

  it("draws pressed in Highlight under forced colours, over both tones, the lock in its text", () => {
    const [fill, lock] = [forced.find((rule) => !onLock(rule.selector)), forced.find((rule) => onLock(rule.selector))];
    expect(fill?.declarations).toContain("background: Highlight; color: HighlightText");
    expect(lock?.declarations).toBe("color: inherit;");
    for (const rule of rest) {
      const over = (onLock(rule.selector) ? lock : fill) as (typeof forced)[number];
      expect(weight(over.selector), `${over.selector} vs ${rule.selector}`).toBeGreaterThanOrEqual(weight(rule.selector));
    }
  });

  it("names states, not Loupe's classes or ARIA", () => {
    expect(CSS).not.toMatch(/(^|[\s>+~,(])\.[a-z]/im);
    expect(CSS.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/aria-/);
    expect(CSS).toContain("[data-pressed]");
  });
});
