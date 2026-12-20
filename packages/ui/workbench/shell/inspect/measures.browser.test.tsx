// Text and Radius (text.tsx, radius.tsx) as Chromium lays them out, on a Button pinned by a click
// on the light board, at 16px and at 20px: Text's band as tall as the line height and centred on
// the text, its baseline in it, where the font's metrics put it, and its pill saying the type with
// its role; Radius' arcs at the corners' radius, magnified with the component, and its pill with
// its token. At every zoom the pills keep their size and words. Under forced colours, each
// draws by pattern, not hue. What jsdom can run, the keys and which parts react, is
// `text.test.tsx`'s and `radius.test.tsx`'s.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cdp, userEvent } from "vitest/browser";
import { Button } from "../../../src/index.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { Example, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { HUES, px } from "./labels.js";
import { UI_SOURCES } from "./ui-sources.js";
import { freshView, halfOf } from "./view.fixture.js";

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

const STORAGE = "loupe-test-measures";

beforeAll(() => {
  // The page's CSS, as `mountWorkbench` installs it.
  const style = document.createElement("style");
  style.textContent = WORKBENCH_PAGE_CSS;
  document.head.append(style);
});

let container: HTMLElement | undefined;
let root: Root | undefined;

afterEach(async () => {
  act(() => root?.unmount());
  container?.remove();
  localStorage.removeItem(`${STORAGE}:text-size`);
  history.replaceState(null, "", location.pathname);
  await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "none" }] });
});

/** Opens the Variants frame's view at `textSize`, pins the light board's Button by a click, and turns `key`'s tool on there. */
async function pinned(textSize: number, key: "t" | "r") {
  freshView();
  localStorage.setItem(`${STORAGE}:text-size`, String(textSize));
  location.hash = "#button/variants/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage={STORAGE} inspect={[UI_SOURCES]} />));
  const board = () => document.querySelector('dialog[open] [data-wb-isolated-board][data-theme="light"]') as HTMLElement | null;
  await vi.waitFor(() => expect(board()?.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector("button")).toBeTruthy());
  const button = board()?.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector("button") as HTMLElement;
  await userEvent.click(button);
  await vi.waitFor(() => expect(document.querySelector("dialog[open] .wb-part-panel table")).toBeTruthy());
  await userEvent.keyboard(key);
  const light = halfOf(board() as HTMLElement);
  return { light, button };
}

/** Clicks a zoom step, and waits for the Button to be magnified `scale` times. */
async function zoom(step: "1×" | "2×" | "4×", scale: number, button: HTMLElement) {
  act(() => (document.querySelector(`dialog[open] [aria-label="Zoom"] button:nth-child(${["1×", "2×", "4×", "Fit"].indexOf(step) + 1})`) as HTMLElement).click());
  await vi.waitFor(() => expect(Math.abs(button.getBoundingClientRect().height - button.offsetHeight * scale)).toBeLessThan(0.5));
}

/** The Button's own text as drawn: its range's one box. */
function textBox(button: HTMLElement): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(button);
  const text = [...button.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
  if (text) range.selectNodeContents(text);
  return range.getBoundingClientRect();
}

