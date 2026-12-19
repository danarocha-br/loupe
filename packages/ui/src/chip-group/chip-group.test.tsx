// @vitest-environment jsdom
// ChipGroup, by role, inside a real shadow root (ADR 0003): one tab stop, arrows that
// move without choosing, Space and Enter that choose, Escape left to the app, and
// the marks drawn through state attributes.

import { userEvent } from "@testing-library/user-event";
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_STYLESHEET as STYLESHEET } from "../surface/index.js";
import { axeViolations, cleanup, renderInSurface } from "../surface/render.fixture.js";
import { Chip, ChipGroup, chipGroupController, focusChipGroup } from "./chip-group.js";
import CSS from "./chip-group.css?inline";

afterEach(cleanup);

const SIZES = ["sm", "md", "lg"];

/** A group the way a caller keeps it: the value is the caller's, chosen through `onChoose`. */
function Sizes({ initial = null, onChoose = () => {} }: { initial?: string | null; onChoose?(value: string): void }) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <ChipGroup
      label="size"
      value={value}
      onChoose={(next) => {
        onChoose(next);
        setValue(next);
      }}
    >
      {SIZES.map((size) => (
        <Chip key={size} value={size}>
          {size}
        </Chip>
      ))}
    </ChipGroup>
  );
}

const setup = () => userEvent.setup({ document });

