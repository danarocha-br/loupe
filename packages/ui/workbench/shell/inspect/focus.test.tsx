// @vitest-environment jsdom
// Focus, the isolated view (focus.tsx), as the workbench shell opens it: each frame's Inspect
// button and E from its tools; a modal `<dialog>` named "Inspect: <frame title>", its zoom and
// Close, the light and dark boards at the frame's width and the page's text size; its address,
// a step in the history that Back closes and a link or a reload opens; Esc and Close, with focus
// back on Inspect. jsdom has no layout and no `showModal()`: a modal is stood in for below, and
// Fit's arithmetic is held by itself.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Example, type Page, playground, Workbench } from "../index.js";
import { framesOf } from "../page.js";
import { fitScale } from "./focus.js";
import { untilTraversed } from "./traversal.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const doc = (name: string) => `# ${name}\n\n${name} does one thing.\n\n## ARIA and keys\n\nA native button.`;

/** A primitive's page, with examples: one at the workbench's width, one at its own, one fluid. */
const ONE: Page = {
  id: "one",
  name: "One",
  group: "Controls",
  doc: doc("One"),
  examples: [
    <Example key="variants" title="Variants" code="<button>Press</button>">
      <button type="button">Press</button>
    </Example>,
    <Example key="narrow" title="Narrow" width={288}>
      <input aria-label="Type here" />
    </Example>,
    <Example key="wide" title="Wide" width="fluid">
      <p>Wide</p>
    </Example>,
  ],
  playground: playground({ name: "Thing", controls: [{ prop: "on", values: [false, true], default: false }], render: () => <p>Live</p>, children: () => "" }),
};

/** A pattern's page, drawn in one frame of every state. */
const TWO: Page = { id: "two", name: "Two", group: "Marks", doc: doc("Two"), States: () => <p>Two's states</p> };

let container: HTMLElement | undefined;
let root: Root | undefined;
const draw = (options: { frameWidth?: number } = {}) => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[ONE, TWO]} stylesheet="" folder="src/" storage="loupe-test-workbench" {...options} />));
};
const page = () => within(document.body);
const dialog = () => document.querySelector("dialog");
const inspect = (title: string) => page().getByRole("button", { name: `Inspect: ${title}` });
/** The boards' surfaces, by their names. */
const boards = () => [...(dialog()?.querySelectorAll<HTMLElement>("[data-loupe-surface]") ?? [])];
const go = async (hash: string) =>
  act(async () => {
    location.hash = hash;
    dispatchEvent(new HashChangeEvent("hashchange"));
  });

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  // A modal, as far as the view reads it: `open` while shown, and `close` as it closes.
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

// jsdom has neither: stood in for before each test spies on them.
HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

describe("a frame's Inspect button", () => {
  it("stands among each example's tools, before View code, on a page drawn in one frame, and on the Playground", async () => {
    location.hash = "#one";
    draw();
    const variants = document.getElementById("one--variants") as HTMLElement;
    expect(within(variants).getAllByRole("button").map((button) => button.textContent)).toEqual(["Inspect", "View code", "Copy code"]);
    expect(inspect("Narrow")).toBeTruthy();
    expect(within(document.getElementById("one--playground") as HTMLElement).getAllByRole("button", { name: /^Inspect/ }).map((button) => button.getAttribute("aria-label"))).toEqual(["Inspect: Playground"]);
    await go("#two");
    expect(inspect("Every state")).toBeTruthy();
  });

  it("gives every frame a stable id, its address on the page and its view's", () => {
    expect(framesOf(ONE)).toEqual(["variants", "narrow", "wide", "playground"]);
    expect(framesOf(TWO)).toEqual(["states-drawn"]);
  });

  it("says E opens it too", () => {
    location.hash = "#one";
    draw();
    expect(inspect("Variants").getAttribute("aria-keyshortcuts")).toBe("E");
    expect(inspect("Variants").getAttribute("aria-haspopup")).toBe("dialog");
  });
});

