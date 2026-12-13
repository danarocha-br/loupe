// @vitest-environment jsdom
// Pointing and picking in the isolated view (pick.tsx, focus.tsx), as a reader does it: the
// pointer over a part outlines it on both boards, its name and kind on a chip on the board
// pointed at; a click pins it, and the component never hears the pointer; the breadcrumb names
// the pinned part and every part around it, as buttons, the last current, and climbs out; the
// status region, empty as the view opens, says what was pinned; Esc unpins first, then closes.
// jsdom lays nothing out: where an outline draws is the browser's (`pnpm visual`'s
// `inspect/…-pinned`); what draws, and what it says, are here.

import { within } from "@testing-library/dom";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, Collapsible, CollapsiblePanel, CollapsibleTrigger, Tag } from "../../../src/index.js";
import { cleanup, renderInSurface } from "../../../src/surface/render.fixture.js";
import { Example, type Page, Workbench } from "../index.js";
import type { Part } from "./parts.js";
import { chipPlace, chipProps } from "./pick.js";
import { chipName, freshView } from "./view.fixture.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pressed = vi.fn();

/** A page with one example: an open Collapsible, its trigger, and in its panel a Button. */
const page = (parts?: Page["parts"]): Page => ({
  id: "collapsible",
  name: "Collapsible",
  group: "Layout",
  doc: "# Collapsible\n\nShows and hides.\n",
  parts,
  examples: [
    <Example key="open" title="Open">
      <Collapsible defaultOpen>
        <CollapsibleTrigger>Details</CollapsibleTrigger>
        <CollapsiblePanel>
          <Button onClick={pressed}>Go</Button>
        </CollapsiblePanel>
      </Collapsible>
    </Example>,
    <Example key="titled" title="Titled">
      <Button title="Round">Go</Button>
    </Example>,
    <Example key="shifting" title="Shifting">
      <Shifting />
    </Example>,
  ],
});

/** A Tag and a Button: pressing Toggle takes the Tag, First, away, or brings it back. */
function Shifting() {
  const [first, setFirst] = useState(true);
  return (
    <div>
      {first && <Tag>First</Tag>}
      <Button onClick={() => setFirst((now) => !now)}>Toggle</Button>
    </div>
  );
}

let container: HTMLElement | undefined;
let root: Root | undefined;
const draw = (parts?: Page["parts"], frame = "open") => {
  location.hash = `#collapsible/${frame}/inspect`;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[page(parts)]} stylesheet="" folder="src/" storage="loupe-test-workbench" />));
};

const dialog = () => document.querySelector("dialog") as HTMLDialogElement;
const view = () => within(dialog());
const halves = () => [...dialog().querySelectorAll<HTMLElement>(".wb-isolated-half")];
/** A board's component, by theme: inside its surface's shadow root. */
const board = (theme: "light" | "dark") => {
  const half = halves().find((each) => each.getAttribute("data-theme") === theme) as HTMLElement;
  return within(half.querySelector("[data-loupe-surface]")?.shadowRoot as unknown as HTMLElement);
};
/** What each board draws over its component: its outlines' looks, and its chips' words. */
const drawn = () =>
  halves().map((half) => ({
    outlines: [...half.querySelectorAll(".wb-pick-outline")].map((outline) => outline.getAttribute("data-look")),
    chips: [...half.querySelectorAll(".wb-pick-chip")].map((chip) => chipName(chip)),
  }));
const crumbs = () => view().queryByRole("navigation", { name: "Pinned part" });
const status = () => view().getByRole("status");
const esc = () => {
  const cancel = new Event("cancel", { cancelable: true });
  act(() => dialog().dispatchEvent(cancel));
  return cancel;
};

beforeEach(() => {
  freshView();
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  });
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container?.remove();
  container = undefined;
  pressed.mockClear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  history.replaceState(null, "", location.pathname);
});

HTMLDialogElement.prototype.showModal ??= () => {};
HTMLDialogElement.prototype.close ??= () => {};

