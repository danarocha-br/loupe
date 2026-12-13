// How the Part panel is laid out (panel.css, tweak.css), in Chromium: every row's token starts at
// one edge and its value ends at another, with the props' values on the same one; no token meets
// its value; with Tweak on each row keeps its place and its height, its token and its value made
// editable where they stand; and a row grows only once its value is changed. Axe, its colour
// contrast included, on the panel in both themes.

import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Button } from "../../../src/index.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { Example, PAGE_THEME_ATTRIBUTE, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { forgetTweaks } from "./tweaks/state.js";
import { UI_SOURCES } from "./ui-sources.js";
import { freshView } from "./view.fixture.js";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="variants" title="Variants">
      <Button variant="secondary">Lift</Button>
      <Button variant="secondary">Lift too</Button>
    </Example>,
  ],
};

beforeAll(() => {
  const style = document.createElement("style");
  style.textContent = WORKBENCH_PAGE_CSS;
  document.head.append(style);
});

let container: HTMLElement | undefined;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  act(() => forgetTweaks());
  document.documentElement.removeAttribute(PAGE_THEME_ATTRIBUTE);
  history.replaceState(null, "", location.pathname);
});

const panel = () => document.querySelector("dialog[open] .wb-part-panel") as HTMLElement;
/** The rows of a property, a token and a value each: all but a type role's numbers, beside one another. */
const rows = () => [...panel().querySelectorAll<HTMLElement>(".wb-part-section .wb-part-row")];
const height = () => rows().map((row) => [row.dataset.property, row.offsetHeight]);

/** The view of the Variants frame, its first Button pinned by a click on the light board. */
async function pin() {
  freshView();
  location.hash = "#button/variants/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage="loupe-test-panel-layout" inspect={[UI_SOURCES]} />));
  const button = () => document.querySelector('dialog[open] [data-wb-isolated-board][data-theme="light"] [data-loupe-surface]')?.shadowRoot?.querySelector("button");
  await vi.waitFor(() => expect(button()).toBeTruthy());
  // A click with the mouse elsewhere: over the Button, its hover would draw it in other tokens.
  act(() => {
    button()?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, cancelable: true, detail: 1 }));
  });
  await vi.waitFor(() => expect(panel()?.querySelector("table")).toBeTruthy());
  // The panel glides in as it opens (centre.ts): measured once it stands.
  const gliding = () => document.getAnimations().filter((each) => each.effect instanceof KeyframeEffect && each.effect.target?.contains(panel()) && each.playState === "running");
  await vi.waitFor(() => expect(gliding()).toEqual([]), { timeout: 3000 });
}
const tweak = async () => {
  await userEvent.click(panel().querySelector('[role="switch"]') as HTMLElement);
  await vi.waitFor(() => expect(panel().querySelector('input[type="number"]')).toBeTruthy());
};

/** The left edge of each token's words, and the right edge of each value's, from the panel's, a set of each. */
function edges() {
  const { left, right } = panel().getBoundingClientRect();
  const words = (node: Element) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect();
  };
  const tokens = rows().flatMap((row) => [...row.querySelectorAll(".wb-part-tokens, .wb-part-token > .wb-part-muted")].map(words));
  const values = rows().flatMap((row) => [...row.querySelectorAll(".wb-part-cell-value > .wb-part-stack .wb-part-value:not(.sr-only)")].at(-1) ?? []).map(words);
  return { tokens: [...new Set(tokens.map((box) => Math.round(box.left - left)))], values: [...new Set(values.map((box) => Math.round(right - box.right)))] };
}

describe("the Part panel's layout", () => {
  it("starts every token at one edge and ends every value at another, and no token meets its value", async () => {
    await pin();
    expect(rows().length).toBeGreaterThan(8);
    expect(edges()).toEqual({ tokens: [128], values: [16] });
    for (const row of rows()) {
      const token = row.querySelector(".wb-part-token")?.getBoundingClientRect();
      const value = row.querySelector(".wb-part-cell-value > .wb-part-stack")?.getBoundingClientRect();
      if (token && value && value.width > 0) expect(token.right, row.dataset.property).toBeLessThanOrEqual(value.left);
    }
    expect(panel().scrollWidth).toBe(panel().clientWidth);
  });

  it("keeps each row's place and height with Tweak on, and grows one only once its value is changed", async () => {
    await pin();
    const before = height();
    await tweak();
    expect(edges().tokens).toEqual([128]);
    // A curve alone has a line for its field: a word or four numbers have no room at the row's end.
    const after = height();
    expect(after.filter(([property]) => property !== "transition-timing-function")).toEqual(before.filter(([property]) => property !== "transition-timing-function"));
    await userEvent.fill(panel().querySelector('input[aria-label="height-lg"]') as HTMLInputElement, "40");
    await vi.waitFor(() => expect(panel().querySelector(".wb-tweak-was")).toBeTruthy());
    const grown = height().filter(([, tall], at) => tall !== after[at]?.[1]);
    expect(grown.map(([property]) => property)).toEqual(["height"]);
    expect(panel().scrollWidth).toBe(panel().clientWidth);
  });

  it.each(["light", "dark"] as const)("has nothing axe objects to on a %s page, its contrast included, read or tweaked", async (theme) => {
    document.documentElement.setAttribute(PAGE_THEME_ATTRIBUTE, theme);
    await pin();
    document.documentElement.setAttribute(PAGE_THEME_ATTRIBUTE, theme);
    const found = async () => (await axe.run(panel())).violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(" ")).join(", ")}`);
    expect(await found()).toEqual([]);
    await tweak();
    await userEvent.fill(panel().querySelector('input[aria-label="height-lg"]') as HTMLInputElement, "40");
    for (const value of panel().querySelectorAll<HTMLElement>(".wb-tweak-open")) act(() => value.click());
    expect(await found()).toEqual([]);
  });
});
