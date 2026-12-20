// @vitest-environment jsdom
// PropRow, by role, inside a real shadow root (ADR 0003): a prop's row as `panelView()`
// decided it. Its change's number, name and tags on the line, and what a changed prop was; the
// change line where no control shows the new value; chips, a switch or a one-line field, each
// writing through its callbacks; Reset, which keeps focus in the row; the holding notice; and
// who keeps their own value.

import { userEvent } from "@testing-library/user-event";
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AlignIcon,
  BracesIcon,
  CircleSlashIcon,
  DropIcon,
  FocusIcon,
  HalfCircleIcon,
  LayerIcon,
  ResizeIcon,
  SideIcon,
  SlidersIcon,
  StateIcon,
  ToggleIcon,
  TypeIcon,
} from "@loupe/ui";
import type { PropGlyph, PropItem } from "../view.js";
import { axeViolations, cleanup, glyphMarkup, renderInSurface, tooltipWords } from "../testing.fixture.js";
import { expectPatternCss } from "../css.fixture.js";
import { CHILDREN, DISABLED, GLYPH_ITEMS, OPEN, PROP_ITEMS, SIZE, SIZE_AT_SCOPE, SWITCH_AT_SCOPE, SWITCH_CHANGED, ICON_AT_SCOPE, TONE_AT_SCOPE, TYPE_INSPECT_ONLY, VARIANT, WORDS } from "../samples.js";
import { PropRow, type PropRowProps } from "./prop-row.js";
import CSS from "./prop-row.css?inline";

afterEach(cleanup);

const setup = () => userEvent.setup({ document });

function draw(item: PropItem, props: Partial<PropRowProps> = {}) {
  const calls = { onSet: vi.fn(), onText: vi.fn(), onReset: vi.fn(), onSelect: vi.fn(), onHover: vi.fn() };
  const screen = renderInSurface(<PropRow item={item} words={WORDS.inspector} {...calls} {...props} />);
  return { screen, ...calls };
}

/** What each kind draws, at 18. */
const EXPECTED: Record<PropGlyph, ReactNode> = {
  size: <ResizeIcon size={18} />,
  variant: <HalfCircleIcon size={18} />,
  colour: <DropIcon size={18} />,
  off: <CircleSlashIcon size={18} />,
  focus: <FocusIcon size={18} />,
  text: <TypeIcon size={18} />,
  state: <StateIcon size={18} />,
  toggle: <ToggleIcon size={18} />,
  align: <AlignIcon size={18} />,
  side: <SideIcon size={18} />,
  layer: <LayerIcon size={18} />,
  code: <BracesIcon size={18} />,
  other: <SlidersIcon size={18} />,
};

