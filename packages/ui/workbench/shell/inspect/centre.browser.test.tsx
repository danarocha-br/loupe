// The pinned part, centred on its board and alone in the light, as Chromium lays it out and moves
// it (centre.ts, fade.tsx): in the middle of both boards, at any magnification; gliding there from
// where it was drawn, its outline on it all the way; the rest faded by a veil that touches nothing
// of the component's; back in its place once let go of. jsdom lays nothing out and animates nothing.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Button, Tag } from "../../../src/index.js";
import { FONT } from "../../../src/tokens.js";
import { WORKBENCH_STYLESHEET } from "../../stylesheet.js";
import PAGE_CSS from "../workbench.css?inline";
import { Example, type Page, Workbench } from "../index.js";
import FOCUS_CSS from "./focus.css?inline";
import LABELS_CSS from "./labels.css?inline";
import PANEL_CSS from "./panel.css?inline";
import PICK_CSS from "./pick.css?inline";
import TOOLS_CSS from "./tools.css?inline";
import { freshView, halfOf } from "./view.fixture.js";

const PAGE: Page = {
  id: "row",
  name: "Row",
  group: "Layout",
  doc: "# Row\n\nHolds.\n",
  examples: [
    <Example key="three" title="Three">
      <div style={{ display: "flex", gap: 40 }}>
        <Button>First</Button>
        <Tag>Middle</Tag>
        <Button>Last</Button>
      </div>
    </Example>,
    <Example key="undrawn" title="Undrawn">
      <div style={{ display: "flex", gap: 40 }}>
        <Button title="Says more">First</Button>
        <div style={{ display: "none" }}>
          <Button>Closed</Button>
        </div>
        <Button>Last</Button>
      </div>
    </Example>,
  ],
};

beforeAll(() => {
  const style = document.createElement("style");
  style.textContent = `:root { --sans: ${FONT.sans}; --mono: ${FONT.mono}; }\n${PAGE_CSS}\n${FOCUS_CSS}\n${PICK_CSS}\n${LABELS_CSS}\n${PANEL_CSS}\n${TOOLS_CSS}`;
  document.head.append(style);
});

let container: HTMLElement | undefined;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  vi.restoreAllMocks();
  history.replaceState(null, "", location.pathname);
});

const dialog = () => document.querySelector("dialog[open]") as HTMLDialogElement;
const board = (theme: string) => dialog().querySelector(`[data-wb-isolated-board][data-theme="${theme}"]`) as HTMLElement;
/** The button that says `words` on a board. */
const button = (theme: string, words: string) => [...(board(theme).querySelector("[data-loupe-surface]")?.shadowRoot?.querySelectorAll("button") ?? [])].find((one) => one.textContent === words) as HTMLElement;
const fade = (theme: string) => halfOf(board(theme)).querySelector(".wb-part-fade") as HTMLElement;
/** The veils of a board's fade: one, and, as it turns from a part to another, the ones on their way out after it. */
const veils = (theme: string) => [...fade(theme).querySelectorAll<HTMLElement>(".wb-part-veil")];
/** How much of `element` the fade takes away, every veil over its middle together. A veil never takes the pointer, so it is asked to for the question. */
function faded(theme: string, element: Element): number {
  const { x, y } = middle(element);
  for (const veil of veils(theme)) veil.style.pointerEvents = "auto";
  const over = document.elementsFromPoint(x, y);
  const shown = veils(theme).reduce((share, veil) => share * (over.includes(veil) ? 1 - Number(getComputedStyle(veil).opacity) : 1), 1);
  for (const veil of veils(theme)) veil.style.pointerEvents = "";
  return (1 - shown) * Number(getComputedStyle(fade(theme)).opacity);
}
const outline = (theme: string) => halfOf(board(theme)).querySelector('.wb-pick-outline[data-look="pinned"]') as HTMLElement;
const middle = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
};
/** How far apart the middles of two elements are drawn. */
const apart = (a: Element, b: Element) => Math.hypot(middle(a).x - middle(b).x, middle(a).y - middle(b).y);

