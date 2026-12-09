// A board magnified past its room, as Chromium lays it out (focus.tsx): it scrolls, and its tab
// stop is what scrolls, so the keyboard reaches all of it (WCAG 2.1.1) and axe's
// `scrollable-region-focusable` finds nothing. jsdom lays nothing out, so nothing scrolls there:
// the board's keys are `cursor.test.tsx`'s.

import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Row, RowLine, RowName } from "../../../src/index.js";
import { FONT } from "../../../src/tokens.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import PAGE_CSS from "../workbench.css?inline";
import { Example, type Page, Workbench } from "../index.js";
import FOCUS_CSS from "./focus.css?inline";
import LABELS_CSS from "./labels.css?inline";
import PICK_CSS from "./pick.css?inline";
import TOOLS_CSS from "./tools.css?inline";
import { freshView, halfOf } from "./view.fixture.js";

/**
 * A component a little wider and taller than a board has room for at 2×, in a 1280 × 900 window,
 * with nothing in it to focus, as the patterns' Legend: axe would pass a board whose component
 * has something to Tab to.
 */
const PAGE: Page = {
  id: "panel",
  name: "Panel",
  group: "Layout",
  doc: "# Panel\n\nHolds.\n",
  examples: [
    <Example key="every" title="Every state">
      <div style={{ display: "grid", gap: 12, width: 360, height: 420 }}>
        <Row>
          <RowLine>
            <RowName>First</RowName>
          </RowLine>
        </Row>
        <Row>
          <RowLine>
            <RowName>Last</RowName>
          </RowLine>
        </Row>
      </div>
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

const dialog = () => document.querySelector("dialog[open]") as HTMLDialogElement;
const board = (theme: string) => dialog().querySelector(`[data-wb-isolated-board][data-theme="${theme}"]`) as HTMLElement;

/** Opens the isolated view of the Every state frame, magnified `step` times, and waits for its light board to scroll both ways. */
async function magnified(step: "2×" | "4×") {
  freshView();
  location.hash = "#panel/every-state/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage="loupe-test-focus" />));
  await vi.waitFor(() => expect(document.querySelector("dialog[open] [data-wb-isolated-board]")).not.toBeNull());
  act(() => (dialog().querySelector(`[aria-label="Zoom"] button:nth-child(${["Fit", "1×", "2×", "4×"].indexOf(step) + 1})`) as HTMLElement).click());
  await vi.waitFor(() => {
    const light = board("light");
    expect(light.scrollHeight).toBeGreaterThan(light.clientHeight + 13);
    expect(light.scrollWidth).toBeGreaterThan(light.clientWidth + 13);
  });
  // Opened, settled from a little larger: measured once it has.
  await Promise.all(dialog().getAnimations().map((animation) => animation.finished));
  return board("light");
}

/** Presses `key` on `board`, and waits for the scroll it starts to end. */
async function pressed(board: HTMLElement, key: string) {
  const ended = new Promise((done) => board.addEventListener("scrollend", done, { once: true }));
  await userEvent.keyboard(key);
  await ended;
}

describe("a board magnified past its room", () => {
  it("passes axe: what scrolls is its tab stop", async () => {
    await magnified("2×");
    // Every rule but contrast, which `pnpm visual` audits on the boards (AGENTS.md).
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target }) => target.join(" ")) }))).toEqual([]);
    expect(results.passes.find(({ id }) => id === "scrollable-region-focusable")?.nodes.length).toBe(2);
  });

  it("scrolls by Page Down and Page Up, focused, and leaves the arrows to its cursor", async () => {
    const light = await magnified("4×");
    expect(document.activeElement).toBe(light);
    const from = light.scrollTop;
    await pressed(light, "{PageDown}");
    const down = light.scrollTop;
    expect(down).toBeGreaterThan(from);
    await pressed(light, "{PageUp}");
    expect(light.scrollTop).toBeLessThan(down);
    // Its focus ring is drawn round its half, which would clip one round the scroller.
    const half = halfOf(light);
    expect([getComputedStyle(half).outlineStyle, getComputedStyle(half).outlineWidth, getComputedStyle(light).outlineStyle]).toEqual(["solid", "2px", "none"]);
    // Its scrollbars in its own theme, whatever the page's.
    expect([getComputedStyle(light).colorScheme, getComputedStyle(board("dark")).colorScheme]).toEqual(["light", "dark"]);
    // The arrows are the cursor's (`cursor.test.tsx`), never the board's: they scroll nothing.
    const at = [light.scrollLeft, light.scrollTop];
    for (const key of ["{ArrowDown}", "{ArrowRight}", "{ArrowUp}", "{ArrowLeft}"]) await userEvent.keyboard(key);
    expect([light.scrollLeft, light.scrollTop]).toEqual(at);
  });

  it("keeps the component's top left at the board's top left, inside its padding, scrolled to it", async () => {
    const light = await magnified("4×");
    light.scrollTo(0, 0);
    const surface = light.querySelector("[data-loupe-surface]")?.shadowRoot;
    const sizer = surface?.querySelector(".wb-isolated-sizer") as HTMLElement;
    const at = light.getBoundingClientRect();
    const drawn = sizer.getBoundingClientRect();
    expect([drawn.left - at.left, drawn.top - at.top]).toEqual([40, 40]);
    // Scrolled to its end, the padding is there too, past the component.
    light.scrollTo(light.scrollWidth, light.scrollHeight);
    const end = sizer.getBoundingClientRect();
    expect(at.left + light.clientWidth - end.right).toBeCloseTo(40, 0);
    expect(at.top + light.clientHeight - end.bottom).toBeCloseTo(40, 0);
  });
});
