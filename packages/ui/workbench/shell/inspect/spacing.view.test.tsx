// @vitest-environment jsdom
// Spacing in the isolated view (spacing.tsx, focus.tsx), as a reader uses it: S on a board turns it
// on and says so; the part pointed at, or pinned, gets its bands and a value on each side that
// isn't zero, on the board with its chip, its outline alone on the other; rested on or pinned, each pill
// adds its token. A pill with no room left is a numbered dot, and its number marks its rows in the Part
// panel; the pin is said once its values are read, with how many the panel lists.
//
// jsdom lays nothing out and has no cascade: the tests lay the boards out themselves (`layOut`),
// give the Button its padding in its own `style`, and stand in for the reading a trace would make
// (`reading.js`). What Chromium draws is `spacing.browser.test.tsx`'s.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../../src/index.js";
import { Example, type Page, Workbench } from "../index.js";
import { REST } from "./pointed.js";
import type { Reading } from "./rows.js";
import type { Formula, TracedValue } from "./trace.js";
import { freshView, halfOf } from "./view.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const one = (token: string): Formula => ({ terms: [{ token, times: 1 }], constant: 0 });
const value = (property: string, drawn: string, token?: string): TracedValue => ({ property, value: drawn, tokens: token ? [token] : [], formula: token ? one(token) : undefined, literal: !token });

/** What a trace would read of the Button: 28 high, laid out across, 10 each side across, nothing down. */
const READING: Reading = {
  trace: {
    values: [
      value("width", "120px"),
      value("height", "28px", "height-md"),
      value("padding-top", "0px"),
      value("padding-bottom", "0px"),
      value("padding-left", "10px", "space-lg"),
      value("padding-right", "10px", "space-lg"),
    ],
    tokens: { "height-md": "28px", "space-lg": "10px" },
    animating: false,
  },
  explained: [],
};

vi.mock("./reading.js", () => ({ readPart: () => READING, withHomes: () => undefined, transitionsIn: () => undefined }));

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="variants" title="Variants">
      <Button>Go</Button>
    </Example>,
  ],
};

let container: HTMLElement | undefined;
let root: Root | undefined;
const draw = async () => {
  location.hash = "#button/variants/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-spacing" />));
  // The Button's padding, and no border, in its own style on each board, as its stylesheet would give them.
  for (const board of [lightBoard(), darkBoard()]) goOn(board).style.cssText = "padding: 0px 10px; border: 0";
  // The boards hear the change by their observers: let them read it now.
  await act(async () => {});
};

const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
const view = () => within(dialog());
const lightBoard = () => view().getByRole("group", { name: "Light board" });
const darkBoard = () => view().getByRole("group", { name: "Dark board" });
const strip = () => view().getByRole("toolbar", { name: "Inspect tools" });
const button = (name: string) => within(strip()).getByRole("button", { name });
const goOn = (board: HTMLElement) => within(board.querySelector("[data-loupe-surface]")?.shadowRoot as unknown as HTMLElement).getByRole("button", { name: "Go" });
const status = () => view().getByRole("status");
const keys = (text: string) => act(() => userEvent.keyboard(text));
const leave = () => act(() => halfOf(lightBoard()).dispatchEvent(new Event("pointerleave")));
/** What each board draws: its bands, by band and side, its gaps, and its labels' words. */
const drawn = () =>
  [lightBoard(), darkBoard()].map(halfOf).map((half) => ({
    bands: [...half.querySelectorAll(".wb-spacing-band")].map((band) => [band.getAttribute("data-band"), band.getAttribute("data-side")].filter(Boolean).join(" ")),
    labels: [...half.querySelectorAll(".wb-label")].map((label) => label.textContent),
  }));

/** The pointer rests where it is, long enough for the part under it to be read. */
const rest = () => act(() => new Promise<void>((done) => setTimeout(done, REST * 2)));
/** The pointer never rests: the part under it is never read, however slowly the test runs. */
const neverRest = () => {
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, wait?: number) => (wait === REST ? 0 : real(run, wait))) as typeof setTimeout);
};

/** The Button, mid-board, so its pills have room on either side. */
const middle = (element: Element) => (element.getRootNode() instanceof ShadowRoot && element.textContent === "Go" ? new DOMRect(300, 200, 120, 28) : undefined);

/** Lays the boards out: each part at 100, 100, 120 by 28 from its board's top left, or as `size` says; each board 800 by 600. */
function layOut(size: (element: Element) => DOMRect | undefined = middle) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return size(this) ?? (this.getRootNode() instanceof ShadowRoot ? new DOMRect(100, 100, 120, 28) : new DOMRect(0, 0, 0, 0));
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
}

HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, "", location.pathname);
});