describe.each([16, 20])("Text on a Button at %ipx", (textSize) => {
  it("draws its line's band, its line height tall and centred on its text, and the baseline in it", async () => {
    const { light, button } = await pinned(textSize, "t");
    for (const [step, scale] of [
      ["1×", 1],
      ["2×", 2],
    ] as const) {
      await zoom(step, scale, button);
      const lineHeight = Number.parseFloat(getComputedStyle(button).lineHeight);
      await vi.waitFor(() => {
        const bands = [...light.querySelectorAll<HTMLElement>(".wb-text-line")];
        expect(bands).toHaveLength(1);
        const band = (bands[0] as HTMLElement).getBoundingClientRect();
        const text = textBox(button);
        expect(band.height).toBeCloseTo(lineHeight * scale, 0);
        expect(band.top + band.height / 2).toBeCloseTo(text.top + text.height / 2, 0);
        expect([band.left, band.width]).toEqual([text.left, text.width].map((each) => expect.closeTo(each, 0)));
        // The baseline sits in the text's lower half, above its descent.
        const baseline = (light.querySelector(".wb-text-baseline") as HTMLElement).getBoundingClientRect().top;
        expect(baseline).toBeGreaterThan(text.top + text.height / 2);
        expect(baseline).toBeLessThan(text.bottom);
      });
    }
  });

  it("says the type in its pill with its role, the same at every zoom", async () => {
    const { light, button } = await pinned(textSize, "t");
    const words = `${px((12 * textSize) / 16)}/${px((17 * textSize) / 16)} · 500 · control`;
    const pill = () => light.querySelector(".wb-label") as HTMLElement;
    await zoom("1×", 1, button);
    await vi.waitFor(() => expect(pill()?.textContent).toBe(words));
    const at1 = pill().getBoundingClientRect();
    await zoom("4×", 4, button);
    await vi.waitFor(() => expect(pill()?.textContent).toBe(words));
    // To a tenth of a px: the board may still be gliding, which draws it between whole ones.
    expect(pill().getBoundingClientRect().width).toBeCloseTo(at1.width, 1);
    expect(pill().getBoundingClientRect().height).toBeCloseTo(at1.height, 1);
    const style = getComputedStyle(pill());
    // A colour as the browser computes it: the hue's own notation, `oklch(…)`, read back the way the label's is.
    const rgb = (value: string) => {
      const probe = document.body.appendChild(document.createElement("i"));
      probe.style.color = value;
      const computed = getComputedStyle(probe).color;
      probe.remove();
      return computed;
    };
    expect([style.color, style.backgroundColor]).toEqual([rgb(HUES.text.light.ink), rgb(HUES.text.light.tint)]);
  });
});

describe.each([16, 20])("Radius on a Button at %ipx", (textSize) => {
  it("draws an arc in each corner at its radius, magnified with the component, and one pill with its token", async () => {
    const { light, button } = await pinned(textSize, "r");
    for (const [step, scale] of [
      ["1×", 1],
      ["2×", 2],
    ] as const) {
      await zoom(step, scale, button);
      await vi.waitFor(() => {
        const drawn = button.getBoundingClientRect();
        const arcs = [...light.querySelectorAll<HTMLElement>(".wb-radius-arc")].map((arc) => [arc.dataset.corner, arc.getBoundingClientRect()] as const);
        expect(arcs.map(([corner]) => corner)).toEqual(["top-left", "top-right", "bottom-right", "bottom-left"]);
        for (const [, arc] of arcs) expect([arc.width, arc.height]).toEqual([expect.closeTo(8 * scale, 1), expect.closeTo(8 * scale, 1)]);
        // Each in its own corner of the part.
        const [, topLeft] = arcs[0] as readonly [string | undefined, DOMRect];
        const [, bottomRight] = arcs[2] as readonly [string | undefined, DOMRect];
        expect([topLeft.left, topLeft.top, bottomRight.right, bottomRight.bottom]).toEqual([drawn.left, drawn.top, drawn.right, drawn.bottom].map((each) => expect.closeTo(each, 0)));
        expect([...light.querySelectorAll(".wb-label")].map((label) => label.textContent)).toEqual(["8 · radius-md"]);
      });
    }
  });
});

describe("under forced colours", () => {
  it("draws Text's bands hatched across and Radius' arcs dotted, in the system's colours", async () => {
    await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] });
    const { light } = await pinned(16, "t");
    await vi.waitFor(() => expect(light.querySelector(".wb-text-line")).toBeTruthy());
    const band = getComputedStyle(light.querySelector(".wb-text-line") as HTMLElement);
    expect([band.borderTopStyle, band.backgroundImage]).toEqual(["none", expect.stringMatching(/^repeating-linear-gradient\(/)]);
    await userEvent.keyboard("r");
    await vi.waitFor(() => expect(light.querySelector(".wb-radius-arc")).toBeTruthy());
    const arc = getComputedStyle(light.querySelector(".wb-radius-arc") as HTMLElement);
    expect([arc.borderTopStyle, arc.borderTopWidth]).toEqual(["dotted", "2px"]);
    // Every pill in the canvas's colours, edged.
    const pill = getComputedStyle(light.querySelector(".wb-label") as HTMLElement);
    expect(pill.borderTopStyle).toBe("solid");
  });
});