describe("PropRow", () => {
  it("draws the glyph `panelView()` decided, each kind its own", () => {
    const items = [...PROP_ITEMS, ...GLYPH_ITEMS];
    expect(new Set(items.map((item) => item.glyph))).toEqual(new Set(Object.keys(EXPECTED)));
    const drawn = items.map((item) => {
      const one = draw(item).screen;
      const glyph = one.shadow.querySelector("[data-row-glyph]")?.innerHTML;
      one.unmount();
      return [item.glyph, glyph];
    });
    expect(drawn).toEqual(items.map((item) => [item.glyph, glyphMarkup(EXPECTED[item.glyph])]));
    expect(new Set(drawn.map(([, glyph]) => glyph)).size).toBe(items.length);
  });

  it("reads its line in order: the change's number, then the name; under it, the way back to what it was; its glyph hidden", () => {
    const { screen } = draw(VARIANT);
    const row = screen.shadow.querySelector<HTMLElement>("[data-prop=variant]") as HTMLElement;
    expect([row.getAttribute("data-row"), row.hasAttribute("data-overridden")]).toEqual(["inset", true]);
    expect(row.querySelector("[data-row-glyph]")?.getAttribute("aria-hidden")).toBe("true");
    const badge = screen.getByRole("img", { name: "Change 2" });
    expect([badge.hasAttribute("data-badge"), row.querySelector("[data-row-line]")?.firstElementChild === badge]).toEqual([true, true]);
    // What it was and the way back are one action under the name, saying the value, named by the prop after it.
    const reset = screen.getByRole("button", { name: 'Reset to "ghost" for variant' });
    expect([reset.hasAttribute("data-icon-only"), reset.textContent, reset.hasAttribute("data-prop-back"), reset.hasAttribute("data-wrap")]).toEqual([false, 'Reset to "ghost"', true, true]);
    expect(row.querySelector("[data-row-line]")?.contains(reset)).toBe(false);
    // The chips show what it is, so no change line, and no "was" on its own.
    expect([screen.queryByTestId("change"), screen.queryByTestId("was")]).toEqual([null, null]);
  });

  it("reads both values on the change line where no control shows the new one, Reset a glyph at the line's end", () => {
    const refused = draw({ ...VARIANT, control: null }).screen;
    const glyph = refused.getByRole("button", { name: "Reset variant" });
    expect([glyph.hasAttribute("data-icon-only"), tooltipWords(glyph), refused.shadow.querySelector("[data-row-line]")?.contains(glyph)]).toEqual([true, "Reset", true]);
    cleanup();
    const suspended: PropItem = { ...VARIANT, control: null, reset: null };
    const { screen } = draw(suspended);
    expect(screen.getByTestId("change").textContent).toBe('"ghost" → "outline"');
    expect(screen.queryByTestId("was")).toBeNull();
    cleanup();
    expect(draw({ ...suspended, wider: true, source: "from All on page" }).screen.getByTestId("change").textContent).toBe('"ghost" → "outline" · from All on page');
  });

  it("says nothing was on a row the app's value shows", () => {
    const { screen } = draw(DISABLED);
    expect(screen.queryByTestId("was")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("leaves a changed true/false prop's line to its name and switch, the way back under the name", () => {
    const { screen } = draw(SWITCH_CHANGED);
    const line = screen.shadow.querySelector("[data-row-line]")!;
    const reset = screen.getByRole("button", { name: "Reset to false for focusableWhenDisabled" });
    expect([reset.textContent, line.contains(reset)]).toEqual(["Reset to false", false]);
    expect(line.lastElementChild?.contains(screen.getByRole("switch"))).toBe(true);
    expect([line.querySelector("[data-prop-reset]"), line.querySelector("[data-row-meta]")]).toEqual([null, null]);
  });

  it("puts a changed, differing switch's counts under the way back, both under the line", () => {
    const { screen } = draw(SWITCH_AT_SCOPE);
    const counts = screen.getByTestId("counts");
    expect(counts.textContent).toBe("true\u00a03\u00a0· false\u00a01");
    const reset = screen.getByRole("button", { name: "Reset to false for focusableWhenDisabled" });
    expect(reset.compareDocumentPosition(counts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.shadow.querySelector("[data-row-line]")!.contains(counts)).toBe(false);
    cleanup();
    // Unchanged, they go under it too: a scope's counts always do.
    const unchanged = draw({ ...SWITCH_AT_SCOPE, change: null, overridden: false, key: null, reset: null }).screen;
    expect(unchanged.shadow.querySelector("[data-row-line]")!.contains(unchanged.getByTestId("counts"))).toBe(false);
  });

  it("leaves a held switch's Reset a glyph alone in its notice", () => {
    const { screen } = draw({ ...OPEN, control: SWITCH_CHANGED.control });
    const reset = screen.getByRole("button", { name: "Reset open" });
    expect(screen.getByTestId("held").contains(reset)).toBe(true);
    expect([reset.hasAttribute("data-icon-only"), tooltipWords(reset), reset.textContent]).toEqual([true, "Reset", "Reset open"]);
  });

  it("marks a held State prop with nothing before its name: its tag and its notice say it", () => {
    const { screen } = draw(OPEN);
    expect(screen.queryByRole("img")).toBeNull();
    const line = screen.shadow.querySelector("[data-row-line]")!;
    expect(line.firstElementChild?.hasAttribute("data-row-name")).toBe(true);
    expect([screen.getByText("State prop"), screen.getByTestId("held")].every((said) => said.isConnected)).toBe(true);
  });

  it("names where a value comes from only when it comes from a wider scope, with what it was where no way back is here", () => {
    const wider = draw(SIZE).screen;
    expect([wider.getByTestId("source").textContent, wider.getByTestId("was").textContent]).toEqual(['from All in MemberRowMenu · was "md"', 'was "md"']);
    cleanup();
    expect(draw(VARIANT).screen.queryByTestId("source")).toBeNull();
  });

  it("offers a closed set as chips, the app's value and the default said with each, and writes the one chosen", async () => {
    const user = setup();
    const { screen, onSet } = draw(VARIANT);
    const group = screen.getByRole("radiogroup", { name: "variant" });
    expect(group).toBeTruthy();
    expect(screen.getByRole("radio", { checked: true }).textContent).toBe("outline");
    expect(screen.getByRole("radio", { name: /^ghost.*the app’s value/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /^solid.*the design system’s default/ })).toBeTruthy();
    // Arrow keys move, Space chooses: one write, not one per key.
    screen.getByRole("radio", { checked: true }).focus();
    await user.keyboard("{ArrowRight}");
    expect(onSet).not.toHaveBeenCalled();
    await user.keyboard(" ");
    expect(onSet).toHaveBeenCalledWith(VARIANT.reset?.write, "link");
  });

  it("resets through its callback, and hands focus to the row's own control", async () => {
    const user = setup();
    const { screen, onReset } = draw(VARIANT);
    await user.click(screen.getByRole("button", { name: 'Reset to "ghost" for variant' }));
    expect(onReset).toHaveBeenCalledWith(VARIANT.reset?.write);
    expect(screen.shadow.activeElement).toBe(screen.getByRole("radio", { checked: true }));
  });

  it("hands focus to a row's field when it has no chips", async () => {
    const user = setup();
    const { screen } = draw(CHILDREN);
    await user.click(screen.getByRole("button", { name: 'Reset to "Remove" for children' }));
    expect(screen.shadow.activeElement).toBe(screen.getByRole("textbox", { name: "children" }));
  });

  it("draws a true/false prop as a switch, which writes true or false", async () => {
    const user = setup();
    const { screen, onSet } = draw(DISABLED);
    const toggle = screen.getByRole("switch", { name: "disabled" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByRole("radiogroup")).toBeNull();
    await user.click(toggle);
    expect(onSet).toHaveBeenCalledWith(expect.objectContaining({ prop: "disabled" }), true);
  });

  it("gives label text a one-line field named by the prop, says it is empty, and passes what is typed", async () => {
    const user = setup();
    const { screen, onText } = draw(CHILDREN);
    // Named as the row shows the prop, and described by its label, which the row keeps in its tooltip.
    const field = screen.getByRole("textbox", { name: "children", description: "Text" });
    expect(screen.getByTitle("Text").textContent).toBe("children");
    expect(screen.getByRole("button", { name: 'Reset to "Remove" for children' }).textContent).toBe('Reset to "Remove"');
    expect(screen.getByTestId("empty").textContent).toBe("empty");
    await user.click(field);
    await user.keyboard("Hi{Enter}");
    expect(onText).toHaveBeenLastCalledWith(expect.objectContaining({ prop: "children" }), "Hi");
    expect((field as HTMLTextAreaElement).value).toBe("Hi");
  });

  it("keeps label text to one line in the field itself, as the view's rule writes it", async () => {
    const { screen, onText } = draw(CHILDREN, { oneLine: (text) => text.replace(/\r\n|\r|\n/g, " ") });
    const field = screen.getByRole("textbox", { name: "children" }) as HTMLTextAreaElement;
    act(() => field.focus());
    // A paste: the browser puts the text in, line break and all, then says so.
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, "Bianca\nSouza");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onText).toHaveBeenLastCalledWith(expect.objectContaining({ prop: "children" }), "Bianca Souza");
    expect(field.value).toBe("Bianca Souza");
  });

  it("says why a held State prop can't change here, holds its notice, and puts Reset in it", async () => {
    const user = setup();
    const { screen, onReset } = draw(OPEN);
    expect(screen.getByText("State prop")).toBeTruthy();
    expect(screen.getByTestId("state-only").textContent).toBe("A State prop changes per Instance.");
    const held = screen.getByTestId("held");
    expect(held.textContent).toContain("Your Override holds this at true; the app tried to set false.");
    expect(held.querySelectorAll("code")).toHaveLength(2);
    const reset = screen.getByRole("button", { name: "Reset open" });
    expect(held.contains(reset)).toBe(true);
    await user.click(reset);
    expect(onReset).toHaveBeenCalledWith(OPEN.reset?.write);
    expect(screen.getByTestId("current").textContent).toBe("App value: false");
  });

  it("counts a scope's values no chip counts under its line, each held to its count", () => {
    const { screen } = draw(ICON_AT_SCOPE);
    expect(screen.getByTestId("counts").textContent).toBe('"bot"\u00a01\u00a0· "messages"\u00a01\u00a0· "bookOpen"\u00a01\u00a0· "lifeBuoy"\u00a01\u00a0· "send"\u00a01');
    expect(screen.getByTestId("counts").matches("[data-prop-counts]")).toBe(true);
    expect(screen.shadow.querySelector("[data-row-line]")!.contains(screen.getByTestId("counts"))).toBe(false);
  });

  it("leaves the counts to chips that count every member, and selects the one that keeps its own value", async () => {
    const user = setup();
    const { screen, onSelect, onHover } = draw(TONE_AT_SCOPE);
    expect(screen.queryByTestId("counts")).toBeNull();
    const keeping = screen.getByRole("button", { name: "1 of 4 keeps its own value" });
    await user.hover(keeping);
    expect(onHover).toHaveBeenLastCalledWith(["dani"]);
    await user.click(keeping);
    expect(onSelect).toHaveBeenCalledWith("dani");
    await user.unhover(keeping);
    expect(onHover).toHaveBeenLastCalledWith([]);
  });

  it("marks a value only some Instances hold, said with the chip, and what a scope's change was where its counts stood", () => {
    const { screen } = draw(SIZE_AT_SCOPE);
    const some = screen.getByRole("radio", { name: /^lg\s*1\s*, on some$/ });
    expect([some.hasAttribute("data-mixed"), some.getAttribute("title")]).toEqual([true, '"lg": on some']);
    expect(screen.getByRole("radio", { checked: true }).hasAttribute("data-mixed")).toBe(false);
    expect([screen.getByRole("button", { name: 'Reset to "md" for size' }).textContent, screen.queryByTestId("counts")]).toEqual(['Reset to "md"', null]);
  });

  it("sets an Inspect only prop as a pair, with no glyph, its value and why", () => {
    const { screen } = draw(TYPE_INSPECT_ONLY, { variant: "pair" });
    const row = screen.shadow.querySelector<HTMLElement>("[data-prop=type]") as HTMLElement;
    expect([row.getAttribute("data-row"), row.querySelector("[data-row-glyph]")]).toEqual(["pair", null]);
    expect(screen.getByTitle(WORDS.inspector.defaultTitle).textContent).toBe('"button"');
    // The reason sits under the name, in its column, with no tooltip of its own: what it means is the name's tooltip, over both.
    const why = screen.getByText("set by the library");
    expect([why.hasAttribute("data-prop-reason"), why.hasAttribute("title"), why.hasAttribute("data-tag-variant")]).toEqual([true, false, false]);
    expect(why.parentElement?.hasAttribute("data-row-name")).toBe(true);
    expect(row.querySelector("[data-row-meta]")).toBeNull();
    expect(row.querySelector("[data-row-name]")?.getAttribute("title")).toBe("The library sets it on every Button.");
  });

  it("passes axe in every sample", async () => {
    const calls = { onSet: () => {}, onText: () => {}, onReset: () => {}, onSelect: () => {}, onHover: () => {} };
    const screen = renderInSurface(
      <>
        {[...PROP_ITEMS, SWITCH_CHANGED, SWITCH_AT_SCOPE, TONE_AT_SCOPE, SIZE_AT_SCOPE].map((item) => (
          <PropRow key={item.name} item={item} words={WORDS.inspector} {...calls} />
        ))}
        <PropRow item={TYPE_INSPECT_ONLY} variant="pair" words={WORDS.inspector} {...calls} />
      </>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("PropRow's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    // Reset, and what a prop was, are `changed-text`, as the change line's old value is.
    expect(CSS).toContain("[data-prop-reset] { color: var(--changed-text); }");
    expect(CSS).toContain("[data-prop-from] { font: var(--font-mono-small); color: var(--changed-text); }");
    // A prop changed here is washed amber, and carries the changed dot; its field's edge stays Field's.
    expect(CSS).toContain("[data-prop][data-overridden] { background: var(--changed-wash); }");
    expect(CSS).toContain("[data-prop][data-overridden] [data-row-name]::after");
    expect(CSS).not.toContain("[data-field-control]");
  });
});
