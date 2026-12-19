// The label layer and Bounds as Chromium lays them out (labels.tsx, bounds.tsx): a part's pill
// under its outline, centred on it, its guides through its edges, its hue the board's own; and
// at every zoom the same pill, the same size, saying the same raw size, while the outline grows.
// jsdom lays nothing out: placement's rules are `labels.test.ts`'s, the strip's keys
// `tools.test.tsx`'s.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Button } from "../../../src/index.js";
import { FONT } from "../../../src/tokens.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import PAGE_CSS from "../workbench.css?inline";
import { Example, type Page, Workbench } from "../index.js";
import FOCUS_CSS from "./focus.css?inline";
import { HUES, px } from "./labels.js";
import LABELS_CSS from "./labels.css?inline";
import PICK_CSS from "./pick.css?inline";
import TOOLS_CSS from "./tools.css?inline";
import { freshView } from "./view.fixture.js";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="variants" title="Variants">
      <Button>Widen</Button>
    </Example>,
  ],
};

beforeAll(() => {
  // The page's CSS, as `mountWorkbench` installs it.
  const style = document.createElement("style");
  style.textContent = `:root { --sans: ${FONT.sans}; --mono: ${FONT.mono}; }\n${PAGE_CSS}\n${FOCUS_CSS}\n${PICK_CSS}\n${LABELS_CSS}\n${TOOLS_CSS}`;
  document.head.append(style);
});

let container: HTMLElement | undefined;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  history.replaceState(null, "", location.pathname);
});

/** Opens the isolated view of the Variants frame, its cursor on the Button: what Bounds draws. */
async function open() {
  freshView();
  location.hash = "#button/variants/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage="loupe-test-labels" />));
  /** A board's half: its scroller, and the outlines and labels over it. */
  const half = (theme: string) => document.querySelector(`dialog[open] .wb-isolated-half[data-theme="${theme}"]`) as HTMLElement;
  // Rested on, it has its tokens' names.
  await vi.waitFor(() => expect(half("light")?.querySelector(".wb-label-token")).not.toBeNull());
  // And opened in full: its opening magnifies the view a little.
  await Promise.all((document.querySelector("dialog[open]") as HTMLElement).getAnimations().map((animation) => animation.finished));
  const light = half("light");
  const button = light.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector("button") as HTMLElement;
  return { light, dark: half("dark"), button };
}

/** What Bounds' pill adds to the Button's size. */
const TOKENS = " · laid out × height-md";

/** What the light board draws for the part under its cursor, in px over the page. */
function drawing(light: HTMLElement) {
  const box = (selector: string) => (light.querySelector(selector) as HTMLElement).getBoundingClientRect();
  const label = light.querySelector(".wb-label") as HTMLElement;
  return { outline: box(".wb-pick-outline"), label: label.getBoundingClientRect(), text: label.textContent, guides: [...light.querySelectorAll<HTMLElement>(".wb-bounds-guide")].map((guide) => guide.getBoundingClientRect()) };
}

/**
 * Clicks a zoom step, waits for the part to be magnified `scale` times and its outline drawn
 * round it again, and gives the part's own size, the zoom aside.
 */
async function zoom(step: string, scale: number, part: HTMLElement, light: HTMLElement) {
  act(() => (document.querySelector(`dialog[open] [aria-label="Zoom"] button:nth-child(${["1×", "2×", "4×", "Fit"].indexOf(step) + 1})`) as HTMLElement).click());
  await vi.waitFor(() => {
    const drawn = part.getBoundingClientRect();
    expect(Math.abs(drawn.width - part.offsetWidth * scale)).toBeLessThan(scale);
    expect(drawing(light).outline.width).toBeCloseTo(drawn.width, 1);
  });
  const drawn = part.getBoundingClientRect();
  return { width: drawn.width / scale, height: drawn.height / scale };
}

