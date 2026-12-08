// @vitest-environment jsdom
// Button, by role, inside a real shadow root (ADR 0003): a native button named by its
// text, pressed by a click, Enter or Space, never left pending, disabled out of reach or
// focusable and inert, and its look drawn as attributes.

import { userEvent } from "@testing-library/user-event";
import { createRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Button } from "./button.js";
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
        <Button type="submit" look="primary">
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

  it("draws its look as attributes: soft and md by default, lg for the primary and secondary", () => {
    const screen = renderInSurface(
      <>
        <Button>Soft</Button>
        <Button look="select">Widen</Button>
        <Button look="secondary">Cancel</Button>
        <Button look="primary">Primary</Button>
        <Button look="primary" size="md">
          Small primary
        </Button>
        <Button round size="lg">
          Undo
        </Button>
        <Button look="tool" iconOnly aria-label="Hide panel">
          <svg aria-hidden="true" />
        </Button>
      </>,
    );
    const look = (name: string) => {
      const button = screen.getByRole("button", { name });
      return [button.getAttribute("data-look"), button.getAttribute("data-size"), button.hasAttribute("data-round"), button.hasAttribute("data-icon-only")];
    };
    expect(look("Soft")).toEqual(["soft", "md", false, false]);
    expect(look("Widen")).toEqual(["select", "md", false, false]);
    expect(look("Cancel")).toEqual(["secondary", "lg", false, false]);
    expect(look("Primary")).toEqual(["primary", "lg", false, false]);
    expect(look("Small primary")).toEqual(["primary", "md", false, false]);
    expect(look("Undo")).toEqual(["soft", "lg", true, false]);
    expect(look("Hide panel")).toEqual(["tool", "md", false, true]);
  });

  it("takes only the two heights", () => {
    renderInSurface(
      <>
        {/* @ts-expect-error The heights are md and lg. */}
        <Button size="large">Large</Button>
        {/* @ts-expect-error The looks are five. */}
        <Button look="link">Link</Button>
      </>,
    );
  });

  it("passes axe", async () => {
    const screen = renderInSurface(
      <>
        <Button>Reset all</Button>
        <Button look="primary">Copy</Button>
        <Button look="secondary">Cancel</Button>
        <Button look="select">Widen</Button>
        <Button round size="lg">
          Undo
        </Button>
        <Button look="tool" iconOnly>
          <svg aria-hidden="true" />
          <span className="sr-only">Hide panel</span>
        </Button>
        <Button disabled>Discard</Button>
        <Button look="tool" disabled focusableWhenDisabled>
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
    // A corner follows its height; round is round at any height.
    expect(CSS).toMatch(/\[data-size="md"\][^}]*var\(--height-md\)[^}]*var\(--radius-md\)/);
    expect(CSS).toMatch(/\[data-size="lg"\][^}]*var\(--height-lg\)[^}]*var\(--radius-lg\)/);
    expect(CSS).toMatch(/\[data-round\] \{ border-radius: var\(--radius-full\); \}/);
  });
});
