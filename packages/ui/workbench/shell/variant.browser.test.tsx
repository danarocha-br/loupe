// A variant's hover tag (doc.tsx's `Variant`, `placeTag`) on Button's Variants, in Chromium, at 16px
// and at 20px, in a window as wide as puts the row's last variant at the frame's right edge (800px
// at 16px; at 20px, 800px wraps the row, so 920px): the last variant's tag, the longest, stays
// whole inside the frame that clips it, moved inward from its right edge, its size and all; and a
// tag wider than its frame wraps to the frame's width, inside it. Its words are `variant.test.tsx`'s.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { WORKBENCH_STYLESHEET } from "../stylesheet.js";
import { Button } from "../../src/index.js";
import { BUTTON_EXAMPLES } from "../states/button.js";
import { Example, type Page, Variant, Variants, WORKBENCH_PAGE_CSS, Workbench } from "./index.js";

const PAGE: Page = { id: "button", name: "Button", group: "Controls", doc: "# Button\n\nPresses.\n", examples: BUTTON_EXAMPLES };

/** A Button whose title alone is wider than any frame. */
const LONG: Page = {
  id: "button",
  name: "Button",
  group: "Controls",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="long" title="Long">
      <Variants>
        <Variant>
          <Button title={"A title long enough to pass the frame's edge on either side ".repeat(3).trim()}>Go</Button>
        </Variant>
      </Variants>
    </Example>,
  ],
};

const STORAGE = "loupe-test-variant";

/** The room the tag keeps from the frame's edge (doc.tsx's TAG_EDGE), less half a px of rounding. */
const EDGE = 8 - 0.5;

/** Draws `pages` at `#button`, at `textSize`, in a window `width` wide, and shows the last variant's tag of the frame `frame`, by focus, as a pointer does, by the same measure. */
async function showTag(pages: Page[], frame: string, textSize: number, width: number) {
  await page.viewport(width, 900);
  localStorage.setItem(`${STORAGE}:text-size`, String(textSize));
  location.hash = "#button";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={pages} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage={STORAGE} />));
  const half = () => document.querySelector(`#${frame} .wb-stage-half[data-theme="light"]`) as HTMLElement | null;
  const variants = () => [...(half()?.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelectorAll<HTMLElement>(".wb-variant") ?? [])];
  await vi.waitFor(() => expect(variants().length).toBeGreaterThan(0));
  const last = variants().at(-1) as HTMLElement;
  const tag = last.querySelector("figcaption") as HTMLElement;
  act(() => (last.querySelector("button") as HTMLElement).focus());
  await vi.waitFor(() => expect(tag.textContent).toContain("×"));
  return { tag, frame: (half() as HTMLElement).getBoundingClientRect(), drawn: tag.getBoundingClientRect() };
}

beforeAll(() => {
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
  await page.viewport(1280, 900);
});

describe.each([
  [16, 800],
  [20, 920],
])("a variant's tag at %ipx, in a window %ipx wide", (textSize, width) => {
  it("stays whole inside its frame near the frame's right edge, its size and all", async () => {
    const { tag, frame, drawn } = await showTag([PAGE], "button--variants", textSize, width);
    expect(tag.textContent).toMatch(/^variant="tool" iconOnly title="Tool" · \d+ × \d+$/);
    // Inside the frame, clear of its edges, and on one line: moved, not cut or shrunk.
    expect(drawn.right).toBeLessThanOrEqual(frame.right - EDGE);
    expect(drawn.left).toBeGreaterThanOrEqual(frame.left + EDGE);
    expect(tag.hasAttribute("data-wrap")).toBe(false);
    // Centred under its variant, it would pass the edge: it was moved.
    expect(Number.parseFloat(getComputedStyle(tag).getPropertyValue("--wb-inspect-shift"))).toBeLessThan(0);
  });

  it("wraps to its frame's width where it is wider, inside the frame", async () => {
    const { tag, frame, drawn } = await showTag([LONG], "button--long", textSize, width);
    expect(tag.hasAttribute("data-wrap")).toBe(true);
    expect(drawn.right).toBeLessThanOrEqual(frame.right - EDGE);
    expect(drawn.left).toBeGreaterThanOrEqual(frame.left + EDGE);
    // On several lines, at its own size.
    expect(drawn.height).toBeGreaterThan(2 * Number.parseFloat(getComputedStyle(tag).lineHeight));
  });
});
