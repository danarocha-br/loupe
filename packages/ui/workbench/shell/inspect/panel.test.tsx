// @vitest-environment jsdom
// The Part panel (panel.tsx), as a reader uses it: a region named for the pinned part, its kind and
// file, and a table of its values, in sections, each row its token first, with Light and Dark only where they differ; Tab reaches
// the file, each token and each copy button in order; a token or a literal's rule opens where it is
// written, a copy button copies the CSS that writes its row, and the status region says so. Then,
// in the isolated view: the panel opens beside the boards as a part is pinned, and the top bar says
// a text size of the page's own. jsdom has no cascade: the readings here are made by hand, and what
// a real trace reads is `panel.browser.test.tsx`'s.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../../../src/index.js";
import { Example, type Page, Workbench } from "../index.js";
import type { Explained } from "./explain/index.js";
import { PartPanel } from "./panel.js";
import type { Part } from "./parts.js";
import type { Read } from "./reading.js";
import { resolveSources } from "./sources.js";
import type { Formula, TracedValue } from "./trace.js";
import { freshView } from "./view.fixture.js";

/** This package's `tokens.ts`, as its workbench reads it. */
const TOKENS = Object.values(import.meta.glob<string>("../../../src/tokens.ts", { query: "?raw", import: "default", eager: true }))[0] as string;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CODE = "// Buttons.\n\n/** Presses. */\nexport function Button() {}\n";
const SOURCES = resolveSources([
  {
    from: "packages/ui/workbench/",
    tokens: { "../src/tokens.ts": TOKENS },
    code: { "../src/button/button.tsx": async () => CODE },
  },
]);

/** The line `tokens.ts` writes `needle` on, after `after`. */
function tokensLine(after: string, needle: string): number {
  const lines = TOKENS.split("\n");
  const start = lines.findIndex((line) => line.includes(after));
  return lines.findIndex((line, at) => at > start && line.includes(needle)) + 1;
}

const one = (token: string, times = 1): Formula => ({ terms: [{ token, times }], constant: 0 });
const value = (property: string, drawn: string, tokens: readonly string[] = [], formula?: Formula): TracedValue => ({ property, value: drawn, tokens, formula, literal: tokens.length === 0 });

/** A board's reading of a button: 36 high, its corner a literal 2px, its text white or near black. */
function readOf(theme: "light" | "dark", explained: readonly Explained[]): Read {
  const ink = theme === "light" ? "#FFFFFF" : "#141414";
  const values = [
    value("height", "36px", ["height-lg"], one("height-lg")),
    value("width", "80px"),
    value("padding-top", "8px", ["space-md"], one("space-md")),
    ...["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"].map((property) => value(property, "2px")),
    value("min-height", "20px"),
    value("color", theme === "light" ? "rgb(255, 255, 255)" : "rgb(20, 20, 20)", ["on-primary"]),
  ];
  return { trace: { values, tokens: { "on-primary": ink }, animating: false }, explained };
}

const RADIUS: readonly Explained[] = ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"].map((property) => ({
  property,
  value: "2px",
  equals: ["radius-2xs"],
  source: { selector: "[data-chip]", written: "2px", layer: "primitives", important: false, inherited: false, file: "packages/ui/src/chip-group/chip-group.css", line: 53 },
  unclear: null,
}));
const EXPLAINED: readonly Explained[] = [...RADIUS, { property: "min-height", value: "20px", equals: [], source: null, unclear: "value" }];

let container: HTMLElement | undefined;
let root: Root | undefined;
let said: string[] = [];

/**
 * The panel of a Button pinned, read on both boards; `light` and `dark` stand in for their
 * readings; `name` is the part's name, as a page may rename it.
 */
async function drawPanel({ light: lightRead, dark: darkRead, name = "Button" }: { light?: Read; dark?: Read; name?: string } = {}) {
  container = document.createElement("div");
  document.body.append(container);
  const element = document.createElement("button");
  const part: Part = { name, kind: "Primitive", source: { file: "packages/ui/src/button/button.tsx", name: "Button" }, builtFrom: [{ name: "button", kind: "UI SDK" }], element, children: [] };
  const light = lightRead ?? readOf("light", EXPLAINED);
  const dark = darkRead ?? readOf("dark", EXPLAINED);
  said = [];
  root = createRoot(container);
  await act(async () => root?.render(<PartPanel part={part} light={light} dark={dark} sources={SOURCES} say={(words) => said.push(words)} />));
  return within(container);
}

