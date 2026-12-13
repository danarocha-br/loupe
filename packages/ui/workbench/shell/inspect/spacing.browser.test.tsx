// Spacing as Chromium lays it out (spacing.tsx): a Button with an icon, pinned by a click on the
// light board, then S. Its padding drawn on its two sides that have one, as wide as the cascade
// makes them, magnified with the component; the gap between its icon and its words hatched
// between them; each pill saying its value and its token; the zero sides left off. And the pin
// said once its values are read, with how many the Part panel lists. Given a margin and a border,
// their bands too; drawn again as a tweak changes its padding though its box stays the same; and
// under forced colours, each band told apart by its pattern. jsdom lays nothing out: the
// geometry's rules are `spacing.test.ts`'s, the tool's keys and the panel's dots
// `spacing.view.test.tsx`'s.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cdp, userEvent } from "vitest/browser";
import { Button, CheckIcon } from "../../../src/index.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import { Example, type Page, WORKBENCH_PAGE_CSS, Workbench } from "../index.js";
import { UI_SOURCES } from "./ui-sources.js";
import { freshView, halfOf } from "./view.fixture.js";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Actions",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="variants" title="Variants">
      <Button>
        <CheckIcon size={12} />
        Widen
      </Button>
    </Example>,
  ],
};

const STORAGE = "loupe-test-spacing";

beforeAll(() => {
  // The page's CSS, as `mountWorkbench` installs it.
  const style = document.createElement("style");
  style.textContent = WORKBENCH_PAGE_CSS;
  document.head.append(style);
});

let container: HTMLElement | undefined;
let root: Root | undefined;

afterEach(async () => {
  await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "none" }] });
  act(() => root?.unmount());
  container?.remove();
  history.replaceState(null, "", location.pathname);
});

/** Opens the Variants frame's view at 2×, pins the light board's Button by a click, and turns Spacing on, unless `on` is false. */
async function spacing(on = true) {
  freshView();
  location.hash = "#button/variants/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage={STORAGE} inspect={[UI_SOURCES]} />));
  const board = () => document.querySelector('dialog[open] [data-wb-isolated-board][data-theme="light"]') as HTMLElement | null;
  await vi.waitFor(() => expect(board()?.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector("button")).toBeTruthy());
  const button = board()?.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector("button") as HTMLElement;
  act(() => (document.querySelector('dialog[open] [aria-label="Zoom"] button:nth-child(2)') as HTMLElement).click());
  await vi.waitFor(() => expect(Math.abs(button.getBoundingClientRect().width - button.offsetWidth * 2)).toBeLessThan(2));
  await userEvent.click(button);
  await vi.waitFor(() => expect(document.querySelector("dialog[open] .wb-part-panel table")).toBeTruthy());
  const half = halfOf(board() as HTMLElement);
  if (!on) return { half, button };
  act(() => (board() as HTMLElement).focus());
  await userEvent.keyboard("s");
  await vi.waitFor(() => expect(half.querySelector(".wb-spacing-gap")).toBeTruthy());
  return { half, button };
}

const rectOf = (element: Element | null) => (element as Element).getBoundingClientRect();

describe("Spacing on a padded part with a gap", () => {
  it("draws its padding on the sides that have one, magnified with it, and none on the others", async () => {
    const { half, button } = await spacing();
    const style = getComputedStyle(button);
    const padding = Number.parseFloat(style.paddingLeft);
    expect([padding, Number.parseFloat(style.paddingTop)]).toEqual([10, 0]);
    const drawn = rectOf(button);
    const left = rectOf(half.querySelector('.wb-spacing-band[data-band="padding"][data-side="left"]'));
    const right = rectOf(half.querySelector('.wb-spacing-band[data-band="padding"][data-side="right"]'));
    expect(left.width).toBeCloseTo(padding * 2, 0);
    expect(right.width).toBeCloseTo(padding * 2, 0);
    expect(left.left).toBeCloseTo(drawn.left, 0);
    expect(right.right).toBeCloseTo(drawn.right, 0);
    expect(left.height).toBeCloseTo(drawn.height, 0);
    expect(half.querySelectorAll('.wb-spacing-band[data-side="top"], .wb-spacing-band[data-side="bottom"]')).toHaveLength(0);
  });

  it("hatches the gap between its icon and its words, as wide as the gap, magnified", async () => {
    const { half, button } = await spacing();
    const gap = Number.parseFloat(getComputedStyle(button).columnGap);
    expect(gap).toBe(4);
    const icon = rectOf(button.querySelector("svg"));
    const hatch = rectOf(half.querySelector(".wb-spacing-gap"));
    expect(hatch.width).toBeCloseTo(gap * 2, 0);
    expect(hatch.left).toBeCloseTo(icon.right, 0);
    expect(getComputedStyle(half.querySelector(".wb-spacing-gap") as Element).backgroundImage).toMatch(/repeating-linear-gradient/);
  });

  it("says each value with its token, the pinned part's, and no zero side", async () => {
    const { half } = await spacing();
    const words = () => [...half.querySelectorAll(".wb-label:not([data-dot])")].map((label) => label.textContent).sort();
    await vi.waitFor(() => expect(words()).toEqual(["4 · space-xs", "↔ 10 · space-lg"]));
  });

  it("says the pin with how many values the Part panel lists", async () => {
    await spacing(false);
    const rows = document.querySelectorAll('dialog[open] .wb-part-panel th[scope="row"]').length;
    expect(rows).toBeGreaterThan(5);
    // The click pins the Button's element, named here by UI SDK's part (`panel.browser.test.tsx` says why).
    await vi.waitFor(() => expect(document.querySelector('dialog[open] [role="status"]')?.textContent).toMatch(new RegExp(`^Pinned \\w+, ${rows} values in the Part panel$`)));
  });
});

