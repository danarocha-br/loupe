// How the Playground is laid out (workbench.css, frames.css), in Chromium, on Button's: its
// artboards as wide as an example's and taller, its tools where an example's are; its props under
// them, their values on one edge, the switches beside the choices while there is room and under
// them where there is none; nothing past the frame at any width, and on a phone no tool over the
// artboard's tag. Axe, its colour contrast included, on the frame in both themes.

import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { BUTTON_EXAMPLES, BUTTON_PLAYGROUND } from "../states/button.js";
import { WORKBENCH_STYLESHEET } from "../stylesheet.js";
import { PAGE_THEME_ATTRIBUTE, type Page, WORKBENCH_PAGE_CSS, Workbench } from "./index.js";
import { forgetPressed } from "./inspect/tweaks/playground.js";

const PAGE: Page = { id: "button", name: "Button", group: "Actions", doc: "# Button\n\nPresses.\n", examples: BUTTON_EXAMPLES, playground: BUTTON_PLAYGROUND };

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
  act(() => forgetPressed());
  document.documentElement.removeAttribute(PAGE_THEME_ATTRIBUTE);
  history.replaceState(null, "", location.pathname);
});

async function draw(width: number) {
  await page.viewport(width, 900);
  location.hash = "#button";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage="loupe-test-playground-layout" />));
  await vi.waitFor(() => expect(one("playground", ".wb-stage-half").offsetHeight).toBe(240));
}
const all = (id: string, selector: string) => [...document.querySelectorAll<HTMLElement>(`#button--${id} ${selector}`)];
const one = (id: string, selector: string) => all(id, selector)[0] as HTMLElement;
/** An element's box from its frame's left and top, to a px. */
function at(id: string, selector: string) {
  const frame = one(id, ".wb-frame").getBoundingClientRect();
  const box = one(id, selector).getBoundingClientRect();
  return { left: Math.round(box.left - frame.left), top: Math.round(box.top - frame.top), width: Math.round(box.width) };
}
const lefts = (selector: string) => new Set(all("playground", selector).map((each) => Math.round(each.getBoundingClientRect().left)));

describe("the Playground's layout", () => {
  it("draws its artboards as wide as an example's, and taller, with the tools where an example's are", async () => {
    await draw(1280);
    expect(at("playground", ".wb-stage-half")).toEqual(at("variants", ".wb-stage-half"));
    // Their right edge: an example in a test has no code, so fewer tools.
    const corner = (id: string) => [at(id, ".wb-frame-tools").top, at(id, ".wb-frame-tools").left + at(id, ".wb-frame-tools").width];
    expect(corner("playground")).toEqual(corner("variants"));
    expect(one("playground", ".wb-stage-half").offsetHeight).toBeGreaterThan(one("variants", ".wb-stage-half").offsetHeight);
  });

  it("stands its props under the artboards, the switches beside the choices, each group's values on one edge", async () => {
    await draw(1280);
    const [choices, switches] = all("playground", ".wb-controls-group").map((group) => group.getBoundingClientRect());
    expect(choices?.top).toBeGreaterThan(all("playground", ".wb-stage-half").at(-1)?.getBoundingClientRect().bottom ?? Infinity);
    expect(switches?.top).toBe(choices?.top);
    expect(switches?.left).toBeGreaterThan(choices?.right ?? Infinity);
    expect(lefts(".wb-chips").size).toBe(1);
    expect(lefts(".wb-switch").size).toBe(1);
  });

  it.each([320, 390, 700, 900])("fits a window %i px wide, its switches under the choices on the same edge, no tool over the artboard's tag", async (width) => {
    await draw(width);
    await userEvent.click(one("playground", '.wb-chip input[type="radio"]'));
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    const stacked = one("playground", ".wb-playground").clientWidth - 20 <= 600;
    if (stacked) expect(new Set([...lefts(".wb-chips"), ...lefts(".wb-switch")]).size).toBe(1);
    for (const id of ["playground", "variants"]) {
      expect(one(id, ".wb-stage-tag").getBoundingClientRect().right, id).toBeLessThan(one(id, ".wb-frame-tools").getBoundingClientRect().left);
    }
    for (const chip of all("playground", ".wb-chip")) expect(chip.scrollWidth, chip.textContent ?? "").toBeLessThanOrEqual(chip.clientWidth);
  });

  it.each(["light", "dark"] as const)("has nothing axe objects to on a %s page, its contrast included, as it comes and with its props pressed", async (theme) => {
    document.documentElement.setAttribute(PAGE_THEME_ATTRIBUTE, theme);
    await draw(1280);
    document.documentElement.setAttribute(PAGE_THEME_ATTRIBUTE, theme);
    // The props and the foot: the artboards are the primitive's own.
    const found = async () =>
      (await axe.run({ include: [[".wb-playground"], ["#button--playground .wb-frame-foot"], ["#button--playground .wb-frame-tools"]] })).violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(" ")).join(", ")}`);
    expect(await found()).toEqual([]);
    await userEvent.click(one("playground", '.wb-chip input[type="radio"]'));
    await userEvent.click(one("playground", ".wb-switch"));
    expect(await found()).toEqual([]);
  });
});
