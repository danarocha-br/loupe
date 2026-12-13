// @vitest-environment jsdom
// The parts tree (tree.tsx), opened by its toggle in the isolated view, as a reader uses it: an
// APG tree named Parts, its rows the component's parts with their level and what tells each from
// the others (`tells.test.tsx`, `tells.browser.test.tsx`); one tab
// stop, roving with ↓ ↑ → ← Home End and type-ahead; Enter, Space or a click pins, and the pinned
// row is selected. Its focus is the boards' cursor, both ways.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, CheckIcon, Collapsible, CollapsiblePanel, CollapsibleTrigger, Row, RowName } from "../../../src/index.js";
import { Example, type Page, Workbench } from "../index.js";
import { chipName, freshView } from "./view.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A page with one example: a Collapsible, its trigger with a glyph, and in its panel a Button and a Row with a glyph and a name. */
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
          <Button>Go</Button>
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
/** The view on the Collapsible's example, its parts tree open by its toggle. */
const draw = async () => {
  location.hash = "#collapsible/open/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-workbench" />));
  await userEvent.click(view().getByRole("button", { name: "Parts" }));
};

const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
const view = () => within(dialog());
const tree = () => view().getByRole("tree", { name: "Parts" });
/** A row by its part's Code Name, whatever tells it from the others after it. */
const row = (name: string) => within(tree()).getAllByRole("treeitem").find((item) => item.querySelector(".wb-tree-name")?.textContent === name) as HTMLElement;
/** Each row shown: its name, level, and whether it is open, `+`, closed, `-`, or neither. */
const rows = () => within(tree()).getAllByRole("treeitem").map((item) => `${"  ".repeat(Number(item.getAttribute("aria-level")) - 1)}${item.querySelector(".wb-tree-name")?.textContent}${{ true: " +", false: " -" }[item.getAttribute("aria-expanded") ?? ""] ?? ""}`);
const focused = () => (document.activeElement as HTMLElement).querySelector(".wb-tree-name")?.textContent;
/** The chip on each board: the cursor's and the pin's. */
const chips = () => [...dialog().querySelectorAll(".wb-isolated-half")].map((half) => [...half.querySelectorAll(".wb-pick-chip")].map((chip) => chipName(chip)));
const status = () => view().getByRole("status");
const current = () => within(view().getByRole("navigation", { name: "Pinned part" })).getByRole("button", { current: true }).textContent;
const lightBoard = () => view().getByRole("group", { name: "Light board" });
const darkBoard = () => view().getByRole("group", { name: "Dark board" });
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, "", location.pathname);
});

HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