/** Every animation the page's own CSS or script runs: the glide, the fade. */
const moving = () => document.getAnimations().filter((animation) => animation.playState === "running");
/** Once nothing moves, and each board is its own width again. */
const still = () =>
  vi.waitFor(
    () => {
      expect(moving()).toEqual([]);
      for (const half of dialog().querySelectorAll<HTMLElement>(".wb-isolated-half")) expect(half.style.width).toBe("");
    },
    { timeout: 3000 },
  );

async function open(frame = "three") {
  freshView();
  location.hash = `#row/${frame}/inspect`;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<Workbench title="@loupe/test" intro="Pages." nav="Pages" pages={[PAGE]} stylesheet={WORKBENCH_STYLESHEET} folder="src/" storage="loupe-test-centre" />));
  await vi.waitFor(() => expect(button("dark", "Last")).toBeTruthy());
  await still();
}

const click = (element: Element) => act(() => void element.dispatchEvent(new MouseEvent("click", { detail: 1, bubbles: true, composed: true, cancelable: true })));
const letGo = () => act(() => void dialog().dispatchEvent(new Event("cancel", { cancelable: true })));
const zoom = (step: string) => act(() => [...dialog().querySelectorAll<HTMLElement>('[aria-label="Zoom"] button')].find((one) => one.textContent === step)?.click());

describe("a part pinned", () => {
  it("is in the middle of both boards, and so is the next one", async () => {
    await open();
    for (const words of ["First", "Last"]) {
      click(button("light", words));
      await still();
      for (const theme of ["light", "dark"]) {
        expect(apart(button(theme, words), halfOf(board(theme)))).toBeLessThan(1.5);
        expect(apart(outline(theme), button(theme, words))).toBeLessThan(0.5);
      }
    }
  });

  it("stays there magnified, and as the window makes the boards another size", async () => {
    await open();
    click(button("light", "Last"));
    await still();
    zoom("4×");
    await vi.waitFor(() => expect(button("light", "Last").getBoundingClientRect().width).toBeGreaterThan(150));
    await vi.waitFor(() => expect(apart(button("light", "Last"), halfOf(board("light")))).toBeLessThan(1.5));
    for (const width of ["900px", "1250px"]) {
      dialog().style.width = width;
      await vi.waitFor(() => expect(dialog().offsetWidth).toBe(parseInt(width)));
      await vi.waitFor(() => expect(apart(button("light", "Last"), halfOf(board("light")))).toBeLessThan(1.5));
    }
    expect(apart(outline("light"), button("light", "Last"))).toBeLessThan(0.5);
  });

  it("is left where it was scrolled to", async () => {
    await open();
    click(button("light", "First"));
    await still();
    const light = board("light");
    light.scrollLeft += 60;
    const at = light.scrollLeft;
    dialog().style.width = "1000px";
    await vi.waitFor(() => expect(Math.round(apart(button("light", "First"), halfOf(light)))).toBe(60));
    expect(light.scrollLeft).toBe(at);
  });

  it("goes back to its place once let go of, and the board with it", async () => {
    await open();
    const [before, size] = [middle(button("light", "Last")), halfOf(board("light")).offsetWidth];
    click(button("light", "Last"));
    await still();
    letGo();
    await still();
    const after = middle(button("light", "Last"));
    expect([after.x, after.y].map(Math.round)).toEqual([before.x, before.y].map(Math.round));
    expect(halfOf(board("light")).offsetWidth).toBe(size);
    expect(board("light").scrollWidth).toBe(board("light").clientWidth);
  });
});

describe("a component larger than its board", () => {
  it("goes back to where it was scrolled to, once its part is let go of", async () => {
    await open();
    zoom("4×");
    const light = board("light");
    await vi.waitFor(() => expect(light.scrollWidth).toBeGreaterThan(light.clientWidth + 40));
    await still();
    light.scrollLeft = 20;
    await new Promise(requestAnimationFrame);
    const before = middle(button("light", "First"));
    click(button("light", "Last"));
    await still();
    expect(Math.abs(middle(button("light", "First")).x - before.x)).toBeGreaterThan(40);
    letGo();
    await still();
    expect(light.scrollLeft).toBe(20);
    const after = middle(button("light", "First"));
    expect([after.x, after.y].map(Math.round)).toEqual([before.x, before.y].map(Math.round));
  });
});

