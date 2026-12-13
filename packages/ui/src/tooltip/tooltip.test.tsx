// @vitest-environment jsdom
// Tooltip, by role, inside a real shadow root (ADR 0003): a control's words, shown on keyboard
// focus and on hover, that describe the control and leave its name as it was, or name a
// control that has no name of its own; that Escape closes, leaving focus where it was; and
// that writes nothing outside the shadow root.

import { userEvent } from "@testing-library/user-event";
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../button/button.js";
import { Chip, ChipGroup } from "../chip-group/chip-group.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Toggle } from "../toggle/toggle.js";
import { Tooltip } from "./tooltip.js";

// Focus let go before the surface goes, so a tooltip it opened closes as the app's would. UI SDK
// destroys an unmounted tooltip only when it is collected, and until then one left open keeps
// the shared warm spell on: the next test's hover would open at once, without its delay.
afterEach(() => {
  // The document's focus is the surface's host; what holds it is in the host's shadow root.
  const host = document.activeElement;
  act(() => ((host?.shadowRoot?.activeElement ?? host) as HTMLElement | null)?.blur());
  cleanup();
});

const setup = () => userEvent.setup({ document });

/** A row of glyph tools, each named by hidden words and described by its tooltip, as the panel's header draws them. */
function Tools({ onHide = () => {} }: { onHide?(): void }) {
  const [hidden, setHidden] = useState(false);
  const [mode, setMode] = useState("one");
  return (
    <div>
      <button type="button">Before</button>
      <ChipGroup variant="bare" label="Select" value={mode} onChoose={setMode}>
        <Tooltip words="Select one Instance">
          <Chip value="one">
            <span className="sr-only">One</span>
          </Chip>
        </Tooltip>
        <Tooltip words="Select every Instance">
          <Chip value="all">
            <span className="sr-only">All</span>
          </Chip>
        </Tooltip>
      </ChipGroup>
      <Tooltip words={hidden ? "Show marks" : "Hide marks"}>
        <Toggle variant="tool" iconOnly pressed={hidden} onPressedChange={setHidden}>
          <span className="sr-only">Marks</span>
        </Toggle>
      </Tooltip>
      <Tooltip words="Hide Loupe (Alt+Shift+L)">
        <Button variant="tool" iconOnly onClick={onHide}>
          <span className="sr-only">Hide</span>
        </Button>
      </Tooltip>
      <Tooltip words="Close" names>
        <Button variant="tool" iconOnly>
          <svg aria-hidden="true" />
        </Button>
      </Tooltip>
    </div>
  );
}

/**
 * Focus by the keyboard, as Tab gives it: a key goes down first, so UI SDK reads the focus as
 * the keyboard's. (user-event's Tab doesn't walk into a shadow root in jsdom.)
 */
async function keyFocus(user: ReturnType<typeof setup>, element: HTMLElement) {
  await user.keyboard("{Tab}");
  act(() => element.focus());
}

const open = (screen: ReturnType<typeof renderInSurface>) => screen.queryAllByRole("tooltip").filter((tip) => tip.hasAttribute("data-open"));