describe("the isolated view", () => {
  it("opens as a modal dialog named for its frame, pushing its address as a step in the history", async () => {
    location.hash = "#one";
    draw();
    const before = history.length;
    await userEvent.click(inspect("Variants"));
    const view = page().getByRole("dialog", { name: "Inspect: Variants" });
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledOnce();
    expect(view.hasAttribute("open")).toBe(true);
    expect(location.hash).toBe("#one/variants/inspect");
    expect(history.length).toBe(before + 1);
  });

  it("draws the frame's component alone on a light and a dark board, in equal halves", async () => {
    location.hash = "#one/variants/inspect";
    draw();
    expect(boards().map((board) => [board.getAttribute("aria-label"), board.getAttribute("data-loupe-theme")])).toEqual([
      ["One, Variants, light", "light"],
      ["One, Variants, dark", "dark"],
    ]);
    for (const board of boards()) expect(within(board.shadowRoot as unknown as HTMLElement).getByRole("button", { name: "Press" })).toBeTruthy();
    expect([...(dialog()?.querySelectorAll(".wb-isolated-half") ?? [])].map((half) => half.getAttribute("data-theme"))).toEqual(["light", "dark"]);
  });

  it("has a top bar: its title, the zoom steps with 1× pressed and Fit last, and Close", () => {
    location.hash = "#one/variants/inspect";
    draw();
    const view = within(dialog() as HTMLElement);
    expect(view.getByRole("heading", { name: "Inspect: Variants" })).toBeTruthy();
    const zoom = view.getByRole("group", { name: "Zoom" });
    expect(within(zoom).getAllByRole("button").map((step) => [step.textContent, step.getAttribute("aria-pressed"), step.getAttribute("aria-keyshortcuts")])).toEqual([
      ["1×", "true", "1"],
      ["2×", "false", "2"],
      ["4×", "false", "4"],
      ["Fit", "false", "0"],
    ]);
    expect(view.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("zooms by its buttons and by 0, 1, 2 and 4, never with a modifier, never from inside the component", async () => {
    location.hash = "#one/narrow/inspect";
    draw();
    const view = within(dialog() as HTMLElement);
    const pressed = () => within(view.getByRole("group", { name: "Zoom" })).getAllByRole("button", { pressed: true }).map((step) => step.textContent);
    const scale = () => (boards()[0]?.shadowRoot?.querySelector(".wb-isolated-scale") as HTMLElement).style.scale;
    await userEvent.click(view.getByRole("button", { name: "2×" }));
    expect(pressed()).toEqual(["2×"]);
    expect(scale()).toBe("2");
    await userEvent.keyboard("4");
    expect(pressed()).toEqual(["4×"]);
    expect(scale()).toBe("4");
    await userEvent.keyboard("0");
    expect(pressed()).toEqual(["Fit"]);
    await userEvent.keyboard("1");
    expect(pressed()).toEqual(["1×"]);
    expect(scale()).toBe("");
    await userEvent.keyboard("{Control>}2{/Control}");
    expect(pressed()).toEqual(["1×"]);
    // Typed into the component's own field, a digit is the field's. (Reached by focus: a board holds the pointer back from its component.)
    const field = within(boards()[0]?.shadowRoot as unknown as HTMLElement).getByRole("textbox", { name: "Type here" });
    field.focus();
    await userEvent.keyboard("2");
    expect(pressed()).toEqual(["1×"]);
    expect((field as HTMLInputElement).value).toBe("2");
    await userEvent.click(view.getByRole("button", { name: "Close" }));
  });

  it("leaves a digit pressed on the component's own button to the component", async () => {
    location.hash = "#one/variants/inspect";
    draw();
    const view = within(dialog() as HTMLElement);
    // The button is in the board's surface, a shadow root: the key reaches the dialog retargeted.
    within(boards()[0]?.shadowRoot as unknown as HTMLElement).getByRole("button", { name: "Press" }).focus();
    await userEvent.keyboard("2");
    expect(within(view.getByRole("group", { name: "Zoom" })).getAllByRole("button", { pressed: true }).map((step) => step.textContent)).toEqual(["1×"]);
  });

  it("keeps the frame's own width: the width it names, else the workbench's, else the one it lays out at on the page (none in jsdom)", async () => {
    const width = () => (boards()[0]?.shadowRoot?.querySelector(".wb-preview-content") as HTMLElement).style.width;
    location.hash = "#one/narrow/inspect";
    draw({ frameWidth: 344 });
    expect(width()).toBe("288px");
    await go("#one/variants/inspect");
    expect(width()).toBe("344px");
    await go("#one/wide/inspect");
    expect(width()).toBe("");
  });

  it("finds the frame's width on the page while its code shows: the artboards stay laid out under the code, unseen and inert", async () => {
    location.hash = "#one";
    draw();
    const variants = document.getElementById("one--variants") as HTMLElement;
    await userEvent.click(within(variants).getByRole("button", { name: "View code" }));
    expect(within(variants).getByRole("button", { name: "View preview" })).toBeTruthy();
    const artboards = variants.querySelector("[data-loupe-surface]")?.closest(".wb-frame-unseen");
    expect(artboards?.hasAttribute("inert")).toBe(true);
    await userEvent.click(within(variants).getByRole("button", { name: "View preview" }));
    expect(variants.querySelector(".wb-frame-unseen")).toBeNull();
    expect(variants.querySelector("[inert]")).toBeNull();
  });

  it("carries the page's text size into its boards", () => {
    localStorage.setItem("loupe-test-workbench:text-size", "20");
    location.hash = "#one/variants/inspect";
    draw();
    expect(boards().map((board) => board.style.fontSize)).toEqual(["20px", "20px"]);
  });

  it("opens on a page drawn in one frame, as wide as its stage", () => {
    location.hash = "#two/states-drawn/inspect";
    draw();
    expect(page().getByRole("dialog", { name: "Inspect: Every state" })).toBeTruthy();
    for (const board of boards()) expect(within(board.shadowRoot as unknown as HTMLElement).getByText("Two's states")).toBeTruthy();
  });

  it("opens none for a frame the page doesn't have, or one with no view", () => {
    location.hash = "#one/nothing/inspect";
    draw();
    expect(dialog()).toBeNull();
    location.hash = "#one/aria-and-keys/inspect";
    act(() => dispatchEvent(new HashChangeEvent("hashchange")));
    expect(dialog()).toBeNull();
  });

  it("opens on the Playground, drawing its component", () => {
    location.hash = "#one/playground/inspect";
    draw();
    expect(page().getByRole("dialog", { name: "Inspect: Playground" })).toBeTruthy();
    for (const board of boards()) expect(within(board.shadowRoot as unknown as HTMLElement).getByText("Live")).toBeTruthy();
  });

  it("has nothing axe objects to", async () => {
    location.hash = "#one/variants/inspect";
    draw();
    const results = await axe.run(dialog() as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("opening and closing the isolated view", () => {
  it("opens by E from the frame's own tools, never from what it draws", async () => {
    location.hash = "#one";
    draw();
    const narrow = document.getElementById("one--narrow") as HTMLElement;
    // The frame's own field, in its light artboard's surface.
    const surface = narrow.querySelector("[data-loupe-surface]")?.shadowRoot as unknown as HTMLElement;
    within(surface).getByRole("textbox", { name: "Type here" }).focus();
    await userEvent.keyboard("e");
    expect(dialog()).toBeNull();
    inspect("Narrow").focus();
    await userEvent.keyboard("{Control>}e{/Control}");
    expect(dialog()).toBeNull();
    await userEvent.keyboard("E");
    expect(dialog()).toBeNull();
    // From any of the frame's tools: here View code, beside Inspect.
    within(document.getElementById("one--variants") as HTMLElement).getByRole("button", { name: "View code" }).focus();
    await userEvent.keyboard("e");
    expect(page().getByRole("dialog", { name: "Inspect: Variants" })).toBeTruthy();
    expect(location.hash).toBe("#one/variants/inspect");
  });

  it("closes by Esc, going back off its step, with focus back on its Inspect button", async () => {
    location.hash = "#one";
    draw();
    await userEvent.click(inspect("Variants"));
    const view = dialog() as HTMLDialogElement;
    // Esc on a modal dialog: the browser's `cancel`, which the view holds and answers itself.
    const cancel = new Event("cancel", { cancelable: true });
    const back = untilTraversed();
    act(() => view.dispatchEvent(cancel));
    expect(cancel.defaultPrevented).toBe(true);
    await back();
    expect(dialog()).toBeNull();
    expect(location.hash).toBe("#one");
    expect(document.activeElement).toBe(inspect("Variants"));
  });

  it("closes by Back, and opens again by Forward", async () => {
    location.hash = "#one";
    draw();
    await userEvent.click(inspect("Narrow"));
    const back = untilTraversed();
    act(() => history.back());
    await back();
    expect(dialog()).toBeNull();
    expect(location.hash).toBe("#one");
    expect(document.activeElement).toBe(inspect("Narrow"));
    const forward = untilTraversed();
    act(() => history.forward());
    await forward();
    expect(page().getByRole("dialog", { name: "Inspect: Narrow" })).toBeTruthy();
  });

  it("closes by Close, once however often it is asked", async () => {
    location.hash = "#one";
    draw();
    await userEvent.click(inspect("Variants"));
    // Watched, and let through: the view closes once its one Back lands.
    const back = vi.spyOn(history, "back");
    const landed = untilTraversed();
    const close = within(dialog() as HTMLElement).getByRole("button", { name: "Close" });
    act(() => {
      close.click();
      close.click();
    });
    expect(back).toHaveBeenCalledOnce();
    await landed();
    expect(dialog()).toBeNull();
    expect(location.hash).toBe("#one");
  });

  it("opened by a link or a reload, closes to its frame's address in place of its own, with focus on its Inspect button", async () => {
    location.hash = "#one/variants/inspect";
    draw();
    const before = history.length;
    expect(page().getByRole("dialog", { name: "Inspect: Variants" })).toBeTruthy();
    await userEvent.click(within(dialog() as HTMLElement).getByRole("button", { name: "Close" }));
    expect(dialog()).toBeNull();
    expect(location.hash).toBe("#one/variants");
    expect(history.length).toBe(before);
    expect(document.activeElement).toBe(inspect("Variants"));
  });

  it("reloaded on a step it pushed before, closes as a link's does: to its frame's address, never back off the step", async () => {
    // A reload keeps the step's state, but the document that pushed it is gone.
    history.replaceState({ wbInspect: -1 }, "", "#one/variants/inspect");
    draw();
    const back = vi.spyOn(history, "back");
    await userEvent.click(within(dialog() as HTMLElement).getByRole("button", { name: "Close" }));
    expect(back).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
    expect(location.hash).toBe("#one/variants");
  });

  it("closes when the browser closes the dialog by itself", async () => {
    location.hash = "#one";
    draw();
    await userEvent.click(inspect("Variants"));
    const back = untilTraversed();
    act(() => (dialog() as HTMLDialogElement).close());
    await back();
    expect(dialog()).toBeNull();
    expect(location.hash).toBe("#one");
  });
});

describe("Fit", () => {
  it("magnifies the component to fit the board in quarter steps, from 1× to 4×", () => {
    // In the room inside the board's padding: 100 × 40 in 400 × 200 fits 4×; in 220 × 120, 2.75× across but 3× down.
    expect(fitScale({ width: 100, height: 40 }, { width: 400, height: 200 })).toBe(4);
    expect(fitScale({ width: 80, height: 40 }, { width: 220, height: 120 })).toBe(2.75);
    expect(fitScale({ width: 100, height: 100 }, { width: 920, height: 180 })).toBe(1.75);
  });

  it("never goes under 1×: a component too big scrolls", () => {
    expect(fitScale({ width: 900, height: 40 }, { width: 400, height: 200 })).toBe(1);
  });

  it("is 1× until both are measured", () => {
    expect(fitScale({ width: 0, height: 0 }, { width: 480, height: 280 })).toBe(1);
    expect(fitScale({ width: 100, height: 40 }, { width: 0, height: 0 })).toBe(1);
  });
});
