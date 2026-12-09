// @vitest-environment jsdom
// The tool strip and Bounds (tools.tsx, bounds.tsx, focus.tsx), as a reader uses them: a toolbar
// at the view's foot, one tab stop with arrows between its buttons, Bounds on as the view opens;
// B on a board or the strip turns it on and off, and off, the component is live and takes the
// pointer; Spacing there but disabled; P and ? from the strip as from a board. Text and Radius
// draw as `text.test.tsx` and `radius.test.tsx` say.
// Bounds draws a `W × H` pill and four guides for the part pinned, or pointed at while none is,
// on the board with its chip; the other board, and another part pointed at, get the outline
// alone. jsdom lays nothing out, so the tests lay the boards out themselves (`layOut`); it counts
// every focus as the keyboard's.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, CheckIcon, Fold, FoldPanel, FoldTrigger, Row, RowName } from "../../../src/index.js";
import { Example, type Page, Workbench } from "../index.js";
import { freshView, halfOf } from "./view.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pressed = vi.fn();

/** A page with one example: Fold, FoldTrigger, CheckIcon, FoldPanel, Button, Row, Row › glyph, CheckIcon, RowName. */
const PAGE: Page = {
  id: "fold",
  name: "Fold",
  group: "Layout",
  doc: "# Fold\n\nShows and hides.\n",
  examples: [
    <Example key="open" title="Open">
      <Fold defaultOpen>
        <FoldTrigger>
          Details <CheckIcon size={12} />
        </FoldTrigger>
        <FoldPanel>
          <Button onClick={pressed}>Go</Button>
          <Row glyph={<CheckIcon size={12} />}>
            <RowName>Name</RowName>
          </Row>
        </FoldPanel>
      </Fold>
    </Example>,
  ],
};

let container: HTMLElement | undefined;
let root: Root | undefined;
const draw = () => {
  location.hash = "#fold/open/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-workbench" />));
};

const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
const view = () => within(dialog());
const lightBoard = () => view().getByRole("group", { name: "Light board" });
const darkBoard = () => view().getByRole("group", { name: "Dark board" });
const strip = () => view().getByRole("toolbar", { name: "Inspect tools" });
const button = (name: string) => within(strip()).getByRole("button", { name });
/** A board's component, inside its surface's shadow root. */
const component = (board: HTMLElement) => within(board.querySelector("[data-loupe-surface]")?.shadowRoot as unknown as HTMLElement);
/** What each board draws over its component: its outlines' looks, its chips' words, its labels' words and its guides. */
const drawn = () =>
  [lightBoard(), darkBoard()].map(halfOf).map((half) => ({
    outlines: [...half.querySelectorAll(".wb-pick-outline")].map((outline) => outline.getAttribute("data-look")),
    chips: [...half.querySelectorAll(".wb-pick-chip")].map((chip) => chip.textContent),
    labels: [...half.querySelectorAll(".wb-label")].map((label) => label.textContent),
    guides: half.querySelectorAll(".wb-bounds-guide").length,
  }));
const status = () => view().getByRole("status");
const crumbs = () => view().queryByRole("navigation", { name: "Pinned part" });
const current = () => within(crumbs() as HTMLElement).getByRole("button", { current: true }).textContent;
const keys = (text: string) => act(() => userEvent.keyboard(text));
/** Leaves the boards with the pointer: nothing pointed at. */
const leave = () => act(() => halfOf(lightBoard()).dispatchEvent(new Event("pointerleave")));

/** Lays the boards out: each part drawn at 100, 100, 120 by 28 from its board's top left, each board 800 by 600. */
function layOut(size: (element: Element) => DOMRect | undefined = () => undefined) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return size(this) ?? (this.getRootNode() instanceof ShadowRoot ? new DOMRect(100, 100, 120, 28) : new DOMRect(0, 0, 0, 0));
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
}

