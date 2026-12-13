// @vitest-environment jsdom
// The board cursor (cursor.ts, focus.tsx), as a keyboard reader uses it: the view opens with focus
// on the light board, its cursor on the outermost part and nothing pinned; each board one tab
// stop, named, where ↓ and ↑ walk the parts in the tree's order, → goes into a part, ← out of it,
// Home and End to the first and last, each move said in the status region; Enter or Space pins.
// Letter keys (P, ?) act on a board alone, never in the component; `?` lists every key. jsdom
// lays nothing out (every box is 0 by 0) and counts every focus as the keyboard's.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, CheckIcon, Collapsible, CollapsiblePanel, CollapsibleTrigger, Row, RowName } from "../../../src/index.js";
import { Example, type Page, Workbench } from "../index.js";
import { inTreeOrder, moved } from "./cursor.js";
import { chipName, freshView, halfOf } from "./view.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pressed = vi.fn();

/**
 * A page with one example, whose parts in the tree's order are: Collapsible, CollapsibleTrigger, CheckIcon,
 * CollapsiblePanel, Button, Row, Row › glyph, CheckIcon, RowName.
 */
const PAGE: Page = {
  id: "collapsible",
  name: "Collapsible",
  group: "Layout",
  doc: "# Collapsible\n\nShows and hides.\n",
  examples: [
    <Example key="open" title="Open">
      <Collapsible defaultOpen>
        <CollapsibleTrigger>
          Details <CheckIcon size={12} />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <Button onClick={pressed}>Go</Button>
          <Row glyph={<CheckIcon size={12} />}>
            <RowName>Name</RowName>
          </Row>
        </CollapsiblePanel>
      </Collapsible>
    </Example>,
  ],
};

let container: HTMLElement | undefined;
let root: Root | undefined;
const draw = () => {
  location.hash = "#collapsible/open/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-workbench" />));
};

const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
const view = () => within(dialog());
const lightBoard = () => view().getByRole("group", { name: "Light board" });
const darkBoard = () => view().getByRole("group", { name: "Dark board" });
/** A board's component, inside its surface's shadow root. */
const component = (board: HTMLElement) => within(board.querySelector("[data-loupe-surface]")?.shadowRoot as unknown as HTMLElement);
/** What each board draws over its component: its outlines' looks, and its chips' words. */
const drawn = () =>
  [lightBoard(), darkBoard()].map(halfOf).map((half) => ({
    outlines: [...half.querySelectorAll(".wb-pick-outline")].map((outline) => outline.getAttribute("data-look")),
    chips: [...half.querySelectorAll(".wb-pick-chip")].map((chip) => chipName(chip)),
  }));
/** The chip on the board the cursor or the pin is on: the part's name and kind. */
const chip = () => drawn().flatMap(({ chips }) => chips);
const status = () => view().getByRole("status");
const crumbs = () => view().queryByRole("navigation", { name: "Pinned part" });
const current = () => within(crumbs() as HTMLElement).getByRole("button", { current: true }).textContent;
const tree = () => view().queryByRole("tree", { name: "Parts" });
const keys = (text: string) => act(() => userEvent.keyboard(text));

beforeEach(() => {
  freshView();
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  });
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container?.remove();
  container = undefined;
  pressed.mockClear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, "", location.pathname);
});

HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