/** The table's rows, as their cells' words. */
const cells = (table: HTMLElement) => within(table).getAllByRole("row").map((row) => [...row.children].map((cell) => cell.textContent?.trim()).join(" | "));

let fetched: string[] = [];

// jsdom has no modal: the view's is stood in for in its tests.
HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

beforeEach(() => {
  freshView();
  fetched = [];
  vi.stubGlobal("fetch", async (url: string) => {
    fetched.push(url);
    return new Response(null, { status: 200 });
  });
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the Part panel", () => {
  it("is a region named for the part: its kind, what it is built from, and its file at the line", async () => {
    const panel = await drawPanel();
    const region = panel.getByRole("region", { name: "Button" });
    const facts = [...region.querySelectorAll("dt")].map((term) => `${term.textContent}: ${term.nextElementSibling?.textContent}`);
    expect(facts).toEqual(["Kind: Primitive", "Built on: button (UI SDK)", "File: button.tsx:4"]);
    expect(within(region).getByRole("button", { name: "Open button.tsx:4 in the editor" })).toBeTruthy();
  });

  it("tables its values by section, token first, Light and Dark said only in a row they differ in", async () => {
    const panel = await drawPanel();
    const table = panel.getByRole("table", { name: "Values" });
    expect(within(table).getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Property", "Token", "Value"]);
    expect(within(table).getAllByRole("rowheader").map((header) => header.textContent)).toEqual(["Layout", "height", "width", "min-height", "padding-top", "Shape", "radius", "Colour", "text"]);
    expect(cells(table)).toEqual([
      "Property | Token | Value",
      "Layout",
      "height | height-lg | 36",
      "width | laid out | 80",
      "min-height | literalsource unclear | 20",
      "padding-top | space-md | 8",
      "Shape",
      "radius | literal= radius-2xs, not the tokenchip-group.css:53 | 2",
      "Colour",
      "text | on-primary | Light #FFFFFFDark #141414",
    ]);
    // A label is the property's short name: the whole of it is its title.
    expect(within(table).getByRole("rowheader", { name: "radius" }).title).toBe("border-radius");
  });

  it("leads each row with a small picture of its value, said by no one", async () => {
    const panel = await drawPanel();
    const pictures = [...panel.getByRole("table", { name: "Values" }).querySelectorAll("th .wb-part-picture")];
    expect(pictures).toHaveLength(6);
    expect(pictures.every((picture) => picture.getAttribute("aria-hidden") === "true")).toBe(true);
    // A colour's is one swatch, light and dark halves.
    expect(pictures.at(-1)?.querySelector(".wb-part-swatch")).toBeTruthy();
  });

  it("writes a text style that comes whole of one role as its font, then its numbers on a line, a row each", async () => {
    const role = (property: string, drawn: string) => value(property, drawn, ["font-body-strong"]);
    const read: Read = { trace: { values: [role("font-family", "system-ui"), role("font-size", "13px"), role("font-weight", "500"), role("line-height", "18px")], tokens: {}, animating: false }, explained: [] };
    const panel = await drawPanel({ light: read, dark: read });
    const table = panel.getByRole("table", { name: "Values" });
    expect(cells(table).slice(1)).toEqual(["Type", "Agfont | body-strong | system-ui", "size | body-strong | 13", "line | body-strong | 18", "weight | body-strong | 500"]);
    expect(table.querySelectorAll(".wb-part-role > tr")).toHaveLength(3);
  });

  it("finds the line of a part a page renamed by its name in its file", async () => {
    const panel = await drawPanel({ name: "GoButton" });
    const region = panel.getByRole("region", { name: "GoButton" });
    expect(await within(region).findByRole("button", { name: "Open button.tsx:4 in the editor" })).toBeTruthy();
  });

  it("says which board the part isn't read on, and why, a dash in its place", async () => {
    const absent = await drawPanel({ dark: "absent" });
    expect(absent.getByText("Not on the dark board: its component drew no such part.")).toBeTruthy();
    expect(cells(absent.getByRole("table", { name: "Values" }))).toContain("height | height-lg | Light 36Dark —");
    act(() => root?.unmount());
    container?.remove();
    const unreadable = await drawPanel({ dark: "unreadable" });
    expect(unreadable.getByText("Its values couldn't be read on the dark board.")).toBeTruthy();
  });

  it("is reached by Tab in order: the file, then each row's tokens and copy button, and a literal's rule", async () => {
    const panel = await drawPanel();
    act(() => panel.getByRole("button", { name: "Open button.tsx:4 in the editor" }).focus());
    const order: string[] = [];
    for (let at = 0; at < 9; at++) {
      order.push(document.activeElement?.getAttribute("aria-label") ?? "");
      await userEvent.tab();
    }
    expect(order).toEqual([
      "Open button.tsx:4 in the editor",
      "Open height-lg in the editor",
      "Copy var(--height-lg)",
      "Open space-md in the editor",
      "Copy var(--space-md)",
      "Open chip-group.css:53 in the editor",
      "Open on-primary in the editor",
      "Copy var(--on-primary)",
      "",
    ]);
  });

  it("opens a token where tokens.ts writes it, a literal's rule at its line, and the part's file, by the dev server", async () => {
    const panel = await drawPanel();
    await userEvent.click(panel.getByRole("button", { name: "Open height-lg in the editor" }));
    act(() => panel.getByRole("button", { name: "Open space-md in the editor" }).focus());
    await userEvent.keyboard("{Enter}");
    await userEvent.click(panel.getByRole("button", { name: "Open chip-group.css:53 in the editor" }));
    await userEvent.click(panel.getByRole("button", { name: "Open button.tsx:4 in the editor" }));
    expect(fetched.map((url) => decodeURIComponent(url.slice(url.indexOf("=") + 1)))).toEqual([
      `packages/ui/src/tokens.ts:${tokensLine("export const HEIGHT", "lg:")}`,
      `packages/ui/src/tokens.ts:${tokensLine("export const SPACE", "md:")}`,
      "packages/ui/src/chip-group/chip-group.css:53",
      "packages/ui/src/button/button.tsx:4",
    ]);
  });

  it("says when the dev server doesn't answer", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    const panel = await drawPanel();
    await userEvent.click(panel.getByRole("button", { name: "Open height-lg in the editor" }));
    await vi.waitFor(() => expect(said).toEqual(["Couldn't open tokens.ts: the dev server didn't answer"]));
  });

  it("copies the CSS that writes a row, and says it did, or that it couldn't", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const panel = await drawPanel();
    act(() => panel.getByRole("button", { name: "Copy var(--height-lg)" }).focus());
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(said).toEqual(["Copied var(--height-lg)"]));
    expect(writeText).toHaveBeenCalledWith("var(--height-lg)");
    writeText.mockRejectedValueOnce(new Error("Refused"));
    await userEvent.click(panel.getByRole("button", { name: "Copy var(--space-md)" }));
    await vi.waitFor(() => expect(said).toEqual(["Copied var(--height-lg)", "Couldn't copy var(--space-md)"]));
  });

  it("names a literal by design's home, its component's source at the line, which opens there, and has nothing axe objects to", async () => {
    container = document.createElement("div");
    document.body.append(container);
    const element = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const part: Part = { name: "PointerIcon", kind: "Primitive", source: { file: "packages/ui/src/icon/icon.tsx", name: "PointerIcon" }, builtFrom: [], element, children: [] };
    const stroke: Explained = { property: "stroke-width", value: "1.25px", equals: [], source: null, unclear: "attribute" };
    const read: Read = { trace: { values: [value("stroke-width", "1.25px")], tokens: {}, animating: false }, explained: [stroke], homes: { "stroke-width": { file: "packages/ui/src/icon/icon.tsx", line: 35 } } };
    root = createRoot(container);
    await act(async () => root?.render(<PartPanel part={part} light={read} dark={read} sources={SOURCES} say={() => {}} />));
    const table = within(container).getByRole("table", { name: "Values" });
    expect(cells(table)).toEqual(["Property | Token | Value", "Shape", "stroke width | literalicon.tsx:35 | 1.25"]);
    await userEvent.click(within(table).getByRole("button", { name: "Open icon.tsx:35 in the editor" }));
    expect(fetched.map((url) => decodeURIComponent(url.slice(url.indexOf("=") + 1)))).toEqual(["packages/ui/src/icon/icon.tsx:35"]);
    const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });

  it("has nothing axe objects to", async () => {
    await drawPanel();
    const results = await axe.run(container as HTMLElement, { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("the Part panel in the isolated view", () => {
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
  const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
  const view = () => within(dialog());

  beforeEach(() => {
    vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    });
    vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    });
  });
  afterEach(() => {
    localStorage.removeItem("loupe-test-panel:text-size");
    history.replaceState(null, "", location.pathname);
  });

  function drawView() {
    location.hash = "#button/variants/inspect";
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    function Host() {
      const [inspect] = useState(() => [{ from: "packages/ui/workbench/", tokens: { "../src/tokens.ts": TOKENS }, code: { "../src/button/button.tsx": async () => CODE } }]);
      return <Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet="" folder="src/" storage="loupe-test-panel" inspect={inspect} />;
    }
    act(() => root?.render(<Host />));
  }

  it("opens beside the boards as a part is pinned, named for it, and closes as it is unpinned", async () => {
    const region = await pinButton();
    expect(region.closest(".wb-isolated-boards")).not.toBeNull();
    // jsdom can't trace: the panel says so rather than show values it couldn't read.
    expect(within(region).getByText("Its values couldn't be read on this page.")).toBeTruthy();
    // Esc, the dialog's cancel, unpins first.
    act(() => dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(view().queryByRole("region")).toBeNull();
  });

  /** The view with the Button pinned from the parts tree, and its panel. */
  async function pinButton() {
    drawView();
    await userEvent.click(view().getByRole("button", { name: "Parts" }));
    act(() => view().getByRole("treeitem", { name: /^Button/ }).focus());
    await act(() => userEvent.keyboard("{Enter}"));
    return view().getByRole("region", { name: "Button" });
  }

  it("leaves the view's letter keys alone while focus is in it", async () => {
    const region = await pinButton();
    const file = await vi.waitFor(() => within(region).getByRole("button", { name: "Open button.tsx:4 in the editor" }));
    act(() => file.focus());
    const strip = () => within(view().getByRole("toolbar", { name: "Inspect tools" }));
    const pressed = () => strip().getAllByRole("button").map((button) => `${button.textContent} ${button.getAttribute("aria-pressed")}`);
    const before = pressed();
    await act(() => userEvent.keyboard("bstrp"));
    expect(pressed()).toEqual(before);
    expect(view().getByRole("tree", { name: "Parts" })).toBeTruthy();
    expect(document.activeElement).toBe(file);
  });

  it("gives focus in it to the board the part was pinned on, as Esc unpins", async () => {
    const region = await pinButton();
    const file = await vi.waitFor(() => within(region).getByRole("button", { name: "Open button.tsx:4 in the editor" }));
    act(() => file.focus());
    act(() => {
      dialog().dispatchEvent(new Event("cancel", { cancelable: true }));
    });
    expect(view().queryByRole("region")).toBeNull();
    expect(document.activeElement).toBe(view().getByRole("group", { name: "Light board" }));
  });

  it("has nothing axe objects to, the panel open", async () => {
    const region = await pinButton();
    await vi.waitFor(() => within(region).getByRole("button", { name: "Open button.tsx:4 in the editor" }));
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });

  it("says, in the top bar, a text size of the page's own", () => {
    drawView();
    expect(dialog().querySelector(".wb-isolated-size")).toBeNull();
    act(() => root?.unmount());
    container?.remove();
    localStorage.setItem("loupe-test-panel:text-size", "20");
    drawView();
    expect(dialog().querySelector(".wb-isolated-size")?.textContent).toBe("Text size 20px");
  });
});