describe("ChipGroup", () => {
  it("is a named radio group of chips, with the chosen one checked", () => {
    const screen = renderInSurface(<Sizes initial="md" />);
    const group = screen.getByRole("radiogroup", { name: "size" });
    expect(group).toBeTruthy();
    expect(screen.getAllByRole("radio").map((radio) => radio.textContent)).toEqual(SIZES);
    expect(screen.getByRole("radio", { checked: true }).textContent).toBe("md");
    expect(screen.getAllByRole("radio", { checked: false }).map((radio) => radio.textContent)).toEqual(["sm", "lg"]);
  });

  it("checks none while the value is decided elsewhere, and keeps one tab stop on the first chip", () => {
    const screen = renderInSurface(<Sizes />);
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
    expect(screen.getAllByRole("radio").map((radio) => radio.tabIndex)).toEqual([0, -1, -1]);
  });

  it("holds the tab stop on the checked chip, and moves it as focus moves", async () => {
    // user-event's Tab doesn't walk into a shadow root: the stop is read from `tabIndex`.
    const user = setup();
    const screen = renderInSurface(<Sizes initial="lg" />);
    const stops = () => screen.getAllByRole("radio").map((radio) => radio.tabIndex);
    expect(stops()).toEqual([-1, -1, 0]);
    screen.getByRole("radio", { name: "lg" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(stops()).toEqual([-1, 0, -1]);
  });

  it("moves focus with the arrow keys without choosing, and wraps (manual activation)", async () => {
    const user = setup();
    const chosen = vi.fn();
    const screen = renderInSurface(<Sizes initial="sm" onChoose={chosen} />);
    screen.getByRole("radio", { name: "sm" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.shadow.activeElement).toBe(screen.getByRole("radio", { name: "md" }));
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.shadow.activeElement).toBe(screen.getByRole("radio", { name: "sm" }));
    await user.keyboard("{ArrowLeft}");
    expect(screen.shadow.activeElement).toBe(screen.getByRole("radio", { name: "lg" }));
    expect(chosen).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { checked: true }).textContent).toBe("sm");
  });

  it("chooses the focused chip with Space or Enter", async () => {
    const user = setup();
    const chosen = vi.fn();
    const screen = renderInSurface(<Sizes initial="sm" onChoose={chosen} />);
    screen.getByRole("radio", { name: "sm" }).focus();
    await user.keyboard("{ArrowRight} ");
    expect(chosen).toHaveBeenLastCalledWith("md");
    expect(screen.getByRole("radio", { checked: true }).textContent).toBe("md");
    await user.keyboard("{ArrowRight}{Enter}");
    expect(chosen).toHaveBeenLastCalledWith("lg");
    expect(chosen).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("radio", { checked: true }).textContent).toBe("lg");
  });

  it("chooses on a click, the checked chip again included", async () => {
    const user = setup();
    const chosen = vi.fn();
    const screen = renderInSurface(<Sizes initial="sm" onChoose={chosen} />);
    await user.click(screen.getByRole("radio", { name: "lg" }));
    expect(chosen.mock.calls).toEqual([["lg"]]);
    // A select tool pressed again stops picking: the press means something though nothing changes.
    await user.click(screen.getByRole("radio", { name: "lg" }));
    expect(chosen.mock.calls).toEqual([["lg"], ["lg"]]);
  });

  it("chooses through a write to its API, a controller's or an agent's, and leaves the value to the caller", () => {
    const chosen = vi.fn();
    const screen = renderInSurface(<Sizes initial="sm" onChoose={chosen} />);
    const controller = chipGroupController(screen.getByRole("radiogroup", { name: "size" }));
    // Cancelled for the caller to decide, the write answers false, and still reaches it.
    let done: boolean | undefined;
    act(() => void (done = controller?.setValue("lg")));
    expect([done, chosen.mock.calls]).toEqual([false, [["lg"]]]);
    expect(screen.getByRole("radio", { checked: true }).textContent).toBe("lg");
  });

  it("is focused from outside where Tab would land: the checked chip, the first while none is, or where focus last moved", async () => {
    const user = setup();
    const checked = renderInSurface(<Sizes initial="lg" />);
    const sizes = checked.getByRole("radiogroup", { name: "size" });
    expect(focusChipGroup(sizes)).toBe(true);
    expect(checked.shadow.activeElement).toBe(checked.getByRole("radio", { name: "lg" }));
    // An arrow moves the tab stop with focus, though lg stays checked.
    await user.keyboard("{ArrowLeft}");
    (checked.shadow.activeElement as HTMLElement).blur();
    expect(focusChipGroup(sizes)).toBe(true);
    expect(checked.shadow.activeElement).toBe(checked.getByRole("radio", { name: "md" }));
    checked.unmount();

    const none = renderInSurface(<Sizes />);
    const group = none.getByRole("radiogroup", { name: "size" });
    expect(focusChipGroup(group)).toBe(true);
    expect(none.shadow.activeElement).toBe(none.getByRole("radio", { name: "sm" }));
    // Anything else isn't a group: the caller falls back.
    expect(focusChipGroup(none.getByRole("radio", { name: "md" }))).toBe(false);
    expect(focusChipGroup(null)).toBe(false);
    none.unmount();
    expect(focusChipGroup(group)).toBe(false);
  });

  it("leaves Escape to the app: not prevented, not stopped, nothing chosen", async () => {
    const user = setup();
    const chosen = vi.fn();
    const heard: KeyboardEvent[] = [];
    const listen = (event: KeyboardEvent) => heard.push(event);
    window.addEventListener("keydown", listen);
    try {
      const screen = renderInSurface(<Sizes initial="sm" onChoose={chosen} />);
      screen.getByRole("radio", { name: "md" }).focus();
      await user.keyboard("{Escape}");
      expect(heard.map((event) => [event.key, event.defaultPrevented])).toEqual([["Escape", false]]);
      expect(chosen).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", listen);
    }
  });

  it("draws its marks as state attributes, and says what they mean", () => {
    const screen = renderInSurface(
      <ChipGroup label="variant" value="ghost" onChoose={() => {}}>
        <Chip value="solid" appValue description="the app’s value">
          solid
        </Chip>
        <Chip value="ghost" count={3}>
          ghost
        </Chip>
        <Chip value="link" isDefault description="the design system’s default">
          link
        </Chip>
        <Chip value="text" mixed count={2} description="on some">
          text
        </Chip>
      </ChipGroup>,
    );
    const [solid, ghost, link, text] = screen.getAllByRole("radio") as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    expect(ghost.hasAttribute("data-checked")).toBe(true);
    expect(solid.hasAttribute("data-unchecked")).toBe(true);
    expect(solid.hasAttribute("data-app-value")).toBe(true);
    expect(link.hasAttribute("data-default")).toBe(true);
    expect(text.hasAttribute("data-mixed")).toBe(true);
    expect(ghost.querySelector('[data-part="count"]')?.textContent).toBe("3");
    expect(text.querySelector('[data-part="count"]')?.textContent).toBe("2");
    // A mark is seen, not read twice: the description says it, and no chip draws a word of its own.
    expect(screen.getByRole("radio", { name: "solid , the app’s value" })).toBe(solid);
    expect(screen.getByRole("radio", { name: "link , the design system’s default" })).toBe(link);
    expect(screen.getByRole("radio", { name: /^text\s*2\s*, on some$/ })).toBe(text);
    expect(solid.querySelector('[data-part="tag"]')).toBeNull();
    expect(solid.textContent).toBe("solid, the app’s value");
  });

  it("marks the design system's default the same on a chosen chip as on a plain one", () => {
    const screen = renderInSurface(
      <ChipGroup label="variant" value="link" onChoose={() => {}}>
        <Chip value="solid" isDefault>
          solid
        </Chip>
        <Chip value="link" isDefault>
          link
        </Chip>
      </ChipGroup>,
    );
    const [plain, chosen] = screen.getAllByRole("radio") as [HTMLElement, HTMLElement];
    expect([plain, chosen].map((chip) => chip.hasAttribute("data-default"))).toEqual([true, true]);
    expect(plain.hasAttribute("data-checked")).toBe(false);
    expect(chosen.hasAttribute("data-checked")).toBe(true);
  });

  it("has no `tag` or `dot`: the app's value and the default are marks of their own", () => {
    const screen = renderInSurface(
      <ChipGroup label="variant" value="a" onChoose={() => {}}>
        {/* @ts-expect-error `tag` was the annotation after the label; `appValue` rings the chip instead. */}
        <Chip value="a" tag="app">
          a
        </Chip>
        {/* @ts-expect-error `dot` became `isDefault`. */}
        <Chip value="b" dot>
          b
        </Chip>
      </ChipGroup>,
    );
    const chips = screen.getAllByRole("radio");
    expect(chips.map((chip) => chip.textContent)).toEqual(["a", "b"]);
    for (const chip of chips) expect(["data-tagged", "data-dotted", "data-app-value", "data-default"].filter((name) => chip.hasAttribute(name))).toEqual([]);
  });

  it("draws a bare group's chips as their caller's own: label contents, no option chip variant", () => {
    const screen = renderInSurface(
      <ChipGroup variant="bare" label="tool" value="one" onChoose={() => {}}>
        <Chip value="one" data-armed="">
          <span data-icon="">i</span>
        </Chip>
        <Chip value="two">
          <span data-icon="">ii</span>
        </Chip>
      </ChipGroup>,
    );
    expect(screen.getByRole("radiogroup", { name: "tool" }).getAttribute("data-variant")).toBe("bare");
    const [one, two] = screen.getAllByRole("radio") as [HTMLElement, HTMLElement];
    expect(one.hasAttribute("data-checked")).toBe(true);
    expect(one.getAttribute("data-armed")).toBe("");
    expect(two.hasAttribute("data-armed")).toBe(false);
    expect(one.querySelector('[data-part="label"]')).toBeTruthy();
  });

  it("says a choice is on its way on the group, and keeps the chips usable", () => {
    const screen = renderInSurface(
      <ChipGroup label="plan" value={null} busy onChoose={() => {}}>
        <Chip value="free">Free</Chip>
        <Chip value="pro">Pro</Chip>
      </ChipGroup>,
    );
    expect(screen.getByRole("radiogroup", { name: "plan" }).getAttribute("aria-busy")).toBe("true");
    expect(screen.getAllByRole("radio").every((radio) => !(radio as HTMLButtonElement).disabled)).toBe(true);
  });

  it("passes axe, checked and with nothing checked", async () => {
    const checked = renderInSurface(<Sizes initial="md" />);
    expect(await axeViolations(checked.host)).toEqual([]);
    checked.unmount();
    const none = renderInSurface(<Sizes />);
    expect(await axeViolations(none.host)).toEqual([]);
  });
});

