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

/** Opens the isolated view at `hash`, pins the part `target` finds in the light board's shadow root by a click, and gives the Part panel once its table is drawn. */
async function open(hash: string, target: string) {
  location.hash = hash;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root?.render(<Workbench title="@loupe/patterns" intro="Patterns." nav="Patterns" pages={PATTERNS} stylesheet={WORKBENCH_STYLESHEET} folder="packages/patterns/src/" storage={STORAGE} frameWidth={SHEET_WIDTH} inspect={INSPECT} />),
  );
  const part = () => document.querySelector('dialog[open] [data-wb-isolated-board][data-theme="light"] [data-loupe-surface]')?.shadowRoot?.querySelector(target) as Element | null | undefined;
  await vi.waitFor(() => expect(part()).toBeTruthy());
  await userEvent.click(part() as Element);
  const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement | null;
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy(), { timeout: 5000 });
  return panel() as HTMLElement;
}

/** Opens the isolated view of Legend's marks at `textSize`, and pins the light board's first "on some" mark by a click. */
function pin(textSize: number) {
  localStorage.setItem(`${STORAGE}:text-size`, String(textSize));
  return open("#legend/marks/inspect", '[data-legend-mark="some"]');
}

/** A row of the panel by its property: the values it draws and its token's words. */
function row(panel: HTMLElement, property: string) {
  const found = panel.querySelector(`.wb-part-row[data-property="${property}"]`);
  if (!found) throw new Error(`No ${property} row: ${[...panel.querySelectorAll<HTMLElement>(".wb-part-row")].map((each) => each.dataset.property).join(", ")}.`);
  return { values: [...found.querySelectorAll(".wb-part-value")].map((value) => value.textContent?.trim()), token: found.querySelector(".wb-part-cell-token")?.textContent?.trim() };
}

/** A length as the panel's cell says it: two decimals at most (`rows.ts`, `cellPx`). */
const px = (value: number) => String(Number(value.toFixed(2)));

describe.each([16, 20])("the Part panel on a pattern's page at %ipx", (textSize) => {
  it("traces a value to the token the pattern's own rule names, and the type step it sets, in full", async () => {
    const panel = await pin(textSize);
    expect(panel.querySelector("h3")?.textContent).toBe("Swatch");
    // `[data-legend-mark="some"]` in legend.css: the colours of a value on some Instances.
    expect(row(panel, "color")).toEqual({ values: ["0.24 0.011 176 / 16%", "1 0 0 / 14%"], token: "mixed-edge" });
    expect(row(panel, "background-color")).toEqual({ values: ["0.92 0.005 95", "0.35 0 0"], token: "mixed" });
    // The Legend's `font: var(--font-meta)`, inherited, in the text unit that grows with the text size.
    expect(row(panel, "font-size")).toEqual({ values: [px((11 * textSize) / 16)], token: "size(11) · meta" });
  });

  it("gives a literal the token it equals and the line that writes it", async () => {
    const panel = await pin(textSize);
    expect(row(panel, "width")).toEqual({ values: ["10"], token: `literal= space-lg, not the tokenswatch.css:${lineOf("swatch.css", "width: 10px")}` });
    expect(row(panel, "border-radius")).toEqual({ values: ["2"], token: "radius-2xs" });
  });
});

/** The line of `icon.tsx` that writes the glyphs' stroke, from 1, read as the panel reads it: through `UI_SOURCES`. */
async function strokeLine(): Promise<number> {
  const read = Object.entries(UI_SOURCES.code ?? {}).find(([path]) => path.endsWith("/src/icon/icon.tsx"))?.[1];
  const at = String((await read?.()) ?? "").split("\n").findIndex((line) => line.includes("strokeWidth={1.25}"));
  if (at < 0) throw new Error("icon.tsx writes no strokeWidth={1.25}.");
  return at + 1;
}

describe("a literal by design", () => {
  it("names its home, the line of its component's source that writes it: a notice's glyph's stroke in icon.tsx", async () => {
    const line = await strokeLine();
    // React says where the first 10,000 elements it makes in a second were written, and no more
    // (parts.ts): the pages the tests before this one drew can use them up, and Icon has no file then.
    await new Promise((done) => setTimeout(done, 1100));
    // A glyph in a card, not in a button: a click on a control can reach the component before the board takes it.
    const panel = await open("#notice/amber/inspect", "[data-icon]");
    expect(panel.querySelector("h3")?.textContent).toMatch(/Icon$/);
    // The reading is said at once, its home once `icon.tsx` is read, which may be the first time Vite serves it.
    await vi.waitFor(() => expect(row(panel, "stroke-width")).toEqual({ values: ["1.25"], token: `literalicon.tsx:${line}` }), { timeout: 5000 });
    expect(within(panel).getByRole("button", { name: `Open icon.tsx:${line} in the editor` })).toBeTruthy();
  });
});
