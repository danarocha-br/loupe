// @vitest-environment jsdom
// Button, by role, inside a real shadow root (ADR 0003): a native button named by its
// text, pressed by a click, Enter or Space, never left pending, disabled out of reach or
// focusable and inert, and its variant drawn as attributes.

import { userEvent } from "@testing-library/user-event";
import { createRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Button, variantAttributes } from "./button.js";
import CSS from "./button.css?inline";

afterEach(cleanup);

const setup = () => userEvent.setup({ document });

describe("Button", () => {
  it("is a native button named by its text, that never submits a form by default", () => {
    const screen = renderInSurface(<Button>Reset all</Button>);
    const button = screen.getByRole("button", { name: "Reset all" }) as HTMLButtonElement;
    expect(button.type).toBe("button");
  });

  it("runs its action on a click, on Enter and on Space", async () => {
    const user = setup();
    const pressed = vi.fn();
    const screen = renderInSurface(<Button onClick={pressed}>Discard</Button>);
    const button = screen.getByRole("button", { name: "Discard" });
    await user.click(button);
    button.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(pressed).toHaveBeenCalledTimes(3);
  });

  it("is never left pending by an action that returns a Promise", async () => {
    const user = setup();
    const copied = vi.fn();
    // The command's Copy returns the clipboard's Promise; a second press must still copy.
    const screen = renderInSurface(<Button onClick={() => void new Promise(() => copied())}>Copy</Button>);
    const button = screen.getByRole("button", { name: "Copy" });
    await user.click(button);
    await user.click(button);
    expect(copied).toHaveBeenCalledTimes(2);
    expect(button.hasAttribute("data-pending")).toBe(false);
    expect(button.getAttribute("aria-busy")).toBeNull();
  });

  it("does nothing while disabled, and says so", async () => {
    const user = setup();
    const pressed = vi.fn();
    const screen = renderInSurface(
      <Button disabled onClick={pressed}>
        Reset all
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Reset all" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await user.click(button);
    expect(pressed).not.toHaveBeenCalled();
  });

  it("submits its form when it is the form's submit button", async () => {
    const user = setup();
    const submitted = vi.fn((event: SubmitEvent) => event.preventDefault());
    const screen = renderInSurface(
      <form onSubmit={(event) => submitted(event.nativeEvent as SubmitEvent)}>
        <Button type="submit" variant="primary">
          Copy with these details
        </Button>
      </form>,
    );
    await user.click(screen.getByRole("button", { name: "Copy with these details" }));
    expect(submitted).toHaveBeenCalledTimes(1);
  });

  it("keeps focus as it turns disabled while focusable, and its presses do nothing", async () => {
    // A flag's Clear: pressed, it is disabled while the write runs, and the keyboard stays on it.
    const user = setup();
    const pressed = vi.fn();
    const submitted = vi.fn((event: SubmitEvent) => event.preventDefault());
    function Clear() {
      const [busy, setBusy] = useState(false);
      return (
        <form onSubmit={(event) => submitted(event.nativeEvent as SubmitEvent)}>
          <Button
            type="submit"
            disabled={busy}
            focusableWhenDisabled
            onClick={() => {
              pressed();
              setBusy(true);
            }}
          >
            Clear
          </Button>
        </form>
      );
    }
    const screen = renderInSurface(<Clear />);
    const button = screen.getByRole("button", { name: "Clear" }) as HTMLButtonElement;
    button.focus();
    await user.keyboard("{Enter}");
    expect([pressed.mock.calls.length, submitted.mock.calls.length]).toEqual([1, 1]);
    submitted.mockClear();
    expect(screen.shadow.activeElement).toBe(button);
    expect([button.disabled, button.getAttribute("aria-disabled"), button.hasAttribute("data-disabled"), button.tabIndex]).toEqual([false, "true", true, 0]);
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    await user.click(button);
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(submitted).not.toHaveBeenCalled();
    expect(screen.shadow.activeElement).toBe(button);
  });

  it("draws disabled from UI SDK's state attribute, natively disabled or focusable", () => {
    const screen = renderInSurface(
      <>
        <Button disabled>Out</Button>
        <Button disabled focusableWhenDisabled>
          Held
        </Button>
        <Button focusableWhenDisabled>On</Button>
      </>,
    );
    const states = (name: string) => {
      const button = screen.getByRole("button", { name }) as HTMLButtonElement;
      return [button.hasAttribute("data-disabled"), button.disabled, button.getAttribute("aria-disabled")];
    };
    expect(states("Out").slice(0, 2)).toEqual([true, true]);
    expect(states("Held")).toEqual([true, false, "true"]);
    expect(states("On")).toEqual([false, false, null]);
    expect(CSS).toMatch(/\[data-button\]\[data-disabled\] \{ cursor: default; opacity: 0\.45; \}/);
    expect(CSS).not.toMatch(/:disabled/);
  });

  it("hands its element to a ref, for a view that moves focus to it", () => {
    const ref = createRef<HTMLButtonElement>();
    const screen = renderInSurface(<Button ref={ref}>Retry</Button>);
    expect(ref.current).toBe(screen.getByRole("button", { name: "Retry" }));
  });

  it("draws its variant as attributes: soft and md by default, lg for the primary and secondary", () => {
    const screen = renderInSurface(
      <>
        <Button>Soft</Button>
        <Button variant="select">Widen</Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="primary">Primary</Button>
        <Button variant="primary" size="md">
          Small primary
        </Button>
        <Button size="lg">Undo</Button>
        <Button variant="tool" iconOnly aria-label="Hide panel">
          <svg aria-hidden="true" />
        </Button>
      </>,
    );
    const variant = (name: string) => {
      const button = screen.getByRole("button", { name });
      return [button.getAttribute("data-variant"), button.getAttribute("data-size"), button.hasAttribute("data-icon-only")];
    };
    expect(variant("Soft")).toEqual(["soft", "md", false]);
    expect(variant("Widen")).toEqual(["select", "md", false]);
    expect(variant("Cancel")).toEqual(["secondary", "lg", false]);
    expect(variant("Primary")).toEqual(["primary", "lg", false]);
    expect(variant("Small primary")).toEqual(["primary", "md", false]);
    expect(variant("Undo")).toEqual(["soft", "lg", false]);
    expect(variant("Hide panel")).toEqual(["tool", "md", true]);
  });

  it("wraps its words only when asked, as an attribute", () => {
    const screen = renderInSurface(
      <>
        <Button variant="select" wrap>
          <svg aria-hidden="true" />
          Narrow to the call site at src/app/settings/billing/page.tsx:42
        </Button>
        <Button variant="select">Widen</Button>
      </>,
    );
    const wraps = (name: RegExp) => screen.getByRole("button", { name }).hasAttribute("data-wrap");
    expect([wraps(/^Narrow/), wraps(/^Widen/)]).toEqual([true, false]);
    // It grows from its height, padded round its first line, its icon on that line, free to narrow to its slot.
    expect(CSS).toMatch(/\[data-button\]\[data-wrap\]:not\(\[data-icon-only\]\) \{[^}]*flex-shrink: 1;[^}]*height: auto; min-height: var\(--height-md\);[^}]*white-space: normal;/);
    expect(CSS).toMatch(/\[data-button\]\[data-wrap\]:not\(\[data-icon-only\]\)\[data-size="lg"\] \{ min-height: var\(--height-lg\);/);
    expect(CSS).toMatch(/\[data-button\]\[data-wrap\]:not\(\[data-icon-only\]\) > svg \{ flex: none; translate: 0 calc\(\(1lh - 100%\) \/ 2\); \}/);
  });

  it("takes its edge's width from `--button-edge`, and pads a wrapping first line inside it", () => {
    const rules = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
    // None unless a slot sets it on the button, so a bare button computes as it did, whatever it sits in; nothing else gives it a width.
    expect(rules).toMatch(/\[data-button\] \{[^}]*--button-edge: initial; border-width: var\(--button-edge, 0px\);/);
    expect(rules.match(/border(-width)?:/g)).toEqual(["border-width:"]);
    expect(rules).toContain("padding-block: max(0px, calc((var(--height-md) - 1lh) / 2 - var(--button-edge, 0px)));");
    expect(rules).toContain("padding-block: max(0px, calc((var(--height-lg) - 1lh) / 2 - var(--button-edge, 0px)));");
    // Forced colours give their edge the same way.
    const forced = rules.slice(rules.indexOf("@media (forced-colors: active)"));
    expect(forced).toMatch(/\{ --button-edge: 1px; border-style: solid; border-color: ButtonText; \}/);
  });

  it("writes `data-wrap` only when given `wrap`, so a part that spreads its attributes keeps its own", () => {
    expect("data-wrap" in variantAttributes({ variant: "secondary" })).toBe(false);
    expect([variantAttributes({ wrap: true })["data-wrap"], variantAttributes({ wrap: false })["data-wrap"]]).toEqual(["", undefined]);
    expect("data-wrap" in variantAttributes({ wrap: false })).toBe(true);
  });

  it("takes only the two heights", () => {
    renderInSurface(
      <>
        {/* @ts-expect-error The heights are md and lg. */}
        <Button size="large">Large</Button>
        {/* @ts-expect-error The variants are five. */}
        <Button variant="link">Link</Button>
      </>,
    );
  });

  it("passes axe", async () => {
    const screen = renderInSurface(
      <>
        <Button>Reset all</Button>
        <Button variant="primary">Copy</Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="select">Widen</Button>
        <Button variant="tool" wrap>
          <svg aria-hidden="true" />
          Reset to "ghost"
        </Button>
        <Button size="lg">Undo</Button>
        <Button variant="tool" iconOnly>
          <svg aria-hidden="true" />
          <span className="sr-only">Hide panel</span>
        </Button>
        <Button disabled>Discard</Button>
        <Button variant="tool" disabled focusableWhenDisabled>
          Clear
        </Button>
      </>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Button's CSS", () => {
  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states, not Loupe's classes or ARIA, and takes its values from the tokens", () => {
    const selectors = CSS.replace(/\/\*[\s\S]*?\*\//g, "")
      .split("{")
      .map((chunk) => chunk.split("}").pop()?.trim() ?? "")
      .filter((selector) => selector && !selector.startsWith("@"));
    expect(selectors.length).toBeGreaterThan(8);
    for (const selector of selectors) {
      expect(selector, selector).not.toMatch(/(^|[\s>+~,(])\.[a-z]/i);
      expect(selector, selector).not.toMatch(/aria-/);
    }
    expect(CSS).not.toMatch(/font(-size)?: *\d/);
    expect(CSS).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(CSS).not.toMatch(/\d+ms|999px|border-radius: *\d/);
    // Spacing that has a step on the scale takes it: 6, 8, 12 and 16px.
    expect(CSS).not.toMatch(/(gap|padding)[^;]*\b(6|8|12|16)px/);
    expect(CSS).toContain("var(--font-control)");
    expect(CSS).toContain("var(--font-body-strong)");
    // A corner follows its height, and nothing else sets one.
    expect(CSS).toMatch(/\[data-size="md"\][^}]*var\(--height-md\)[^}]*var\(--radius-md\)/);
    expect(CSS).toMatch(/\[data-size="lg"\][^}]*var\(--height-lg\)[^}]*var\(--radius-lg\)/);
    expect(CSS.match(/border-radius/g)).toHaveLength(2);
  });
});