describe("the parts tree", () => {
  it("lists the component's parts, each nested in the part around it, every row open", async () => {
    await draw();
    expect(rows()).toEqual(["Collapsible +", "  CollapsibleTrigger +", "    CheckIcon", "  CollapsiblePanel +", "    Button", "    Row +", "      glyph +", "        CheckIcon", "      RowName"]);
    expect(view().getByRole("button", { name: "Parts" }).getAttribute("aria-controls")).toBe(tree().closest(".wb-parts")?.id);
  });

  it("names a row by its part's Code Name and the words it draws", async () => {
    await draw();
    const glyph = row("glyph");
    expect(glyph.getAttribute("aria-setsize")).toBe("2");
    expect(glyph.getAttribute("aria-posinset")).toBe("1");
    expect(within(tree()).getByRole("treeitem", { name: "glyph" })).toBe(glyph);
    expect(within(tree()).getByRole("treeitem", { name: "Button Go" })).toBe(row("Button"));
  });

  it("is one tab stop, on the cursor's row: the outermost part's as the view opens", async () => {
    await draw();
    expect(within(tree()).getAllByRole("treeitem").filter((item) => item.tabIndex === 0)).toEqual([row("Collapsible")]);
  });

  it("moves focus between the rows shown by ↓, ↑, Home and End, and the cursor with it on the boards", async () => {
    await draw();
    act(() => row("Collapsible").focus());
    await keys("{ArrowDown}");
    expect(focused()).toBe("CollapsibleTrigger");
    expect(chips()).toEqual([["CollapsibleTriggerPrimitive"], []]);
    await keys("{ArrowDown}{ArrowDown}{ArrowUp}");
    expect(focused()).toBe("CheckIcon");
    await keys("{End}");
    expect(focused()).toBe("RowName");
    await keys("{Home}");
    expect(focused()).toBe("Collapsible");
    // The tree's own focus says its rows: the status region still says what it said as the view opened.
    expect(status().textContent).toBe("Collapsible, Primitive, 0 by 0");
  });

  it("closes a row by ← and opens it by →; goes out to the parent by ←, and into the first child by →", async () => {
    await draw();
    act(() => row("CollapsiblePanel").focus());
    await keys("{ArrowLeft}");
    expect(row("CollapsiblePanel").getAttribute("aria-expanded")).toBe("false");
    expect(rows()).toEqual(["Collapsible +", "  CollapsibleTrigger +", "    CheckIcon", "  CollapsiblePanel -"]);
    await keys("{ArrowRight}");
    expect(row("CollapsiblePanel").getAttribute("aria-expanded")).toBe("true");
    expect(focused()).toBe("CollapsiblePanel");
    await keys("{ArrowRight}");
    expect(focused()).toBe("Button");
    await keys("{ArrowLeft}");
    expect(focused()).toBe("CollapsiblePanel");
    // ↓ skips a closed row's parts.
    await keys("{ArrowLeft}{ArrowUp}{ArrowUp}{ArrowLeft}{ArrowDown}");
    expect(focused()).toBe("CollapsiblePanel");
  });

  it("goes to the next row whose name starts with the letters typed, P included", async () => {
    await draw();
    act(() => row("Collapsible").focus());
    await keys("b");
    expect(focused()).toBe("Button");
    await new Promise((resolve) => setTimeout(resolve, 600));
    await keys("r");
    expect(focused()).toBe("Row");
    // The same letter again: the next row it starts.
    await keys("r");
    expect(focused()).toBe("RowName");
    await new Promise((resolve) => setTimeout(resolve, 600));
    // More letters go on matching the row they reached: co to Collapsible, then on to CollapsibleTrigger.
    await keys("collapsiblet");
    expect(focused()).toBe("CollapsibleTrigger");
    await new Promise((resolve) => setTimeout(resolve, 600));
    // A letter key in the tree is the tree's: the tree stays.
    await keys("p");
    expect(tree()).toBeTruthy();
  });

  it("pins a row's part by Enter, Space or a click, and selects its row", async () => {
    await draw();
    act(() => row("Collapsible").focus());
    await keys("{ArrowDown}{Enter}");
    expect(current()).toBe("CollapsibleTrigger");
    expect(status().textContent).toBe("Pinned CollapsibleTrigger, Primitive");
    expect(within(tree()).getAllByRole("treeitem", { selected: true })).toEqual([row("CollapsibleTrigger")]);
    await keys("{ArrowDown}[Space]");
    expect(current()).toBe("CheckIcon");
    await userEvent.click(row("RowName").querySelector(".wb-tree-name") as HTMLElement);
    expect(current()).toBe("RowName");
    expect(document.activeElement).toBe(row("RowName"));
  });

  it("marks every row selectable: the pinned one selected, the others not", async () => {
    await draw();
    expect(within(tree()).getAllByRole("treeitem").map((item) => item.getAttribute("aria-selected"))).toEqual(Array(9).fill("false"));
    act(() => row("Collapsible").focus());
    await keys("{ArrowDown}{Enter}");
    expect(row("CollapsibleTrigger").getAttribute("aria-selected")).toBe("true");
    expect(row("Collapsible").getAttribute("aria-selected")).toBe("false");
  });

  it("pins the light board's part from a row, though the dark board's component has hidden it", async () => {
    await draw();
    // The dark board's Collapsible closed by its own trigger, from the keyboard: its panel's parts are gone there.
    const darkComponent = within(darkBoard().querySelector("[data-loupe-surface]")?.shadowRoot as unknown as HTMLElement);
    act(() => darkComponent.getByRole("button", { name: /Details/ }).focus());
    await keys("{Enter}");
    expect(darkComponent.queryByRole("button", { name: "Go" })).toBeNull();
    act(() => darkBoard().focus());
    await keys("{ArrowDown}");
    act(() => row("Button").focus());
    await keys("{Enter}");
    expect(current()).toBe("Button");
    expect(chips()[0]).toContain("ButtonPrimitive");
  });

  it("keeps the tab stop on the row focused while a board's hover moves the cursor, and follows the cursor once focus leaves", async () => {
    await draw();
    act(() => row("Collapsible").focus());
    const lightComponent = within(lightBoard().querySelector("[data-loupe-surface]")?.shadowRoot as unknown as HTMLElement);
    await userEvent.hover(lightComponent.getByRole("button", { name: "Go" }));
    expect(within(tree()).getAllByRole("treeitem").filter((item) => item.tabIndex === 0)).toEqual([row("Collapsible")]);
    act(() => lightBoard().focus());
    expect(within(tree()).getAllByRole("treeitem").filter((item) => item.tabIndex === 0)).toEqual([row("Button")]);
  });

  it("follows the boards: the cursor moved on one takes the tree's tab stop, opening the rows around it, and focus stays on the board", async () => {
    await draw();
    act(() => row("CollapsiblePanel").focus());
    await keys("{ArrowLeft}");
    act(() => lightBoard().focus());
    await keys("{Home}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toBe(lightBoard());
    expect(row("CollapsiblePanel").getAttribute("aria-expanded")).toBe("true");
    expect(within(tree()).getAllByRole("treeitem").filter((item) => item.tabIndex === 0)).toEqual([row("Button")]);
    await keys("{Enter}");
    expect(within(tree()).getAllByRole("treeitem", { selected: true })).toEqual([row("Button")]);
  });

  it("has nothing axe objects to, a row pinned", async () => {
    await draw();
    act(() => row("Collapsible").focus());
    await keys("{ArrowDown}{Enter}");
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