describe("pointing at a part", () => {
  it("pins nothing as the view opens: the keyboard's cursor alone, on the light board (cursor.test.tsx)", () => {
    draw();
    expect(dialog().querySelector('.wb-pick-outline[data-look="pinned"]')).toBeNull();
    expect(crumbs()).toBeNull();
  });

  it("outlines the innermost part under the pointer on both boards, its name and kind on a chip on the board pointed at", async () => {
    draw();
    await userEvent.hover(board("light").getByRole("button", { name: "Go" }));
    expect(drawn()).toEqual([
      { outlines: ["pointed"], chips: ["ButtonPrimitive"] },
      { outlines: ["pointed"], chips: [] },
    ]);
    await userEvent.hover(board("dark").getByRole("button", { name: "Details" }));
    expect(drawn()).toEqual([
      { outlines: ["pointed"], chips: [] },
      { outlines: ["pointed"], chips: ["CollapsibleTriggerPrimitive"] },
    ]);
    // Hidden from assistive technology: the breadcrumb and the status region say what is pinned.
    expect(dialog().querySelector(".wb-pick-layer")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("draws nothing once the pointer leaves the board", async () => {
    draw();
    await userEvent.hover(board("light").getByRole("button", { name: "Go" }));
    act(() => halves()[0]?.dispatchEvent(new Event("pointerleave")));
    expect(dialog().querySelector(".wb-pick-layer")).toBeNull();
  });
});

describe("pinning a part", () => {
  it("pins the part a click lands on, which the component never hears", async () => {
    draw();
    const go = board("light").getByRole("button", { name: "Go" });
    await userEvent.click(go);
    expect(pressed).not.toHaveBeenCalled();
    // Nor focused by the press.
    expect(halves()[0]?.querySelector("[data-loupe-surface]")?.shadowRoot?.activeElement ?? null).toBeNull();
    // The pointer still on it: the pinned outline alone, its chip where it was pinned.
    expect(drawn()).toEqual([
      { outlines: ["pinned"], chips: ["ButtonPrimitive"] },
      { outlines: ["pinned"], chips: [] },
    ]);
    await userEvent.hover(board("light").getByRole("button", { name: "Details" }));
    expect(drawn()).toEqual([
      { outlines: ["pinned", "pointed"], chips: ["ButtonPrimitive", "CollapsibleTriggerPrimitive"] },
      { outlines: ["pinned", "pointed"], chips: [] },
    ]);
  });

  it("names the pinned part and every part around it in a breadcrumb of buttons, the last current", async () => {
    draw();
    await userEvent.click(board("light").getByRole("button", { name: "Go" }));
    const nav = crumbs() as HTMLElement;
    expect(within(nav).getAllByRole("button").map((crumb) => [crumb.textContent, crumb.getAttribute("aria-current")])).toEqual([
      ["Collapsible", null],
      ["CollapsiblePanel", null],
      ["Button", "true"],
    ]);
    expect(within(nav).getByRole("list")).toBeTruthy();
  });

  it("climbs out by a crumb: it pins the part it names", async () => {
    draw();
    await userEvent.click(board("dark").getByRole("button", { name: "Go" }));
    // Off the board to the top bar: user-event leaves the button, the browser the board too.
    act(() => halves()[1]?.dispatchEvent(new Event("pointerleave")));
    await userEvent.click(within(crumbs() as HTMLElement).getByRole("button", { name: "Collapsible" }));
    expect(within(crumbs() as HTMLElement).getAllByRole("button").map((crumb) => crumb.textContent)).toEqual(["Collapsible"]);
    expect(status().textContent).toBe("Pinned Collapsible, Primitive");
    // Still the board it was pinned on.
    expect(drawn().map(({ chips }) => chips)).toEqual([[], ["CollapsiblePrimitive"]]);
  });

  it("adds the props a component's own part was given to its chip, as written: none for one given none", async () => {
    draw();
    await userEvent.click(board("light").getByRole("button", { name: "Go" }));
    const chip = () => halves()[0]?.querySelector(".wb-pick-chip") as HTMLElement;
    // Given a handler alone: no props to say.
    expect(chipName(chip())).toBe("ButtonPrimitive");
    expect(chip().querySelector(".wb-pick-props")).toBeNull();
    await userEvent.click(within(crumbs() as HTMLElement).getByRole("button", { name: "Collapsible" }));
    expect(chip().textContent).toBe("CollapsiblePrimitive·defaultOpen");
    expect(chip().querySelector(".wb-pick-props")?.textContent).toBe("defaultOpen");
    // As far as the board's edge: past it, cut off.
    expect(chip().style.maxWidth).not.toBe("");
  });

  it("says each pin in one polite status region, empty as the view opens by a click", async () => {
    // Opened by the keyboard, the view says where its cursor is (cursor.test.tsx).
    document.dispatchEvent(new Event("pointerdown"));
    draw();
    expect(view().getAllByRole("status")).toHaveLength(1);
    expect(status().textContent).toBe("");
    await userEvent.click(board("light").getByRole("button", { name: "Details" }));
    expect(status().textContent).toBe("Pinned CollapsibleTrigger, Primitive");
  });

  it("keeps the pin on a click that lands on no part", async () => {
    draw();
    await userEvent.click(board("light").getByRole("button", { name: "Go" }));
    await userEvent.click(halves()[0]?.querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector(".wb-isolated-board") as HTMLElement);
    expect(within(crumbs() as HTMLElement).getByRole("button", { current: true }).textContent).toBe("Button");
  });

  it("moves the chip to the other board as the part pinned is clicked there, saying nothing new", async () => {
    draw();
    await userEvent.click(board("light").getByRole("button", { name: "Go" }));
    act(() => halves()[0]?.dispatchEvent(new Event("pointerleave")));
    await userEvent.click(board("dark").getByRole("button", { name: "Go" }));
    act(() => halves()[1]?.dispatchEvent(new Event("pointerleave")));
    expect(drawn().map(({ chips }) => chips)).toEqual([[], ["ButtonPrimitive"]]);
    expect(status().textContent).toBe("Pinned Button, Primitive");
  });

  it("leaves the keyboard to the component: Enter on its focused button presses it, and pins nothing", async () => {
    draw();
    board("light").getByRole("button", { name: "Go" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(pressed).toHaveBeenCalledOnce();
    expect(crumbs()).toBeNull();
  });

  it("follows the part pinned on each board as its own component changes, and unpins it once it is gone", async () => {
    // jsdom lays nothing out: First and Toggle get boxes of their own, so an outline's place says which it marks.
    const lefts: Record<string, number> = { First: 10, Toggle: 100 };
    const boxes = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return new DOMRect(lefts[this.textContent ?? ""] ?? 0, 0, 40, 20);
    });
    try {
      draw(undefined, "shifting");
      const pinnedAt = () => halves().map((half) => half.querySelector<HTMLElement>('.wb-pick-outline[data-look="pinned"]')?.style.left);
      const current = () => within(crumbs() as HTMLElement).getByRole("button", { current: true }).textContent;
      const toggle = async () => {
        board("light").getByRole("button", { name: "Toggle" }).focus();
        await userEvent.keyboard("{Enter}");
      };
      await userEvent.click(board("light").getByRole("button", { name: "Toggle" }));
      act(() => halves()[0]?.dispatchEvent(new Event("pointerleave")));
      expect(pinnedAt()).toEqual(["100px", "100px"]);
      // First goes from the light board alone: each board still marks its own Toggle.
      await toggle();
      expect(board("light").queryByText("First")).toBeNull();
      expect(board("dark").queryByText("First")).not.toBeNull();
      expect(current()).toBe("Button");
      expect(pinnedAt()).toEqual(["100px", "100px"]);
      // Pinned on First, which then goes: unpinned, and said so.
      await toggle();
      await act(async () => {});
      await userEvent.click(board("light").getByText("First"));
      act(() => halves()[0]?.dispatchEvent(new Event("pointerleave")));
      expect(current()).toBe("Tag");
      expect(pinnedAt()).toEqual(["10px", "10px"]);
      await toggle();
      expect(crumbs()).toBeNull();
      expect(status().textContent).toBe("Unpinned Tag");
      expect(pinnedAt()).toEqual([undefined, undefined]);
    } finally {
      boxes.mockRestore();
    }
  });

  it("keeps focus in the view as Esc unpins from a crumb: on the board the part was pinned on", async () => {
    draw();
    await userEvent.click(board("dark").getByRole("button", { name: "Go" }));
    within(crumbs() as HTMLElement).getByRole("button", { name: "Collapsible" }).focus();
    esc();
    expect(crumbs()).toBeNull();
    expect(document.activeElement).toBe(view().getByRole("group", { name: "Dark board" }));
  });

  it("takes a page's say over its parts: a part renamed", async () => {
    draw({ rename: { Button: "GoButton" } });
    await userEvent.click(board("light").getByRole("button", { name: "Go" }));
    expect(within(crumbs() as HTMLElement).getByRole("button", { current: true }).textContent).toBe("GoButton");
  });

  it("has nothing axe objects to, a part pinned", async () => {
    draw();
    await userEvent.click(board("light").getByRole("button", { name: "Go" }));
    const results = await axe.run(dialog(), { rules: { "color-contrast": { enabled: false } } });
    expect(results.violations).toEqual([]);
  });
});

describe("Esc", () => {
  it("unpins first, the view left open, then closes it", async () => {
    draw();
    await userEvent.click(board("light").getByRole("button", { name: "Go" }));
    expect(esc().defaultPrevented).toBe(true);
    expect(dialog()).toBeTruthy();
    expect(crumbs()).toBeNull();
    expect(status().textContent).toBe("Unpinned Button");
    esc();
    expect(document.querySelector("dialog")).toBeNull();
  });
});

describe("the browser's tooltip", () => {
  const titled = () => board("light").getByRole("button", { name: "Go" });

  it("is held back while the pointer is over a part with a title, and given back as it leaves", async () => {
    draw(undefined, "titled");
    await userEvent.hover(titled());
    expect(titled().hasAttribute("title")).toBe(false);
    act(() => halves()[0]?.dispatchEvent(new Event("pointerleave")));
    expect(titled().getAttribute("title")).toBe("Round");
  });

  it("is given back as the view closes", async () => {
    draw(undefined, "titled");
    const button = titled();
    await userEvent.hover(button);
    expect(button.hasAttribute("title")).toBe(false);
    act(() => root?.unmount());
    expect(button.getAttribute("title")).toBe("Round");
  });

  it("is the component's own with the tools off", async () => {
    draw(undefined, "titled");
    await userEvent.click(view().getByRole("button", { name: "Bounds" }));
    await userEvent.hover(titled());
    expect(titled().getAttribute("title")).toBe("Round");
  });
});

describe("chipPlace", () => {
  const ROOM = { width: 400, height: 300 };
  const CHIP = { width: 160, height: 20 };
  const box = { top: 100, left: 40, width: 80, height: 28 };

  it("sits above its part, at its left edge", () => {
    expect(chipPlace(box, CHIP, ROOM, [])).toEqual({ top: 76, left: 40 });
  });

  it("moves in from the board's edges, whole", () => {
    expect(chipPlace({ ...box, left: 360, width: 28 }, CHIP, ROOM, [])).toEqual({ top: 76, left: 240 });
    expect(chipPlace({ ...box, left: -30 }, CHIP, ROOM, [])).toEqual({ top: 76, left: 0 });
  });

  it("goes under a part at the board's top, and inside one taller than the board", () => {
    expect(chipPlace({ ...box, top: 10 }, CHIP, ROOM, [])).toEqual({ top: 42, left: 40 });
    expect(chipPlace({ ...box, top: -50, height: 500 }, CHIP, ROOM, [])).toEqual({ top: 4, left: 40 });
  });

  it("keeps clear of what is taken: under its part, then further out", () => {
    const above = { top: 76, left: 0, width: 160, height: 20 };
    const under = { top: 132, left: 0, width: 160, height: 18 };
    expect(chipPlace(box, CHIP, ROOM, [above])).toEqual({ top: 132, left: 40 });
    expect(chipPlace(box, CHIP, ROOM, [above, under])).toEqual({ top: 52, left: 40 });
  });
});

describe("chipProps", () => {
  afterEach(cleanup);

  it("gives a component's own part the props it was given, and a child slot or a UI SDK part on the same box none", () => {
    const screen = renderInSurface(<Button variant="primary">Go</Button>);
    const element = screen.shadow.querySelector("button") as Element;
    const part = (kind: Part["kind"], name?: string): Part => ({ name: name ?? "button", kind, source: name === undefined ? undefined : { file: "packages/ui/src/button/button.tsx", name }, builtFrom: [], element, children: [] });
    expect(chipProps(part("Primitive", "Button"))).toBe('variant="primary"');
    expect(chipProps(part("Primitive", "Button › label"))).toBe("");
    expect(chipProps(part("UI SDK"))).toBe("");
  });
});