describe("Tooltip", () => {
  it("describes a control that has a name, and leaves the name as it was", () => {
    const screen = renderInSurface(<Tools />);
    const marks = screen.getByRole("button", { name: "Marks" });
    expect(marks).toHaveProperty("ariaPressed", "false");
    expect(marks.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.shadow.getElementById(marks.getAttribute("aria-describedby")!)?.textContent).toBe("Hide marks");
    expect(marks.hasAttribute("aria-labelledby")).toBe(false);
    expect(marks.hasAttribute("title")).toBe(false);
    expect(screen.getByRole("button", { name: "Hide" }).getAttribute("aria-describedby")).toBeTruthy();
    // A chip keeps its radio and its name.
    expect(screen.getByRole("radio", { name: "All" }).getAttribute("aria-describedby")).toBeTruthy();
  });

  it("stands at the top of the shadow root, never beside its control", () => {
    const screen = renderInSurface(<Tools />);
    const tips = screen.getAllByRole("tooltip", { hidden: true });
    expect(tips).toHaveLength(5);
    for (const tip of tips) expect(tip.parentNode).toBe(screen.shadow);
    const hide = screen.getByRole("button", { name: "Hide" });
    expect(hide.nextElementSibling).toBe(screen.getByRole("button", { name: "Close" }));
  });

  it("names a control that has no name of its own, once", () => {
    const screen = renderInSurface(<Tools />);
    const close = screen.getByRole("button", { name: "Close" });
    expect(close.hasAttribute("aria-describedby")).toBe(false);
    expect(close.hasAttribute("aria-label")).toBe(false);
  });

  it("shows on keyboard focus, one at a time, and closes as focus leaves", async () => {
    const user = setup();
    const screen = renderInSurface(<Tools />);
    expect(open(screen)).toEqual([]);
    await keyFocus(user, screen.getByRole("radio", { name: "One" }));
    expect(open(screen).map((tip) => tip.textContent)).toEqual(["Select one Instance"]);
    await keyFocus(user, screen.getByRole("button", { name: "Marks" }));
    expect(open(screen).map((tip) => tip.textContent)).toEqual(["Hide marks"]);
    await keyFocus(user, screen.getByRole("button", { name: "Hide" }));
    expect(open(screen).map((tip) => tip.textContent)).toEqual(["Hide Loupe (Alt+Shift+L)"]);
    await keyFocus(user, screen.getByRole("button", { name: "Before" }));
    expect(open(screen)).toEqual([]);
  });

  it("closes on Escape and leaves focus on the control", async () => {
    const user = setup();
    const screen = renderInSurface(<Tools />);
    const hide = screen.getByRole("button", { name: "Hide" });
    await keyFocus(user, hide);
    expect(open(screen)).toHaveLength(1);
    await user.keyboard("{Escape}");
    expect(open(screen)).toEqual([]);
    expect(screen.shadow.activeElement).toBe(hide);
  });

  it("doesn't open as a press focuses its control", async () => {
    const user = setup();
    const onFocus = vi.fn();
    const screen = renderInSurface(
      <Tooltip words="Hide the panel">
        <Button variant="tool" iconOnly onFocus={onFocus}>
          <span className="sr-only">Hide</span>
        </Button>
      </Tooltip>,
    );
    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(open(screen)).toEqual([]);
  });

  it("runs the control's own press, and follows its words", async () => {
    const user = setup();
    const onHide = vi.fn();
    const screen = renderInSurface(<Tools onHide={onHide} />);
    await user.click(screen.getByRole("button", { name: "Hide" }));
    expect(onHide).toHaveBeenCalledTimes(1);
    const marks = screen.getByRole("button", { name: "Marks" });
    await user.click(marks);
    expect(marks).toHaveProperty("ariaPressed", "true");
    expect(screen.shadow.getElementById(marks.getAttribute("aria-describedby")!)?.textContent).toBe("Show marks");
    await user.click(screen.getByRole("radio", { name: "All" }));
    expect(screen.getByRole("radio", { name: "All" })).toHaveProperty("ariaChecked", "true");
  });

  it("closes as its control is pressed from the keyboard, a chip's Enter included", async () => {
    const user = setup();
    const screen = renderInSurface(<Tools />);
    const all = screen.getByRole("radio", { name: "All" });
    await keyFocus(user, all);
    expect(open(screen).map((tip) => tip.textContent)).toEqual(["Select every Instance"]);
    await user.keyboard("{Enter}");
    expect(all).toHaveProperty("ariaChecked", "true");
    expect(open(screen)).toEqual([]);
    const marks = screen.getByRole("button", { name: "Marks" });
    await keyFocus(user, marks);
    expect(open(screen)).toHaveLength(1);
    await user.keyboard(" ");
    expect(marks).toHaveProperty("ariaPressed", "true");
    expect(open(screen)).toEqual([]);
  });

  it("opens on hover after its delay", async () => {
    // UI SDK's tooltips share a warm spell: for 400ms after one closes, by `performance.now()`,
    // the next opens at once (core's popup-features.js, `warmFor`). The tests before this one
    // close theirs as they end, so it waits the spell out, and fakes the timers alone: a faked
    // `performance.now()` starts again at 0, which reads as still warm.
    await new Promise((resolve) => setTimeout(resolve, 450));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    try {
      const user = userEvent.setup({ document, advanceTimers: vi.advanceTimersByTime });
      const screen = renderInSurface(<Tools />);
      await user.hover(screen.getByRole("button", { name: "Hide" }));
      expect(open(screen)).toEqual([]);
      await act(async () => vi.advanceTimersByTime(1000));
      expect(open(screen).map((tip) => tip.textContent)).toEqual(["Hide Loupe (Alt+Shift+L)"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves in the host's document no live region, and only UI SDK's two documented styles", async () => {
    // As Popover's test: UI SDK's `ui-sdk-hidden` and `ui-sdk-popover-reset`, in its lowest
    // layer, matching only `data-slot` elements. A new one fails here, as does an announcement.
    const user = setup();
    const before = [...document.body.children].length;
    const screen = renderInSurface(<Tools />);
    await keyFocus(user, screen.getByRole("button", { name: "Marks" }));
    await user.keyboard("{Enter}");
    expect(document.querySelectorAll("[aria-live], [role=status], [role=alert]")).toHaveLength(0);
    // Only the surface's own host was added to the body.
    expect([...document.body.children].length).toBe(before + 1);
    const styles = [...document.querySelectorAll<HTMLStyleElement>("style[id^='ui-sdk-']")];
    const adopted = (document.adoptedStyleSheets ?? []).flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText));
    expect(styles.map((style) => style.id).sort()).toEqual(["ui-sdk-hidden", "ui-sdk-popover-reset"]);
    for (const text of [...styles.map((style) => style.textContent ?? ""), ...adopted]) {
      expect(text, text).toMatch(/^\s*@layer ui-sdk\s*\{\s*:where\(\[data-slot/);
    }
  });

  it("passes axe, open and closed, in light and dark", async () => {
    for (const theme of ["light", "dark"] as const) {
      const user = setup();
      const screen = renderInSurface(<Tools />, { theme });
      expect(await axeViolations(screen.host)).toEqual([]);
      await keyFocus(user, screen.getByRole("radio", { name: "One" }));
      expect(open(screen)).toHaveLength(1);
      expect(await axeViolations(screen.host)).toEqual([]);
      cleanup();
    }
  });
});
