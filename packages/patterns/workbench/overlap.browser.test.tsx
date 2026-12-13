// What the isolated view (`@loupe/ui/workbench`) writes over a board, on a row of Buttons, in
// Chromium, at 16px and at 20px: nothing covers anything else. Each Button pointed at, the last at
// the board's edge: its chip inside the board, its name whole, its labels' tokens named; the docs page's own tag (`Variant`)
// hidden; every tool's labels clear of the chip. One pinned and the next pointed at: its chip clear
// of the pinned one's chip and labels. Here, not in `@loupe/ui`: Vitest serves a package's modules
// from its root, where the parts can't tell a component from its file (`panel.browser.test.tsx`),
// and the chips are longest with the props of `@loupe/ui`'s own Button. Placement's rules are
// `@loupe/ui`'s (`workbench/shell/inspect/pick.test.tsx`'s `chipPlace`, `labels.test.ts`).

import { Button, CheckIcon } from "@loupe/ui";
import { Example, type Page, Variant, Variants, WORKBENCH_PAGE_CSS, Workbench } from "@loupe/ui/workbench";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { WORKBENCH_STYLESHEET } from "./stylesheet.js";

const PAGE: Page = {
  id: "button",
  name: "Button",
  group: "Controls",
  doc: "# Button\n\nPresses.\n",
  examples: [
    <Example key="variants" title="Variants">
      <Variants>
        <Variant>
          <Button variant="primary">Primary</Button>
        </Variant>
        <Variant>
          <Button variant="secondary">Secondary</Button>
        </Variant>
        <Variant>
          <Button variant="soft">Soft</Button>
        </Variant>
        <Variant>
          <Button variant="select">Select</Button>
        </Variant>
        <Variant>
          <Button variant="tool" iconOnly title="Tool">
            <CheckIcon />
          </Button>
        </Variant>
      </Variants>
    </Example>,
  ],
};
/** Every tool's key, Bounds' first: the one on as the view opens. */
const TOOLS = ["", "s", "t", "r"];
const STORAGE = "loupe-test-patterns-overlap";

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

const half = () => document.querySelector('dialog[open] .wb-isolated-half[data-theme="light"]') as HTMLElement;
const shadow = () => half().querySelector("[data-loupe-surface]")?.shadowRoot as ShadowRoot;
const buttons = () => [...shadow().querySelectorAll<HTMLElement>("button")];
/** Everything written over the light board: chips and labels, by their words. */
const written = () => [...half().querySelectorAll<HTMLElement>(".wb-pick-chip, .wb-label")].map((element) => ({ words: element.textContent, box: element.getBoundingClientRect() }));

/** Opens Variants in a window 800px wide, where the row's last Button is at the board's edge. */
async function open(textSize: number) {
  await page.viewport(800, 600);
  localStorage.setItem(`${STORAGE}:text-size`, String(textSize));
  // The view opens with its cursor on the light board: the last input a key, as on a page just loaded.
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
  location.hash = "#button/variants/inspect";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage={STORAGE} />));
  await vi.waitFor(() => expect(half()?.querySelector(".wb-pick-chip")).not.toBeNull());
  await Promise.all((document.querySelector("dialog[open]") as HTMLElement).getAnimations().map((animation) => animation.finished));
}

/** The pairs of words that overlap over the board: none. */
function overlapping(): string[] {
  const all = written();
  return all.flatMap((a, at) => all.slice(at + 1).flatMap((b) => (a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom ? [`${a.words} over ${b.words}`] : [])));
}

describe.each([16, 20])("what is written over a board at %ipx", (textSize) => {
  it("is whole inside the board and covers nothing else written there, under each tool, for each Button pointed at", async () => {
    await open(textSize);
    for (const key of TOOLS) {
      if (key) await userEvent.keyboard(key);
      for (const button of buttons()) {
        // By its edge: the last one's middle is its icon, a part of its own.
        await userEvent.hover(button, { position: { x: 3, y: button.offsetHeight / 2 } });
        await vi.waitFor(() => expect(half().querySelector(".wb-pick-chip")?.textContent).toContain(`variant="${button.dataset.variant}"`));
        // Once the pointer has rested on it, its labels name their tokens, and are at their longest.
        await vi.waitFor(() => expect([...half().querySelectorAll(".wb-label:not([data-dot])")].every((label) => label.textContent?.includes(" · ") && !/^[\d/]+ · \d+$/.test(label.textContent))).toBe(true));
        const name = half().querySelector(".wb-pick-name") as HTMLElement;
        const board = half().getBoundingClientRect();
        expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
        // A pixel of rounding aside: labels are measured in whole px.
        for (const { words, box } of written()) expect([words, box.left >= board.left - 1 && box.right <= board.right + 1]).toEqual([words, true]);
        expect(overlapping()).toEqual([]);
        for (const tag of shadow().querySelectorAll(".wb-inspect")) expect(getComputedStyle(tag).opacity).toBe("0");
      }
    }
  });

  it("keeps the chip of a Button pointed at clear of the pinned one's chip and labels", async () => {
    await open(textSize);
    await userEvent.click(buttons()[0] as HTMLElement);
    await vi.waitFor(() => expect(half().querySelector('.wb-pick-chip[data-look="pinned"]')).not.toBeNull());
    // Once the pinned one stands in the middle: a pointer moved on the way can miss the next.
    await vi.waitFor(() => expect(document.querySelector("dialog[open]")?.getAnimations({ subtree: true }).filter(({ playState }) => playState === "running")).toEqual([]), { timeout: 5000 });
    await userEvent.hover(buttons()[1] as HTMLElement);
    await vi.waitFor(() => expect(half().querySelector('.wb-pick-chip[data-look="pointed"]')).not.toBeNull());
    expect(written().length).toBeGreaterThanOrEqual(3);
    expect(overlapping()).toEqual([]);
  });
});