describe("the glide", () => {
  it("starts where each board and part was drawn, the part panel past the window's edge, with the outline on the part", async () => {
    await open();
    const drawn = () => ["light", "dark"].map((theme) => [button(theme, "Last"), halfOf(board(theme))].map((element) => Math.round(element.getBoundingClientRect().left)));
    const before = drawn();
    click(button("light", "Last"));
    for (const animation of document.getAnimations()) animation.pause();
    expect(drawn()).toEqual(before);
    expect((dialog().querySelector(".wb-part-panel") as HTMLElement).getBoundingClientRect().left).toBeGreaterThanOrEqual(innerWidth);
    for (const at of [0, 100, 250]) {
      for (const animation of document.getAnimations()) animation.currentTime = at;
      for (const theme of ["light", "dark"]) expect(apart(outline(theme), button(theme, "Last"))).toBeLessThan(0.5);
    }
    for (const animation of document.getAnimations()) animation.finish();
  });

  it("turned midway, goes on from where it is drawn", async () => {
    await open();
    click(button("light", "Last"));
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = 120;
    }
    // Run again from there, so what is left of it is read as it runs.
    for (const animation of document.getAnimations()) animation.play();
    await new Promise(requestAnimationFrame);
    const before = middle(button("light", "First")).x;
    click(button("light", "First"));
    for (const animation of document.getAnimations()) animation.pause();
    // The time between the two reads is the glide's own: a frame or so of it.
    expect(Math.abs(middle(button("light", "First")).x - before)).toBeLessThan(40);
    for (const animation of document.getAnimations()) animation.play();
    await still();
    expect(apart(button("light", "First"), halfOf(board("light")))).toBeLessThan(1.5);
  });

  it("is none under reduced motion: the part is there at once, and the rest only fades", async () => {
    const matches = matchMedia;
    vi.spyOn(window, "matchMedia").mockImplementation((query) => (query.includes("reduced-motion: reduce") ? Object.assign(new EventTarget(), { matches: true, media: query }) : matches.call(window, query)) as MediaQueryList);
    await open();
    click(button("light", "Last"));
    expect(apart(button("light", "Last"), halfOf(board("light")))).toBeLessThan(1.5);
    expect(document.getAnimations().map((animation) => (animation as CSSTransition).transitionProperty)).toEqual(["opacity", "opacity"]);
  });
});

describe("the board's edge", () => {
  it("is drawn whole all the way, on the board as wide as it is then, and by the board itself once there", async () => {
    await open();
    const half = halfOf(board("light"));
    const frame = half.querySelector("[data-wb-frame]") as HTMLElement;
    const [wide, start] = [half.offsetWidth, half.getBoundingClientRect().left];
    expect(getComputedStyle(frame).display).toBe("none");
    click(button("light", "Last"));
    for (const animation of document.getAnimations()) animation.pause();
    expect(getComputedStyle(frame).display).toBe("block");
    expect([frame.getBoundingClientRect().left, frame.getBoundingClientRect().width].map(Math.round)).toEqual([start, wide].map(Math.round));
    for (const animation of document.getAnimations()) animation.currentTime = 419;
    const narrow = frame.getBoundingClientRect().width;
    for (const animation of document.getAnimations()) animation.finish();
    await still();
    expect(getComputedStyle(frame).display).toBe("none");
    expect(narrow).toBeCloseTo(half.getBoundingClientRect().width, 0);
    expect(narrow).toBeLessThan(wide - 50);
  });
});