beforeEach(() => {
  freshView();
  layOut();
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

describe("the strip", () => {
  it("is a toolbar after the boards: the tools, Bounds on, then Parts and Keys, each with its key", () => {
    draw();
    const buttons = within(strip()).getAllByRole("button");
    expect(buttons.map((each) => [each.textContent, each.getAttribute("aria-keyshortcuts"), each.getAttribute("aria-pressed"), each.getAttribute("aria-disabled")])).toEqual([
      ["BoundsB", "B", "true", null],
      ["SpacingS", null, "false", "true"],
      ["TextT", "T", "false", null],
      ["RadiusR", "R", "false", null],
      ["PartsP", "P", "false", null],
      ["Keys?", "?", null, null],
    ]);
    // Named by their words alone: the key on each is drawn, not read.
    expect(button("Bounds")).toBe(buttons[0]);
    // After the boards, in the order Tab reaches them.
    expect(darkBoard().compareDocumentPosition(strip()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The top bar keeps its zoom and Close: the toggles moved to the strip.
    expect(view().getAllByRole("button", { name: "Parts" })).toHaveLength(1);
  });

  it("is one tab stop, with the arrows, Home and End between its buttons, the disabled ones too", async () => {
    draw();
    act(() => darkBoard().focus());
    await keys("{Tab}");
    expect(document.activeElement).toBe(button("Bounds"));
    expect(within(strip()).getAllByRole("button").filter((each) => each.tabIndex === 0)).toEqual([button("Bounds")]);
    await keys("{ArrowRight}");
    expect(document.activeElement).toBe(button("Spacing"));
    await keys("{End}");
    expect(document.activeElement).toBe(button("Keys"));
    await keys("{ArrowLeft}");
    expect(document.activeElement).toBe(button("Parts"));
    await keys("{Home}");
    expect(document.activeElement).toBe(button("Bounds"));
  });

  it("turns tools off by B on a board, saying the component is live, and Bounds on again", async () => {
    draw();
    await keys("b");
    expect(button("Bounds").getAttribute("aria-pressed")).toBe("false");
    expect(status().textContent).toBe("Tools off, component live");
    expect(within(strip()).getByText("Component live")).toBeTruthy();
    await keys("B");
    expect(button("Bounds").getAttribute("aria-pressed")).toBe("true");
    expect(status().textContent).toBe("Bounds");
    expect(within(strip()).queryByText("Component live")).toBeNull();
  });

  it("takes the tools' keys, P and ? on the strip as on a board, and its buttons' clicks", async () => {
    draw();
    act(() => button("Parts").focus());
    await keys("b");
    expect(status().textContent).toBe("Tools off, component live");
    await keys("p");
    expect(view().queryByRole("tree", { name: "Parts" })).not.toBeNull();
    expect(button("Parts").getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(button("Bounds"));
    expect(status().textContent).toBe("Bounds");
    await userEvent.click(button("Bounds"));
    expect(status().textContent).toBe("Tools off, component live");
    act(() => button("Bounds").focus());
    await keys("?");
    expect(view().getByRole("dialog", { name: "Keys" })).toBeTruthy();
  });

  it("does nothing for a tool not drawn yet: its key and its button", async () => {
    draw();
    await keys("s");
    await userEvent.click(button("Spacing"));
    expect(button("Bounds").getAttribute("aria-pressed")).toBe("true");
    expect(button("Spacing").getAttribute("aria-pressed")).toBe("false");
    // Still what the view said as it opened.
    expect(status().textContent).toBe("Fold, Primitive, 120 by 28");
  });

  it("leaves a tool's key typed anywhere else alone: in the component, the parts tree, or on Close", async () => {
    draw();
    act(() => component(lightBoard()).getByRole("button", { name: "Go" }).focus());
    await keys("b");
    act(() => view().getByRole("button", { name: "Close" }).focus());
    await keys("b");
    await userEvent.click(button("Parts"));
    act(() => view().getAllByRole("treeitem")[0]?.focus());
    await keys("b");
    expect(button("Bounds").getAttribute("aria-pressed")).toBe("true");
  });

  it("lists the tools' keys where they act", async () => {
    draw();
    await keys("?");
    const table = within(view().getByRole("dialog", { name: "Keys" })).getByRole("table", { name: "On a board or the tool strip" });
    expect(within(table).getAllByRole("row").map((row) => row.textContent)).toEqual(["KeyWhat it does", "BBounds on, or tools off if it is on", "TText on, or tools off if it is on", "RRadius on, or tools off if it is on", "PShow or hide the parts tree", "?This list of keys"]);
  });
});

describe("tools off", () => {
  it("gives the component the pointer: a click presses it and pins nothing, and the pointer points at nothing", async () => {
    draw();
    leave();
    await keys("b");
    await userEvent.click(component(lightBoard()).getByRole("button", { name: "Go" }));
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(crumbs()).toBeNull();
    expect(drawn().map(({ outlines }) => outlines)).toEqual([[], []]);
    // Bounds on again: a click pins, and never presses.
    await userEvent.click(button("Bounds"));
    await userEvent.click(component(lightBoard()).getByRole("button", { name: "Go" }));
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(current()).toBe("Button");
  });

  it("lets go of what the pointer pointed at, and keeps the keyboard's cursor", async () => {
    draw();
    await userEvent.hover(component(lightBoard()).getByRole("button", { name: "Go" }));
    expect(drawn().map(({ outlines }) => outlines)).toEqual([["pointed"], ["pointed"]]);
    await keys("b");
    expect(drawn().map(({ outlines }) => outlines)).toEqual([[], []]);
    // The arrows put the cursor back, on the outermost part: tools off, it stays.
    await keys("b{ArrowDown}b");
    expect(drawn()).toEqual([
      { outlines: ["pointed"], chips: ["FoldPrimitive"], labels: [], guides: 0 },
      { outlines: ["pointed"], chips: [], labels: [], guides: 0 },
    ]);
  });

  it("keeps the pinned part's outline and chip, and draws no tool's labels", async () => {
    draw();
    await userEvent.click(component(lightBoard()).getByRole("button", { name: "Go" }));
    leave();
    await keys("b");
    expect(drawn()).toEqual([
      { outlines: ["pinned"], chips: ["ButtonPrimitive"], labels: [], guides: 0 },
      { outlines: ["pinned"], chips: [], labels: [], guides: 0 },
    ]);
  });
});

describe("Bounds", () => {
  it("draws the pinned part's size and guides on the board it was pinned on, its outline alone on the other", async () => {
    draw();
    await userEvent.click(component(darkBoard()).getByRole("button", { name: "Go" }));
    leave();
    expect(drawn()).toEqual([
      { outlines: ["pinned"], chips: [], labels: [], guides: 0 },
      { outlines: ["pinned"], chips: ["ButtonPrimitive"], labels: ["120 × 28"], guides: 4 },
    ]);
  });

  it("draws the pinned part's size on one board alone: the one the pointer is on it on", async () => {
    draw();
    await userEvent.click(component(lightBoard()).getByRole("button", { name: "Go" }));
    await userEvent.hover(component(darkBoard()).getByRole("button", { name: "Go" }));
    expect(drawn().map(({ labels, guides }) => [labels, guides])).toEqual([
      [[], 0],
      [["120 × 28"], 4],
    ]);
  });

  it("writes the size in the component's own px, whatever the zoom", async () => {
    draw();
    layOut((element) => (element.textContent === "Go" ? new DOMRect(100, 100, 241, 56) : undefined));
    await userEvent.click(view().getByRole("button", { name: "2×" }));
    await userEvent.click(component(lightBoard()).getByRole("button", { name: "Go" }));
    leave();
    expect(drawn()[0]?.labels).toEqual(["120.5 × 28"]);
  });

  it("draws the part under the cursor while none is pinned, on the cursor's board", () => {
    draw();
    expect(drawn()).toEqual([
      { outlines: ["pointed"], chips: ["FoldPrimitive"], labels: ["120 × 28"], guides: 4 },
      { outlines: ["pointed"], chips: [], labels: [], guides: 0 },
    ]);
  });

  it("gives another part pointed at while one is pinned its outline and chip alone", async () => {
    draw();
    await keys("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}{ArrowDown}");
    expect(current()).toBe("Button");
    expect(drawn()[0]).toEqual({ outlines: ["pinned", "pointed"], chips: ["ButtonPrimitive", "RowPrimitive"], labels: ["120 × 28"], guides: 4 });
  });

  it("hides its drawing from assistive technology, with the outlines", async () => {
    draw();
    await userEvent.click(component(lightBoard()).getByRole("button", { name: "Go" }));
    const label = lightBoard().querySelector(".wb-label");
    expect(label?.closest('[aria-hidden="true"]')).not.toBeNull();
  });
});

describe("axe", () => {
  it("has nothing to object to, Bounds drawn on a pinned part", async () => {
    draw();
    await userEvent.click(component(lightBoard()).getByRole("button", { name: "Go" }));
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });

  it("has nothing to object to, tools off", async () => {
    draw();
    await keys("b");
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});
