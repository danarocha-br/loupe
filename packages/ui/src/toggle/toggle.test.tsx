// @vitest-environment jsdom
// Toggle, by role, inside a real shadow root (ADR 0003): a button that says whether it's
// pressed, asks the caller for the other state on a click, Enter or Space, and draws
// pressed through an attribute, unless what it presses shows elsewhere.

import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import BUTTON_CSS from "../button/button.css?inline";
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
      variant="tool"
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

  it("draws Button's variant, and leaves pressed unmarked when it shows elsewhere", () => {
    const screen = renderInSurface(
      <>
        <Toggle pressed onPressedChange={() => {}} size="md">
          Hold open
        </Toggle>
        <Toggle pressed onPressedChange={() => {}} size="lg" iconOnly marksPressed={false}>
          <span className="sr-only">Dark theme</span>
        </Toggle>
      </>,
    );
    const holding = screen.getByRole("button", { name: "Hold open", pressed: true });
    expect([holding.getAttribute("data-variant"), holding.getAttribute("data-size"), holding.hasAttribute("data-unmarked")]).toEqual(["soft", "md", false]);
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

  it("wraps its words only when asked, as Button's attribute", async () => {
    const screen = renderInSurface(
      <>
        <Toggle variant="soft" marksPressed={false} wrap pressed onPressedChange={() => {}}>
          <span>MemberRowMenu at src/app/settings/members/member-row.tsx:118</span>
        </Toggle>
        <Toggle pressed={false} onPressedChange={() => {}}>
          Hold open
        </Toggle>
      </>,
    );
    const wraps = (name: RegExp) => screen.getByRole("button", { name }).hasAttribute("data-wrap");
    expect([wraps(/^MemberRowMenu/), wraps(/^Hold open/)]).toEqual([true, false]);
    // Button's wrap rules draw it, on any `[data-button]`: Toggle's own sheet adds none.
    expect(screen.getByRole("button", { name: /^MemberRowMenu/ }).hasAttribute("data-button")).toBe(true);
    expect(BUTTON_CSS).toMatch(/\[data-button\]\[data-wrap\]:not\(\[data-icon-only\]\) \{/);
    expect(CSS.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/\[data-wrap\]/);
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("passes axe, pressed and not", async () => {
    const screen = renderInSurface(<Marks />);
    expect(await axeViolations(screen.host)).toEqual([]);
    await setup().click(screen.getByRole("button", { name: "Hide marks" }));
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Toggle's CSS", () => {
  it("comes after Button's in the primitives layer, so pressed draws over the variant", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("[data-button][data-variant=\"soft\"]"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  // jsdom has no cascade: read the rules, and weigh their selectors. Same layer, so the later rule wins a tie.
  const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
  const body = strip(CSS);
  const rules = (css: string) => [...css.matchAll(/^\s*((?::host\([^)]*\) )?\[data-toggle\][^{]*)\{([^}]*)\}/gm)].map((match) => ({ selector: (match[1] as string).trim(), declarations: (match[2] as string).trim() }));
  const unforced = rules(body.slice(0, body.indexOf("@media")));
  const forced = rules(body.slice(body.indexOf("@media (forced-colors: active)")));
  /** What these sheets' selectors weigh: each attribute, `:hover`, `:disabled`, `:first-child` and `:host()`; `:not()` as what it holds. */
  const weight = (selector: string) => (selector.match(/\[|:hover|:disabled|:first-child|:host/g) ?? []).length;
  const onLock = (selector: string) => selector.includes("> [data-icon]");

  it("draws pressed in `chosen` on every variant, and the `changed` tone in its wash, only where pressed shows", () => {
    expect(unforced.map((rule) => rule.selector).filter((selector) => !selector.includes("[data-pressed]:not([data-unmarked])"))).toEqual([]);
    expect(unforced.map((rule) => rule.declarations)).toEqual([
      "background: var(--chosen); color: var(--on-chosen); box-shadow: none; filter: none;",
      // Focused, the halo its `box-shadow: none` would drop.
      "box-shadow: 0 0 0 4px var(--focus-halo);",
      "filter: none;",
      "background: var(--changed-wash-strong); color: var(--changed-text);",
      "color: var(--changed);",
    ]);
    const [chosen, , , changed] = unforced as [(typeof unforced)[number], (typeof unforced)[number], (typeof unforced)[number], (typeof unforced)[number]];
    // The tone's wash draws over `chosen`.
    expect(changed.selector).toContain('[data-tone="changed"]');
    expect(weight(changed.selector)).toBeGreaterThanOrEqual(weight(chosen.selector));
  });

  it("holds pressed under the pointer: whatever a variant's hover sets, a pressed rule as heavy sets again, in either theme", () => {
    const hovers = [...strip(BUTTON_CSS).matchAll(/([^{}]*:hover)\s*\{([^}]*)\}/g)].flatMap((match) =>
      (match[1] as string).split(/,(?![^(]*\))/).map((selector) => ({ selector: selector.trim(), declarations: match[2] as string })),
    );
    expect(hovers.length).toBeGreaterThanOrEqual(6);
    const properties = (declarations: string) => declarations.split(";").map((one) => one.split(":")[0]?.trim()).filter(Boolean) as string[];
    const left = hovers.flatMap((hover) =>
      properties(hover.declarations)
        // The `background` shorthand sets the image too (the select variant's doubled wash).
        .map((property) => (property === "background-image" ? "background" : property))
        .filter(
          (property) =>
            !unforced.some(
              (rule) =>
                !onLock(rule.selector) &&
                !rule.selector.includes("[data-tone") &&
                (!rule.selector.startsWith(":host") || hover.selector.startsWith(":host")) &&
                weight(rule.selector) >= weight(hover.selector) &&
                properties(rule.declarations).includes(property),
            ),
        )
        .map((property) => `${hover.selector}: ${property}`),
    );
    expect(left).toEqual([]);
  });

  it("draws pressed in Highlight under forced colours, over both tones, the lock in its text", () => {
    const [fill, lock] = [forced.find((rule) => !onLock(rule.selector)), forced.find((rule) => onLock(rule.selector))];
    expect(fill?.declarations).toContain("background: Highlight; color: HighlightText");
    expect(lock?.declarations).toBe("color: inherit;");
    for (const rule of unforced) {
      // Forced colours leave `filter` alone: the rule that only sets it stands.
      if (rule.declarations === "filter: none;") continue;
      const over = (onLock(rule.selector) ? lock : fill) as (typeof forced)[number];
      expect(weight(over.selector), `${over.selector} vs ${rule.selector}`).toBeGreaterThanOrEqual(weight(rule.selector));
    }
  });

  it("names states, not Loupe's classes or ARIA", () => {
    expect(CSS).not.toMatch(/(^|[\s>+~,(])\.[a-z]/im);
    expect(body).not.toMatch(/aria-/);
    expect(CSS).toContain("[data-pressed]");
  });
});