describe("the fade", () => {
  it("covers everything but the part, in the board's own ground, and nothing once the part is let go of", async () => {
    await open();
    expect(faded("light", button("light", "First"))).toBe(0);
    const drawn = getComputedStyle(button("light", "First")).color;
    click(button("light", "Last"));
    await still();
    for (const theme of ["light", "dark"]) {
      expect(faded(theme, button(theme, "First"))).toBeCloseTo(0.76, 2);
      expect(faded(theme, button(theme, "Last"))).toBe(0);
      const ground = board(theme).querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector(".wb-isolated-board") as Element;
      expect(getComputedStyle(veils(theme)[0] as Element).backgroundColor).toBe(getComputedStyle(ground).backgroundColor);
    }
    // The component is drawn as it was: the veil is over it.
    expect([getComputedStyle(button("light", "First")).color, getComputedStyle(button("light", "First")).opacity]).toEqual([drawn, "1"]);
    letGo();
    await still();
    expect(faded("light", button("light", "First"))).toBe(0);
  });

  it("turns from a part to the next in place: the one fades as the other lights, and what is between never does", async () => {
    await open();
    click(button("light", "First"));
    await still();
    const between = board("light").querySelector("[data-loupe-surface]")?.shadowRoot?.querySelector("[data-tag-variant]") as Element;
    expect(between.textContent).toBe("Middle");
    click(button("light", "Last"));
    const [first, last] = [button("light", "First"), button("light", "Last")];
    for (const animation of document.getAnimations()) animation.pause();
    const read: number[][] = [];
    for (const at of [0, 60, 120, 199]) {
      for (const animation of document.getAnimations()) animation.currentTime = at;
      expect(faded("light", between)).toBeCloseTo(0.76, 1);
      read.push([faded("light", first), faded("light", last)]);
    }
    expect(read[0]?.[0]).toBeCloseTo(0, 1);
    expect(read[0]?.[1]).toBeCloseTo(0.76, 1);
    expect(read[3]?.[0]).toBeCloseTo(0.76, 1);
    expect(read[3]?.[1]).toBeCloseTo(0, 1);
    for (const animation of document.getAnimations()) animation.finish();
    await still();
    await vi.waitFor(() => expect(veils("light")).toHaveLength(1));
    expect([faded("light", first), faded("light", last)].map((share) => Math.round(share * 100))).toEqual([76, 0]);
  });
});

describe("a part that isn't drawn", () => {
  it("leaves the board where it was, nothing faded nor outlined, until a drawn one is pinned", async () => {
    await open("undrawn");
    const gap = () => middle(button("light", "First")).x - middle(halfOf(board("light"))).x;
    const before = gap();
    click(button("light", "Closed"));
    await vi.waitFor(() => expect(dialog().querySelector(".wb-part-panel")).not.toBeNull());
    await still();
    for (const theme of ["light", "dark"]) {
      expect(faded(theme, button(theme, "First"))).toBe(0);
      expect(outline(theme)).toBeNull();
      expect(halfOf(board(theme)).querySelector('.wb-pick-chip[data-look="pinned"]')).toBeNull();
    }
    expect(gap()).toBeCloseTo(before, 0);
    click(button("light", "Last"));
    await still();
    expect(apart(button("light", "Last"), halfOf(board("light")))).toBeLessThan(1.5);
    expect(faded("light", button("light", "First"))).toBeCloseTo(0.76, 2);
    click(button("light", "Closed"));
    await still();
    expect(faded("light", button("light", "First"))).toBe(0);
    expect(gap()).toBeCloseTo(before, 0);
  });
});

describe("a pinned part", () => {
  it("is let go of by Esc each time, the view still open, and the view closes by the next", async () => {
    await open();
    const view = dialog();
    for (const words of ["First", "Last", "First"]) {
      await userEvent.click(button("light", words));
      await vi.waitFor(() => expect(view.querySelector(".wb-part-panel")).not.toBeNull());
      await userEvent.keyboard("{Escape}");
      await vi.waitFor(() => expect(view.querySelector(".wb-part-panel")).toBeNull());
      expect(view.open).toBe(true);
    }
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(dialog()).toBeNull());
  });

  it("isn't read again as the pointer passes a part with a `title`, held back while it is there", async () => {
    await open("undrawn");
    click(button("light", "Last"));
    await still();
    await vi.waitFor(() => expect(dialog().querySelector(".wb-part-row")).not.toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 200));
    const read = vi.spyOn(window, "getComputedStyle");
    // Not `userEvent.hover`, which reads styles of its own to find the button.
    act(() => void button("light", "First").dispatchEvent(new PointerEvent("pointermove", { bubbles: true, composed: true, cancelable: true })));
    expect(button("light", "First").hasAttribute("title")).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 200));
    // Its box is drawn over again, a few reads; its trace, which is its every property, takes hundreds.
    expect(read.mock.calls.length).toBeLessThan(50);
  });
});