describe("opening", () => {
  it("puts focus on the light board, its cursor on the outermost part, said, and nothing pinned", () => {
    draw();
    expect(document.activeElement).toBe(lightBoard());
    expect(drawn()).toEqual([
      { outlines: ["pointed"], chips: ["CollapsiblePrimitive"] },
      { outlines: ["pointed"], chips: [] },
    ]);
    expect(crumbs()).toBeNull();
    expect(status().textContent).toBe("Collapsible, Primitive, 0 by 0");
  });

  it("makes each board one tab stop, named, that says its keys", () => {
    draw();
    for (const board of [lightBoard(), darkBoard()]) {
      expect(board.tabIndex).toBe(0);
      expect(board.getAttribute("aria-roledescription")).toBe("board");
      expect(document.getElementById(board.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Arrows move between its parts, Enter pins one, Page Up and Page Down scroll it. B turns Bounds on or off, S turns Spacing on or off, T turns Text on or off, R turns Radius on or off, P shows the parts tree, ? lists every key.");
    }
  });
});

describe("the cursor's keys", () => {
  it("walks the parts in the tree's order by ↓ and ↑, saying each move", async () => {
    draw();
    await keys("{ArrowDown}");
    expect(chip()).toEqual(["CollapsibleTriggerPrimitive"]);
    expect(status().textContent).toBe("CollapsibleTrigger, Primitive, 0 by 0, in Collapsible");
    await keys("{ArrowDown}");
    expect(status().textContent).toBe("CheckIcon, Primitive, 0 by 0, in CollapsibleTrigger");
    await keys("{ArrowDown}");
    expect(status().textContent).toBe("CollapsiblePanel, Primitive, 0 by 0, in Collapsible");
    await keys("{ArrowUp}{ArrowUp}{ArrowUp}");
    expect(status().textContent).toBe("Collapsible, Primitive, 0 by 0");
    // Nothing above the first part: it stays.
    await keys("{ArrowUp}");
    expect(chip()).toEqual(["CollapsiblePrimitive"]);
  });

  it("goes into a part's first part by →, and out to the part around it by ←", async () => {
    draw();
    await keys("{ArrowRight}");
    expect(chip()).toEqual(["CollapsibleTriggerPrimitive"]);
    await keys("{ArrowRight}");
    expect(chip()).toEqual(["CheckIconPrimitive"]);
    // Nothing inside an icon: it stays.
    await keys("{ArrowRight}");
    expect(chip()).toEqual(["CheckIconPrimitive"]);
    await keys("{ArrowLeft}{ArrowLeft}");
    expect(chip()).toEqual(["CollapsiblePrimitive"]);
    // Nothing around the outermost part: it stays.
    await keys("{ArrowLeft}");
    expect(chip()).toEqual(["CollapsiblePrimitive"]);
  });

  it("goes to the first and the last part by Home and End", async () => {
    draw();
    await keys("{End}");
    expect(status().textContent).toBe("RowName, Primitive, 0 by 0, in Row");
    await keys("{Home}");
    expect(status().textContent).toBe("Collapsible, Primitive, 0 by 0");
  });

  it("says a part's size in the component's px, whatever the zoom", async () => {
    draw();
    const boxes = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return this.textContent === "Go" ? new DOMRect(0, 0, 240, 56) : new DOMRect(0, 0, 0, 0);
    });
    try {
      await userEvent.click(view().getByRole("button", { name: "2×" }));
      act(() => lightBoard().focus());
      await keys("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
      expect(status().textContent).toBe("Button, Primitive, 120 by 28, in CollapsiblePanel");
    } finally {
      boxes.mockRestore();
    }
  });

  it("pins the part under the cursor by Enter or Space, and never presses it", async () => {
    draw();
    await keys("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}");
    expect(current()).toBe("Button");
    expect(status().textContent).toBe("Pinned Button, Primitive");
    expect(pressed).not.toHaveBeenCalled();
    await keys("{ArrowUp}[Space]");
    expect(current()).toBe("CollapsiblePanel");
    // Esc unpins, and the cursor stays.
    const cancel = new Event("cancel", { cancelable: true });
    act(() => dialog().dispatchEvent(cancel));
    expect(crumbs()).toBeNull();
    expect(chip()).toEqual(["CollapsiblePanelPrimitive"]);
  });

  it("is shared by the boards: the dark board, focused, takes the cursor where it is", async () => {
    draw();
    await keys("{ArrowDown}");
    act(() => darkBoard().focus());
    expect(drawn()).toEqual([
      { outlines: ["pointed"], chips: [] },
      { outlines: ["pointed"], chips: ["CollapsibleTriggerPrimitive"] },
    ]);
    await keys("{ArrowDown}");
    expect(drawn().map(({ chips }) => chips)).toEqual([[], ["CheckIconPrimitive"]]);
  });

  it("takes the cursor to the pinned part as a board is focused by the keyboard with none", async () => {
    draw();
    await userEvent.click(component(darkBoard()).getByRole("button", { name: "Go" }));
    // Off the boards, as the pointer leaves: no part pointed at.
    act(() => halfOf(darkBoard()).dispatchEvent(new Event("pointerleave")));
    // Focused after a click, it takes no cursor: the pinned outlines alone.
    act(() => lightBoard().focus());
    expect(drawn().map(({ outlines }) => outlines)).toEqual([["pinned"], ["pinned"]]);
    act(() => darkBoard().focus());
    await keys("{Tab}");
    act(() => lightBoard().focus());
    expect(drawn()).toEqual([
      { outlines: ["pinned"], chips: ["ButtonPrimitive"] },
      { outlines: ["pinned"], chips: ["ButtonPrimitive"] },
    ]);
  });

  it("shows no cursor on a view opened by a click until a key is pressed: then on the outermost part", async () => {
    document.dispatchEvent(new Event("pointerdown"));
    draw();
    expect(document.activeElement).toBe(lightBoard());
    expect(dialog().querySelector(".wb-pick-outline")).toBeNull();
    await keys("{ArrowDown}");
    expect(chip()).toEqual(["CollapsiblePrimitive"]);
    expect(status().textContent).toBe("Collapsible, Primitive, 0 by 0");
  });

  it("brings focus to the board a part is clicked on, from its own component too", async () => {
    draw();
    // Tab into the component, then a click on a part of the same board: focus leaves the component.
    act(() => component(lightBoard()).getByRole("button", { name: "Go" }).focus());
    await userEvent.click(component(lightBoard()).getByRole("button", { name: "Go" }));
    expect(document.activeElement).toBe(lightBoard());
    await keys("{ArrowDown}");
    expect(chip()).toContain("RowPrimitive");
  });

  it("says a landing again in a new node, though its words are the same", () => {
    draw();
    const opened = status().firstElementChild;
    expect(opened?.textContent).toBe("Collapsible, Primitive, 0 by 0");
    // The dark board takes the cursor where it is: the same part, the same words, said again.
    act(() => darkBoard().focus());
    expect(status().firstElementChild?.textContent).toBe("Collapsible, Primitive, 0 by 0");
    expect(status().firstElementChild).not.toBe(opened);
  });

  it("brings focus to the board a part is clicked on", async () => {
    draw();
    await userEvent.click(component(darkBoard()).getByRole("button", { name: "Go" }));
    expect(document.activeElement).toBe(darkBoard());
    await keys("{ArrowDown}");
    // The pin's chip and the cursor's, both on the board clicked.
    expect(drawn().map(({ chips }) => chips)).toEqual([[], ["ButtonPrimitive", "RowPrimitive"]]);
  });

  it("leaves keys typed in the component to it: the arrows and the letters", async () => {
    draw();
    component(lightBoard()).getByRole("button", { name: "Go" }).focus();
    await keys("{ArrowDown}p?");
    expect(chip()).toEqual(["CollapsiblePrimitive"]);
    // Still what the view said as it opened.
    expect(status().textContent).toBe("Collapsible, Primitive, 0 by 0");
    expect(tree()).toBeNull();
    expect(view().queryByRole("dialog", { name: "Keys" })).toBeNull();
  });

  it("zooms by a digit typed on a board itself", async () => {
    draw();
    await keys("2");
    expect(within(view().getByRole("group", { name: "Zoom" })).getAllByRole("button", { pressed: true }).map((step) => step.textContent)).toEqual(["2×"]);
  });
});

describe("letter keys", () => {
  it("shows and hides the parts tree by P on a board, as its toggle does", async () => {
    draw();
    const toggle = view().getByRole("button", { name: "Parts" });
    expect(toggle.getAttribute("aria-keyshortcuts")).toBe("P");
    await keys("p");
    expect(tree()).not.toBeNull();
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(lightBoard());
    await keys("P");
    expect(tree()).toBeNull();
    await userEvent.click(toggle);
    expect(tree()).not.toBeNull();
  });

  it("never acts off a board: on the top bar's buttons, P and ? do nothing", async () => {
    draw();
    view().getByRole("button", { name: "Close" }).focus();
    await keys("p?");
    expect(tree()).toBeNull();
    expect(view().queryByRole("dialog", { name: "Keys" })).toBeNull();
  });

  it("lists every key by ? on a board or the Keys button; Esc closes the list alone, focus back where it was", async () => {
    draw();
    await userEvent.click(component(lightBoard()).getByRole("button", { name: "Go" }));
    act(() => halfOf(lightBoard()).dispatchEvent(new Event("pointerleave")));
    await keys("?");
    const list = view().getByRole("dialog", { name: "Keys" });
    expect(within(list).getAllByRole("table").map((table) => table.querySelector("caption")?.textContent)).toEqual(["On a board", "On a board or the tool strip", "In the parts tree", "Anywhere in the view but its component, the tree or a field"]);
    expect(within(list).getByRole("row", { name: "P Show or hide the parts tree" })).toBeTruthy();
    // Its keys are its own: a digit zooms nothing behind it.
    await keys("2");
    expect(within(view().getByRole("group", { name: "Zoom" })).getAllByRole("button", { pressed: true }).map((step) => step.textContent)).toEqual(["1×"]);
    const cancel = new Event("cancel", { cancelable: true });
    act(() => list.dispatchEvent(cancel));
    expect(view().queryByRole("dialog", { name: "Keys" })).toBeNull();
    // Never held: the browser lets a page hold Esc once per user activation, and the view's next Esc unpins.
    expect(cancel.defaultPrevented).toBe(false);
    expect(current()).toBe("Button");
    expect(document.activeElement).toBe(lightBoard());
    const button = view().getByRole("button", { name: "Keys" });
    expect(button.getAttribute("aria-keyshortcuts")).toBe("?");
    await userEvent.click(button);
    await userEvent.click(within(view().getByRole("dialog", { name: "Keys" })).getByRole("button", { name: "Close" }));
    expect(document.activeElement).toBe(button);
  });

  it("has nothing axe objects to, the list of keys open", async () => {
    draw();
    await keys("?");
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("moved", () => {
  /** A tree of parts by their names alone: what `moved` reads is their nesting. */
  const tree = (shape: Record<string, object>): never =>
    Object.entries(shape).map(([name, inside]) => ({ name, children: tree(inside as Record<string, object>) })) as never;
  const parts = tree({ a: { b: { c: {} }, d: {} }, e: {} });
  const names = ["a", "b", "c", "d", "e"];
  const path = (name: string) => inTreeOrder(parts)[names.indexOf(name)] as number[];
  const step = (from: string, key: string) => {
    const to = moved(parts, path(from), key);
    return to && names[inTreeOrder(parts).findIndex((each) => each.join() === to.join())];
  };

  it("walks the tree's order, each part then the parts inside it, across the outermost parts", () => {
    expect(inTreeOrder(parts)).toEqual([[0], [0, 0], [0, 0, 0], [0, 1], [1]]);
    expect([step("a", "ArrowDown"), step("c", "ArrowDown"), step("d", "ArrowDown"), step("e", "ArrowDown")]).toEqual(["b", "d", "e", undefined]);
    expect([step("e", "ArrowUp"), step("d", "ArrowUp"), step("a", "ArrowUp")]).toEqual(["d", "c", undefined]);
  });

  it("goes in and out by → and ←, and to the ends by Home and End", () => {
    expect([step("a", "ArrowRight"), step("b", "ArrowRight"), step("c", "ArrowRight")]).toEqual(["b", "c", undefined]);
    expect([step("c", "ArrowLeft"), step("d", "ArrowLeft"), step("e", "ArrowLeft")]).toEqual(["b", "a", undefined]);
    expect([step("c", "Home"), step("b", "End")]).toEqual(["a", "e"]);
  });

  it("starts on the first part from a path the parts no longer have", () => {
    expect(moved(parts, [4, 2], "ArrowDown")).toEqual([0]);
  });
});
