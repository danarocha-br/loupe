// The Part panel and the pinned pill (panel.tsx, rows.ts, labels.tsx) on a primitive, in Chromium,
// at 16px and at 20px: a Button pinned by a click on the light board, its values traced to their
// tokens as the real cascade draws them, a type step's size its formula in full, and the pill
// saying its size with its tokens. The table's roles and keys, and the part's file and line, are
// `panel.test.tsx`'s: Vitest serves the modules from the package's root, where the parts can't tell
// a component's package from its file (parts.ts). A pattern's half is `@loupe/patterns`'
// (`workbench/panel.browser.test.tsx`).

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "../../../src/index.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { Example, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { px } from "./labels.js";
import { UI_SOURCES } from "./ui-sources.js";
import { freshView, halfOf } from "./view.fixture.js";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="looks" title="Looks">
      <Button>Widen</Button>
    </Example>,
  ],
};

/** The package's own files, as its workbench gives them (`../../main.tsx`). */
const INSPECT = [UI_SOURCES];

const STORAGE = "loupe-test-panel";

beforeAll(() => {
  // The page's CSS, as `mountWorkbench` installs it.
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

/** Opens the isolated view of the Looks frame at `textSize`, and pins the light board's Button by a click: the light half has its pill. */
async function pin(textSize: number) {
  freshView();
  localStorage.setItem(`${STORAGE}:text-size`, String(textSize));
  location.hash = "#button/looks/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage={STORAGE} inspect={INSPECT} />));
  const light = () => document.querySelector('dialog[open] [data-wb-isolated-board][data-theme="light"]') as HTMLElement | null;
  await vi.waitFor(() => expect(light()?.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector("button")).toBeTruthy());
  const button = light()?.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector("button") as HTMLElement;
  await userEvent.click(button);
  const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement | null;
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy());
  return { panel: panel() as HTMLElement, button, light: halfOf(light() as HTMLElement) };
}

/** A row of the panel by its property: its value cells' words and its token cell's. */
function row(panel: HTMLElement, property: string) {
  const header = [...panel.querySelectorAll('th[scope="row"]')].find((cell) => cell.textContent === property);
  if (!header) throw new Error(`No ${property} row: ${[...panel.querySelectorAll('th[scope="row"]')].map((cell) => cell.textContent).join(", ")}.`);
  const cells = [...(header.parentElement as HTMLElement).querySelectorAll("td")].map((cell) => cell.textContent?.trim());
  return { values: cells.slice(0, -1), token: cells.at(-1) };
}

describe.each([16, 20])("the Part panel on a primitive at %ipx", (textSize) => {
  it("traces each value to its token: a height, a padding pair, a type step's size in full, a corner", async () => {
    const { panel } = await pin(textSize);
    expect(row(panel, "height")).toEqual({ values: ["28"], token: "height-md" });
    expect(row(panel, "padding-inline")).toEqual({ values: ["10"], token: "space-lg" });
    expect(row(panel, "gap")).toEqual({ values: ["4"], token: "space-xs" });
    // The text unit grows with the text size; the role names the step.
    expect(row(panel, "font-size")).toEqual({ values: [px((12 * textSize) / 16)], token: "size(12) · control" });
    expect(row(panel, "border-radius")).toEqual({ values: ["8"], token: "radius-md" });
    // A colour as tokens.ts writes it, light and dark apart, and each theme's token where they differ: `hover` light, `sunk` dark.
    expect(row(panel, "background-color")).toEqual({ values: ["#ECECE9", "#2B2B2B"], token: "LighthoverDarksunk" });
  });

  it("reads the part again as the component changes it, its pill too", async () => {
    const { panel, light } = await pin(textSize);
    // What a state of its own would do: the Button made large, on each board.
    for (const surface of document.querySelectorAll("dialog[open] [data-loupe-surface]")) surface.shadowRoot?.querySelector("button")?.setAttribute("data-size", "lg");
    await vi.waitFor(() => expect(row(panel, "height")).toEqual({ values: ["36"], token: "height-lg" }));
    await vi.waitFor(() => expect(light.querySelector(".wb-label")?.textContent).toMatch(/· laid out × height-lg$/));
  });

  it("adds the tokens to the pinned pill: its size, laid out across and height-md down", async () => {
    const { light, button } = await pin(textSize);
    const label = () => light.querySelector(".wb-label")?.textContent;
    await vi.waitFor(() => expect(label()).toBe(`${px(button.offsetWidth)} × ${px(button.offsetHeight)} · laid out × height-md`));
  });
});
