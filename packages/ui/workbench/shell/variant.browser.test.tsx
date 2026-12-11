// A variant's hover tag (doc.tsx's `Variant`, `placeTag`) on Button's Looks, in Chromium, at 16px
// and at 20px, in a window about 800px wide: the last variant's tag, the longest, stays whole
// inside the frame that clips it, moved inward from its right edge, its size and all. Its words are
// `variant.test.tsx`'s.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { WORKBENCH_STYLESHEET } from "../stylesheet.js";
import { BUTTON_EXAMPLES } from "../states/button.js";
import { type Page, WORKBENCH_PAGE_CSS, Workbench } from "./index.js";

const PAGE: Page = { id: "button", name: "Button", group: "Controls", doc: "# Button\n\nPresses.\n", examples: BUTTON_EXAMPLES };

const STORAGE = "loupe-test-variant";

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

describe.each([16, 20])("a variant's tag at %ipx", (textSize) => {
  it("stays whole inside its frame near the frame's right edge, its size and all", async () => {
    await page.viewport(800, 900);
    localStorage.setItem(`${STORAGE}:text-size`, String(textSize));
    location.hash = "#button";
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage={STORAGE} />));
    const half = () => document.querySelector('#button--looks .wb-stage-half[data-theme="light"]') as HTMLElement | null;
    const variants = () => [...(half()?.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelectorAll<HTMLElement>(".wb-variant") ?? [])];
    await vi.waitFor(() => expect(variants().length).toBeGreaterThan(0));
    const last = variants().at(-1) as HTMLElement;
    const tag = last.querySelector("figcaption") as HTMLElement;
    // Focus shows the tag as a pointer does, by the same measure.
    act(() => (last.querySelector("button") as HTMLElement).focus());
    await vi.waitFor(() => expect(tag.textContent).toContain("×"));
    expect(tag.textContent).toMatch(/^look="tool" iconOnly title="Tool" · \d+ × \d+$/);
    const frame = (half() as HTMLElement).getBoundingClientRect();
    const drawn = tag.getBoundingClientRect();
    // Inside the frame, clear of its edges, and on one line: moved, not cut or shrunk.
    expect(drawn.right).toBeLessThanOrEqual(frame.right - 8 + 0.5);
    expect(drawn.left).toBeGreaterThanOrEqual(frame.left + 8 - 0.5);
    expect(tag.hasAttribute("data-wrap")).toBe(false);
  });
});