describe("ChipGroup's travelling fill", () => {
  it("leaves nothing in the group where nothing can move", async () => {
    const user = setup();
    const screen = renderInSurface(<Sizes initial="sm" />);
    const group = screen.getByRole("radiogroup", { name: "size" });
    await user.click(screen.getByRole("radio", { name: "lg" }));
    expect(group.querySelector("[data-chip-fill]")).toBeNull();
    expect(group.hasAttribute("data-filling")).toBe(false);
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("ChipGroup's CSS", () => {
  it("sits in the primitives layer of the stylesheet the surface adopts", () => {
    const screen = renderInSurface(<Sizes />);
    const sheet = [...screen.shadow.querySelectorAll("style")].map((style) => style.textContent).join("");
    expect(sheet).toBe(STYLESHEET);
    expect(STYLESHEET.startsWith("@layer ui-sdk, tokens, primitives, patterns;")).toBe(true);
    const at = STYLESHEET.indexOf(CSS);
    expect(at).toBeGreaterThan(STYLESHEET.indexOf("@layer primitives {"));
    expect(at).toBeLessThan(STYLESHEET.indexOf("@layer patterns"));
  });

  it("names states, not Loupe's classes or ARIA", () => {
    const selectors = CSS.replace(/\/\*[\s\S]*?\*\//g, "")
      .split("{")
      .map((chunk) => chunk.split("}").pop()?.trim() ?? "")
      .filter((selector) => selector && !selector.startsWith("@"));
    expect(selectors.length).toBeGreaterThan(5);
    for (const selector of selectors) {
      expect(selector, selector).not.toMatch(/(^|[\s>+~,(])\.[a-z]/i);
      expect(selector, selector).not.toMatch(/aria-/);
    }
    expect(CSS).toContain("[data-checked]");
    // Focus is the surface's ring and halo: no ring of its own but under forced colours.
    expect(CSS.replace(/@media \(forced-colors: active\)[\s\S]*$/, "")).not.toMatch(/\[data-chip\]:focus-visible/);
  });

  it("takes its values from the tokens: no px font sizes, no literal colours", () => {
    expect(CSS).not.toMatch(/font(-size)?: *\d/);
    expect(CSS).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(CSS).toContain("var(--font-small)");
  });

  /** The declarations of the rules whose selector holds `selector`, outside the forced-colours block. */
  const body = (selector: string, css = CSS.split("@media (forced-colors: active)")[0] as string) =>
    [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}@]+)\{([^{}]*)\}/g)]
      .filter((rule) => (rule[1] as string).split(",").some((one) => one.trim() === selector))
      .map((rule) => rule[2] as string)
      .join(" ");

  it("draws a chip 28px at Small, and a chosen one in `chosen` at the same weight", () => {
    const chip = body('[data-variant="chips"] [data-chip]');
    expect(chip).toContain("min-height: var(--height-md)");
    expect(chip).toContain("border-radius: var(--radius-md)");
    expect(chip).toContain("font: var(--font-small)");
    const chosen = body('[data-variant="chips"] [data-chip][data-checked]');
    expect(chosen).toContain("background: var(--chosen)");
    expect(chosen).toContain("color: var(--on-chosen)");
    // One weight across its states: the state is the fill's, so nothing reflows.
    expect(chosen).not.toMatch(/font/);
    expect(chip).toContain("background: var(--sunk)");
  });

  // jsdom lays nothing out, so the rules are read. A chip sized from nothing (flex: 1) let each squeeze to its
  // narrowest, breaking "Off" into "Of f"; the chip sits at its own width and the group wraps them.
  it("keeps a chip's words whole: it sits at its own width, never narrows past a word, and breaks a longer one in itself", () => {
    const chip = body('[data-variant="chips"] [data-chip]');
    expect(chip).toContain("flex: none");
    expect(chip).toContain("min-width: auto");
    expect(chip).toContain("max-width: 100%");
    expect(body('[data-variant="chips"] [data-part="label"]')).toContain("overflow-wrap: break-word");
  });

  it("rings the app's value dashed in `changed`, and puts the default's dot in `on-chosen-muted` once chosen", () => {
    const app = body('[data-variant="chips"] [data-chip][data-app-value]:not([data-checked])');
    expect(app).toContain("border: 1px dashed var(--changed)");
    expect(app).toContain("color: var(--changed-text)");
    expect(body('[data-variant="chips"] [data-chip][data-default]::after')).toContain("background: var(--default)");
    expect(body('[data-variant="chips"] [data-chip][data-default][data-checked]::after')).toContain("background: var(--on-chosen-muted)");
  });

  it("draws `mixed` in its fill and ring at the plain weight, and a count in Mono Small", () => {
    const mixed = body('[data-variant="chips"] [data-chip][data-mixed]:not([data-checked])');
    expect(mixed).toContain("background: var(--mixed)");
    expect(mixed).toContain("border-color: var(--mixed-edge)");
    // One weight in every state, mixed too: pressing it moves nothing.
    expect(mixed).not.toMatch(/font/);
    expect(body('[data-variant="chips"] [data-part="count"]')).toContain("font: var(--font-mono-small)");
    expect(body('[data-variant="chips"] [data-chip][data-checked] [data-part="count"]')).toContain("color: var(--on-chosen-muted)");
  });

  it("lays a bare chip's label out as the chip's own children", () => {
    expect(body('[data-variant="bare"] [data-part="label"]')).toContain("display: contents");
  });

  it("names none of the retired colours or the old radius, and no annotation type", () => {
    expect(CSS).not.toMatch(/--(shown|on-shown|shown-edge|sunk-hover|field-edge|radius-chip|font-annotation|tracking-annotation)\b/);
    expect(CSS).not.toMatch(/data-(tagged|dotted)|data-part="tag"/);
  });

  it("draws forced colours apart: a plain ring solid, the app's value dashed, `mixed` dotted, chosen Highlight, a bare checked chip outlined", () => {
    const forced = (CSS.split("@media (forced-colors: active)")[1] as string).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(forced).toMatch(/\[data-chip\] \{ border: 1px solid ButtonText; \}/);
    expect(forced).toMatch(/\[data-app-value\]:not\(\[data-checked\]\) \{ border: 1px dashed ButtonText; \}/);
    expect(forced).toMatch(/\[data-mixed\]:not\(\[data-checked\]\) \{ border: 1px dotted ButtonText; \}/);
    expect(forced).toMatch(/\[data-chip\]\[data-checked\] \{ forced-color-adjust: none; background: Highlight; color: HighlightText;/);
    expect(forced).toMatch(/\[data-chip\]\[data-checked\] \[data-part="count"\] \{ color: inherit; \}/);
    expect(forced).toMatch(/\[data-variant="bare"\] \[data-chip\]\[data-checked\] \{ outline: 2px solid ButtonText; outline-offset: -2px; \}/);
    expect(forced).toMatch(/\[data-variant="bare"\] \[data-chip\]\[data-armed\] \{ outline-color: Highlight; \}/);
  });
});