/** `button` given `css`, and Spacing drawn again for it. */
async function restyle(button: HTMLElement, css: Partial<CSSStyleDeclaration>, drawn: () => void) {
  act(() => Object.assign(button.style, css));
  await vi.waitFor(drawn);
}

const band = (half: HTMLElement, name: string, side?: string) => half.querySelector(`.wb-spacing-band[data-band="${name}"]${side ? `[data-side="${side}"]` : ""}`);

describe("Spacing on a part with a margin and a border", () => {
  it("draws them outside its padding, magnified with it", async () => {
    const { half, button } = await spacing();
    await restyle(button, { margin: "6px", border: "2px solid" }, () => expect(band(half, "margin", "top")).toBeTruthy());
    // The part is centred again as it grows: read once it and its bands are where they come to rest.
    await vi.waitFor(() => {
      const drawn = rectOf(button);
      const border = rectOf(band(half, "border", "left"));
      const margin = rectOf(band(half, "margin", "left"));
      expect(border.width).toBeCloseTo(4, 0);
      expect(border.left).toBeCloseTo(drawn.left, 0);
      expect(margin.width).toBeCloseTo(12, 0);
      expect(margin.right).toBeCloseTo(drawn.left, 0);
      expect(rectOf(band(half, "padding", "left")).left).toBeCloseTo(border.right, 0);
    });
  });

  it("says a value no token gives is one, its edge dashed, in one pill for its four sides", async () => {
    const { half, button } = await spacing();
    const said = () => [...half.querySelectorAll<HTMLElement>(".wb-label")].find((label) => label.textContent === "↕↔ 6 · literal");
    await restyle(button, { margin: "6px" }, () => expect(said()).toBeTruthy());
    expect(getComputedStyle(said() as HTMLElement).borderTopStyle).toBe("dashed");
  });

  it("draws again as its padding changes, though its box stays the same", async () => {
    const { half, button } = await spacing();
    await restyle(button, { boxSizing: "border-box", width: `${button.offsetWidth}px` }, () => expect(band(half, "padding", "left")).toBeTruthy());
    const box = rectOf(button);
    await restyle(button, { paddingLeft: "16px" }, () => expect(rectOf(band(half, "padding", "left")).width).toBeCloseTo(32, 0));
    expect(rectOf(button)).toEqual(box);
  });

  it("tells each band apart by its pattern under forced colours: margin dotted, border solid, padding hatched, a gap cross-hatched", async () => {
    const { half, button } = await spacing();
    await restyle(button, { margin: "6px", border: "2px solid" }, () => expect(band(half, "margin", "top")).toBeTruthy());
    await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] });
    await vi.waitFor(() => expect(matchMedia("(forced-colors: active)").matches).toBe(true));
    const look = (element: Element | null) => getComputedStyle(element as Element);
    expect(look(band(half, "margin", "top")).backgroundImage).toMatch(/^radial-gradient/);
    expect(look(band(half, "border", "top")).backgroundImage).toBe("none");
    expect(look(band(half, "border", "top")).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(look(band(half, "padding", "left")).backgroundImage).toMatch(/^repeating-linear-gradient\(45deg/);
    expect(look(half.querySelector(".wb-spacing-gap")).backgroundImage).toMatch(/^repeating-linear-gradient\(45deg.*repeating-linear-gradient\(-45deg/);
    expect(look(band(half, "content")).backgroundImage).toBe("none");
    expect(look(band(half, "content")).backgroundColor).toBe("rgba(0, 0, 0, 0)");
  });
});