describe("Bounds' pill", () => {
  it("is measured again once the view has opened: its opening, magnified a little, fires no resize", async () => {
    const { light, button } = await open();
    // At 1×, as it opens; the button here lays out at whole px, so its own size is its offset size.
    await vi.waitFor(() => expect(drawing(light).text).toBe(`${button.offsetWidth} × ${button.offsetHeight}${TOKENS}`));
    expect(drawing(light).outline.width).toBeCloseTo(button.getBoundingClientRect().width, 1);
  });

  it("sits under the part's outline, centred on it, and says its size in the component's px, then its tokens, heavier", async () => {
    const { light, button } = await open();
    const size = await zoom("1×", 1, button, light);
    const { outline, label, text } = drawing(light);
    expect(text).toBe(`${px(size.width)} × ${px(size.height)}${TOKENS}`);
    expect(label.top - outline.bottom).toBeCloseTo(4, 0);
    expect(label.left + label.width / 2).toBeCloseTo(outline.left + outline.width / 2, 0);
    const weight = (selector: string) => Number(getComputedStyle(light.querySelector(selector) as HTMLElement).fontWeight);
    expect(weight(".wb-label-token")).toBeGreaterThan(weight(".wb-label"));
  });

  it("keeps its size and its words at every zoom, while the outline is magnified", async () => {
    const { light, button } = await open();
    await zoom("1×", 1, button, light);
    const at1 = drawing(light);
    for (const [step, scale] of [
      ["2×", 2],
      ["4×", 4],
    ] as const) {
      await zoom(step, scale, button, light);
      const now = drawing(light);
      expect([now.text, now.label.width, now.label.height]).toEqual([at1.text, at1.label.width, at1.label.height]);
      expect(now.label.top - now.outline.bottom).toBeCloseTo(4, 0);
    }
  });

  it("draws in the board's own hue: Bounds' darkest shade on its tint", async () => {
    const { light, dark } = await open();
    // Pointed at with the light board's cursor: the dark board draws its outline alone.
    expect(dark.querySelector(".wb-label")).toBeNull();
    const style = getComputedStyle(light.querySelector(".wb-label") as HTMLElement);
    // A colour as the browser computes it: the hue's own notation, `oklch(…)`, read back the way the label's is.
    const rgb = (value: string) => {
      const probe = document.body.appendChild(document.createElement("i"));
      probe.style.color = value;
      const computed = getComputedStyle(probe).color;
      probe.remove();
      return computed;
    };
    expect([style.color, style.backgroundColor, style.fontSize]).toEqual([rgb(HUES.bounds.light.ink), rgb(HUES.bounds.light.tint), "11px"]);
  });
});

describe("Bounds' guides", () => {
  it("run through the outline's four edges, across the board", async () => {
    const { light, button } = await open();
    await zoom("2×", 2, button, light);
    const { outline, guides } = drawing(light);
    const half = light.getBoundingClientRect();
    const across = guides.filter((guide) => guide.height === 1);
    const down = guides.filter((guide) => guide.width === 1);
    expect(across.map((guide) => guide.top)).toEqual([outline.top, outline.bottom - 1]);
    expect(down.map((guide) => guide.left)).toEqual([outline.left, outline.right - 1]);
    // Past the board, which cuts them off, so they still cross it as it glides (`centre.ts`).
    for (const guide of across) expect([guide.left < half.left, guide.right > half.right]).toEqual([true, true]);
    for (const guide of down) expect([guide.top < half.top, guide.bottom > half.bottom]).toEqual([true, true]);
    expect(getComputedStyle(light.querySelector(".wb-isolated-over") as Element).overflow).toBe("clip");
  });
});

describe("the outline", () => {
  it("follows its part as the component grows round it, though neither the part nor the board changes size", async () => {
    const { light, button } = await open();
    await zoom("1×", 1, button, light);
    const from = button.getBoundingClientRect().top;
    // The component grows under the button, as a Collapsible opening does: centred, the button moves up, its size kept.
    const grown = document.createElement("div");
    grown.style.height = "42px";
    act(() => button.after(grown));
    await vi.waitFor(() => expect(button.getBoundingClientRect().top).toBeLessThan(from - 10));
    await vi.waitFor(() => expect(drawing(light).outline.top).toBeCloseTo(button.getBoundingClientRect().top, 1));
  });
});
