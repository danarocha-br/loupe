// The isolated view's Part panel (`@loupe/ui/workbench`) on a pattern's page, in Chromium, at 16px
// and at 20px: a mark of the Legend pinned by a click on the light board, as this workbench draws
// it, its values traced to their tokens through the pattern's own rules (`legend.css`, in the
// `patterns` layer: its colours, and the type step it inherits from the Legend), and its literals to
// the line that writes them. The mark, not the Legend: Vitest serves this package's modules from its
// root, where the parts can't tell a pattern's component from its file (`parts.ts`), and the mark is
// `@loupe/ui`'s Swatch. The panel's roles, keys and the pill are `@loupe/ui`'s
// (`workbench/shell/inspect/panel.test.tsx`, `panel.browser.test.tsx`).

import { UI_SOURCES, WORKBENCH_PAGE_CSS, Workbench } from "@loupe/ui/workbench";
import { within } from "@testing-library/dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { SHEET_WIDTH } from "../src/samples.js";
import { PATTERNS } from "./patterns.js";
import { PATTERNS_SOURCES } from "./sources.js";
import { WORKBENCH_STYLESHEET } from "./stylesheet.js";

/** What this workbench gives the panel (`main.tsx`). */
const INSPECT = [UI_SOURCES, PATTERNS_SOURCES];

const STORAGE = "loupe-test-patterns-panel";

beforeAll(() => {
  // The page's CSS, as `mountWorkbench` installs it: the view laid out as the workbench draws it.
  const style = document.createElement("style");
  style.textContent = WORKBENCH_PAGE_CSS;
  document.head.append(style);
});

let container: HTMLElement | undefined;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  localStorage.removeItem(`${STORAGE}:text-size`);
  history.replaceState(null, "", location.pathname);
});

/** The line of a `.css` file the workbench gives that holds `needle`, from 1. */
function lineOf(file: string, needle: string): number {
  const text = INSPECT.flatMap((each) => Object.entries(each.css ?? {})).find(([path]) => path.endsWith(`/${file}`))?.[1] ?? "";
  return text.split("\n").findIndex((line) => line.includes(needle)) + 1;
}

/** Opens the isolated view of Legend's states at `textSize`, and pins the light board's first "on some" mark by a click. */
async function pin(textSize: number) {
  localStorage.setItem(`${STORAGE}:text-size`, String(textSize));
  location.hash = "#legend/states-drawn/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root?.render(<Workbench title="@loupe/patterns" intro="Patterns." nav="Patterns" pages={PATTERNS} stylesheet={WORKBENCH_STYLESHEET} folder="packages/patterns/src/" storage={STORAGE} frameWidth={SHEET_WIDTH} inspect={INSPECT} />),
  );
  const mark = () => document.querySelector('dialog[open] [data-wb-isolated-board][data-theme="light"] [data-loupe-surface]')?.shadowRoot?.querySelector('[data-legend-mark="some"]') as HTMLElement | null | undefined;
  await vi.waitFor(() => expect(mark()).toBeTruthy());
  await userEvent.click(mark() as HTMLElement);
  const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement | null;
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy());
  return panel() as HTMLElement;
}

/** A row of the panel by its property: its value cells' words and its token cell's. */
function row(panel: HTMLElement, property: string) {
  const header = [...panel.querySelectorAll('th[scope="row"]')].find((cell) => cell.textContent === property);
  if (!header) throw new Error(`No ${property} row: ${[...panel.querySelectorAll('th[scope="row"]')].map((cell) => cell.textContent).join(", ")}.`);
  const cells = [...(header.parentElement as HTMLElement).querySelectorAll("td")].map((cell) => cell.textContent?.trim());
  return { values: cells.slice(0, -1), token: cells.at(-1) };
}

const px = (value: number) => String(Math.round(value * 10) / 10);

describe.each([16, 20])("the Part panel on a pattern's page at %ipx", (textSize) => {
  it("traces a value to the token the pattern's own rule names, and the type step it sets, in full", async () => {
    const panel = await pin(textSize);
    expect(panel.querySelector("h3")?.textContent).toBe("Swatch");
    // `[data-legend-mark="some"]` in legend.css: the colours of a value on some Instances.
    expect(row(panel, "color")).toEqual({ values: ["#1B222029", "#FFFFFF24"], token: "mixed-edge" });
    expect(row(panel, "background-color")).toEqual({ values: ["#E6E5E1", "#3A3A3A"], token: "mixed" });
    // The Legend's `font: var(--font-meta)`, inherited, in the text unit that grows with the text size.
    expect(row(panel, "font-size")).toEqual({ values: [px((11 * textSize) / 16)], token: "size(11) · meta" });
  });

  it("gives a literal the token it equals and the line that writes it", async () => {
    const panel = await pin(textSize);
    expect(row(panel, "width")).toEqual({ values: ["10"], token: `literal= space-lg, not the tokenswatch.css:${lineOf("swatch.css", "width: 10px")}` });
    expect(row(panel, "border-radius")).toEqual({ values: ["2"], token: "radius-2xs" });
  });
});

/** The line of `icon.tsx` that writes the glyphs' stroke, from 1. */
const strokeLine = () => {
  const text = Object.values(import.meta.glob<string>("../../ui/src/icon/icon.tsx", { query: "?raw", import: "default", eager: true }))[0] ?? "";
  const at = text.split("\n").findIndex((line) => line.includes("strokeWidth={1.5}"));
  if (at < 0) throw new Error("icon.tsx writes no strokeWidth={1.5}.");
  return at + 1;
};

describe("a literal by design", () => {
  it("names its home, the line of its component's source that writes it: a notice's glyph's stroke in icon.tsx", async () => {
    location.hash = "#notice/states-drawn/inspect";
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() =>
      root?.render(<Workbench title="@loupe/patterns" intro="Patterns." nav="Patterns" pages={PATTERNS} stylesheet={WORKBENCH_STYLESHEET} folder="packages/patterns/src/" storage={STORAGE} frameWidth={SHEET_WIDTH} inspect={INSPECT} />),
    );
    const icon = () => document.querySelector('dialog[open] [data-wb-isolated-board][data-theme="light"] [data-loupe-surface]')?.shadowRoot?.querySelector("[data-icon]") as SVGElement | null | undefined;
    await vi.waitFor(() => expect(icon()).toBeTruthy());
    // A glyph in a card, not in a button: a click on a control can reach the component before the board takes it.
    await userEvent.click(icon() as SVGElement);
    const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement | null;
    const line = strokeLine();
    await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy(), { timeout: 5000 });
    expect(panel()?.querySelector("h3")?.textContent).toMatch(/Icon$/);
    // The reading is said at once, its home once `icon.tsx` is read, which may be the first time Vite serves it.
    await vi.waitFor(() => expect(row(panel() as HTMLElement, "stroke-width")).toEqual({ values: ["1.5"], token: `literalicon.tsx:${line}` }), { timeout: 5000 });
    expect(within(panel() as HTMLElement).getByRole("button", { name: `Open icon.tsx:${line} in the editor` })).toBeTruthy();
  });
});