describe("Spacing", () => {
  it("comes on by S on a board, alone, and says so", async () => {
    await draw();
    await keys("s");
    expect(button("Spacing").getAttribute("aria-pressed")).toBe("true");
    expect(button("Bounds").getAttribute("aria-pressed")).toBe("false");
    expect(status().textContent).toBe("Spacing");
    await keys("s");
    expect(status().textContent).toBe("Tools off, component live");
  });

  it("draws the part pointed at: its content, a band on each side that isn't zero and a value for sides alike, on the board with its chip", async () => {
    neverRest();
    await draw();
    await keys("s");
    await act(() => userEvent.hover(goOn(lightBoard())));
    expect(drawn()).toEqual([
      { bands: ["content", "padding right", "padding left"], labels: ["↔ 10"] },
      { bands: [], labels: [] },
    ]);
  });

  it("adds its token once the pointer has rested on it, with nothing pinned, the name alone heavier", async () => {
    await draw();
    await keys("s");
    await act(() => userEvent.hover(goOn(lightBoard())));
    await rest();
    expect(drawn()[0]?.labels).toEqual(["↔ 10 · space-lg"]);
    expect([...halfOf(lightBoard()).querySelectorAll(".wb-label-token")].map((token) => token.textContent)).toEqual(["space-lg"]);
    expect(document.querySelector(".wb-part-panel table")).toBeNull();
    // Another tool reads the part for its own properties: no word of Spacing's is left.
    await keys("b");
    await rest();
    expect(drawn()[0]?.labels).toEqual(["120 × 28 · laid out × height-md"]);
  });

  it("adds each pill's token once the part is pinned, and says the pin with how many values the Part panel lists", async () => {
    await draw();
    await keys("s");
    await act(() => userEvent.click(goOn(darkBoard())));
    leave();
    expect(drawn()).toEqual([
      { bands: [], labels: [] },
      { bands: ["content", "padding right", "padding left"], labels: ["↔ 10 · space-lg"] },
    ]);
    // width, height and padding-inline: the zero sides draw nothing, so they are no rows.
    expect(status().textContent).toBe("Pinned Button, 3 values in the Part panel");
    expect(within(view().getByRole("region", { name: "Button" })).getAllByRole("rowheader").map((header) => header.textContent)).toEqual(["Layout", "width", "height", "padding-inline"]);
  });

  it("hides its drawing from assistive technology, with the outlines", async () => {
    await draw();
    await keys("s");
    await act(() => userEvent.click(goOn(lightBoard())));
    expect(halfOf(lightBoard()).querySelector(".wb-spacing-band")?.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("has nothing axe objects to, drawn on a pinned part", async () => {
    await draw();
    await keys("s");
    await act(() => userEvent.click(goOn(lightBoard())));
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("a numbered dot", () => {
  it("gives its number to the rows of the properties its pill measures", async () => {
    // The Button fills its board: Bounds' pill has no room under it nor over it, and is a dot.
    layOut((element) => (element.getRootNode() instanceof ShadowRoot && element.textContent === "Go" ? new DOMRect(0, 0, 800, 600) : undefined));
    await draw();
    await act(() => userEvent.click(goOn(lightBoard())));
    const dot = halfOf(lightBoard()).querySelector(".wb-label[data-dot]");
    expect(dot?.textContent).toBe("1");
    const table = within(view().getByRole("region", { name: "Button" })).getByRole("table");
    const numbered = [...table.querySelectorAll(".wb-part-dot")].map((each) => `${each.closest("tr")?.dataset.property} ${each.textContent}`);
    expect(numbered).toEqual(["width 1", "height 1"]);
    // Its number is the board's: hidden from assistive technology, as the dot is.
    expect(table.querySelector(".wb-part-dot")?.getAttribute("aria-hidden")).toBe("true");
    // Tools off, the dot goes, and so does its number.
    await keys("b");
    expect(table.querySelector(".wb-part-dot")).toBeNull();
  });
  it("gives Spacing's number to the row of the shorthand its sides are written in", async () => {
    // The Button fills its board: its padding is too thin for a pill, with no room away from it.
    layOut((element) => (element.getRootNode() instanceof ShadowRoot && element.textContent === "Go" ? new DOMRect(0, 0, 800, 600) : undefined));
    await draw();
    await keys("s");
    await act(() => userEvent.click(goOn(lightBoard())));
    expect([...halfOf(lightBoard()).querySelectorAll(".wb-label[data-dot]")].map((dot) => dot.textContent)).toEqual(["1"]);
    const table = within(view().getByRole("region", { name: "Button" })).getByRole("table");
    const numbered = [...table.querySelectorAll(".wb-part-dot")].map((each) => `${each.closest("tr")?.dataset.property} ${each.textContent}`);
    expect(numbered).toEqual(["padding-inline 1"]);
  });
});
