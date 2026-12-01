// @vitest-environment jsdom
// The page map's view (PageMapView), by role, inside a real shadow root: what it measures on
// the page reaches the right block. The pattern's own test (patterns/page-map/) draws boxes
// given to it; this one gives each Instance its nodes and checks that every block stands
// where its own Instance sits, and inspects that Instance. Then when and where the map draws
// over the middle (`useMapPlace`, `placeFor`): one Tab stop before the rows that shows itself
// on keyboard focus, after the pointer rests, never where it would cover the row it is for.

import { userEvent } from "@testing-library/user-event";
import { act, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LoupeDebug } from "../runtime/debug.js";
import { PageMapView, placeFor, useMapPlace } from "./page-map.js";
import { boxesOf, type PageSignal, PageSignalContext } from "./page-signal.js";
import { GroupRow, OnThisPage } from "@loupe/patterns";
import { MAP_GROUPS } from "@loupe/patterns/testing";
import { DURATION } from "@loupe/ui/tokens";
import { INSPECTOR_WORDS, LIST_WORDS } from "./panel-view/index.js";
import { cleanup, renderInSurface } from "./surface/render.fixture.js";

afterEach(cleanup);

type Box = [left: number, top: number, width: number, height: number];

/** A node that says its own box: jsdom lays nothing out. */
function node([left, top, width, height]: Box): Element {
  const element = document.createElement("div");
  element.getBoundingClientRect = () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) });
  return element;
}

/** Each Instance at a box of its own; btn-2 renders two nodes, the larger the one drawn, and a sliver under 16px² that doesn't count. */
const NODES: Record<string, Box[]> = {
  "btn-1": [[0, 0, 40, 20]],
  "btn-2": [
    [60, 0, 10, 10],
    [60, 0, 40, 20],
    [0, 0, 30, 0.5],
  ],
  "btn-3": [[0, 40, 100, 30]],
  "card-1": [[0, 90, 200, 100]],
};

function debugOf(): LoupeDebug {
  return { nodes: (id: string) => (NODES[id] ?? []).map(node) } as unknown as LoupeDebug;
}

function draw() {
  const onSelect = vi.fn();
  const screen = renderInSurface(<PageMapView debug={debugOf()} groups={[...MAP_GROUPS]} lit={null} onPoint={() => {}} onSelect={onSelect} />);
  const block = (name: RegExp) => screen.getByRole("button", { name });
  const place = (element: HTMLElement) => [element.style.left, element.style.top, element.style.width, element.style.height];
  return { screen, onSelect, block, place };
}

/** Where a box sits in the page's shape, as the block's style says it: the page is 200 × 190. */
const percent = ([left, top, width, height]: Box) => [`${(left / 200) * 100}%`, `${(top / 190) * 100}%`, `${(width / 200) * 100}%`, `${(height / 190) * 100}%`];

describe("the page map's view", () => {
  it("puts each Instance's own box on its own block, the largest of its nodes", () => {
    const { block, place } = draw();
    expect(place(block(/Button 1 of 3, Ana Souza/))).toEqual(percent([0, 0, 40, 20]));
    expect(place(block(/Button 2 of 3, Bruno Lima/))).toEqual(percent([60, 0, 40, 20]));
    expect(place(block(/Button 3 of 3/))).toEqual(percent([0, 40, 100, 30]));
    expect(place(block(/Card 1 of 1, Team/))).toEqual(percent([0, 90, 200, 100]));
  });

  it("inspects the Instance whose block is pressed", async () => {
    const user = userEvent.setup({ document });
    const { block, onSelect } = draw();
    await user.click(block(/Button 2 of 3, Bruno Lima/));
    expect(onSelect).toHaveBeenLastCalledWith("btn-2");
    await user.click(block(/Card 1 of 1, Team/));
    expect(onSelect).toHaveBeenLastCalledWith("card-1");
  });

  it("draws no block for an Instance with no box worth drawing", () => {
    NODES["btn-3"] = [[0, 40, 4, 3]];
    try {
      const { screen } = draw();
      expect(screen.queryByRole("button", { name: /Button 3 of 3/ })).toBeNull();
      expect(screen.getAllByRole("button")).toHaveLength(3);
    } finally {
      NODES["btn-3"] = [[0, 40, 100, 30]];
    }
  });

  it("doesn't read the page in the middle of a scroll, even its first read once opened: the tick that settles it does", async () => {
    const debug = debugOf();
    const layout = new Set<() => void>();
    const signal = {
      scrolling: true,
      boxes: vi.fn((id: string) => boxesOf(debug.nodes(id))),
      onLayout: (listener: () => void) => {
        layout.add(listener);
        return () => layout.delete(listener);
      },
    } as unknown as PageSignal & { scrolling: boolean; boxes: ReturnType<typeof vi.fn> };
    renderInSurface(
      <PageSignalContext value={signal}>
        <PageMapView debug={debug} groups={[...MAP_GROUPS]} lit={null} onPoint={() => {}} onSelect={() => {}} />
      </PageSignalContext>,
    );
    const drawnFirst = signal.boxes.mock.calls.length;
    // Past the read once the column has opened: the page is still scrolling.
    await act(() => new Promise((resolve) => setTimeout(resolve, 450)));
    expect(signal.boxes.mock.calls.length).toBe(drawnFirst);
    signal.scrolling = false;
    act(() => {
      for (const listener of layout) listener();
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 150)));
    expect(signal.boxes.mock.calls.length).toBeGreaterThan(drawnFirst);
  });
});

/** A box at `top`, `height` tall, as `getBoundingClientRect` gives it. */
function rect(top: number, height: number): DOMRect {
  return { top, bottom: top + height, left: 0, right: 300, width: 300, height, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
}

/** The middle runs from 100 to 700 on the window, and the map reaches 130px into it from either edge: its top band is 100–230, its bottom 570–700. */
const MIDDLE = rect(100, 600);
const MAP_REACH = 130;

describe("where the map draws over the middle", () => {
  it("draws at the top, or at the bottom when the row lies under the top", () => {
    expect(placeFor(rect(400, 40), "hidden", MIDDLE, MAP_REACH)).toBe("top");
    expect(placeFor(rect(200, 40), "hidden", MIDDLE, MAP_REACH)).toBe("bottom");
    expect(placeFor(rect(80, 40), "hidden", MIDDLE, MAP_REACH)).toBe("bottom");
  });

  it("stays where it is while the row stays in sight, so it doesn't jump as the pointer moves down the rows", () => {
    expect(placeFor(rect(240, 40), "bottom", MIDDLE, MAP_REACH)).toBe("bottom");
    expect(placeFor(rect(600, 40), "bottom", MIDDLE, MAP_REACH)).toBe("top");
    expect(placeFor(rect(600, 40), "top", MIDDLE, MAP_REACH)).toBe("top");
    expect(placeFor(rect(150, 40), "top", MIDDLE, MAP_REACH)).toBe("bottom");
  });
});

/** The view's list card as the panel draws it: OnThisPage, the map placed by `useMapPlace`, a row per group. */
function MapList() {
  const middle = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLDivElement>(null);
  const { place, onPresence } = useMapPlace(middle, map);
  return (
    <div ref={middle}>
      <OnThisPage words={LIST_WORDS} summary="2 components" map={place} mapRef={map} onPresence={onPresence} pageMap={<PageMapView debug={debugOf()} groups={[...MAP_GROUPS]} lit={null} onPoint={() => {}} onSelect={() => {}} />}>
        {MAP_GROUPS.map((group) => (
          <GroupRow key={group.component} group={group} lit={false} words={INSPECTOR_WORDS} onPoint={() => {}} onSite={() => {}} onInstance={() => {}} onHover={() => {}} />
        ))}
      </OnThisPage>
    </div>
  );
}

describe("when the map draws over the middle", () => {
  afterEach(() => vi.useRealTimers());

  function drawList() {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] });
    const screen = renderInSurface(<MapList />);
    const card = screen.shadow.querySelector<HTMLElement>("[data-on-this-page]") as HTMLElement;
    const place = () => card.dataset.map;
    const row = screen.getByRole("button", { name: /^Button/ });
    const stop = screen.getAllByRole("button", { name: /^Inspect / }).find((block) => block.tabIndex === 0) as HTMLElement;
    const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
    return { screen, place, row, stop, wait };
  }

  it("is hidden as the list opens, yet one Tab stop before the rows", () => {
    const { screen, place, row, stop } = drawList();
    expect(place()).toBe("hidden");
    const stops = [...screen.shadow.querySelectorAll<HTMLElement>("button")].filter((element) => element.tabIndex >= 0);
    expect(stops.filter((element) => element.closest("[data-page-map]"))).toEqual([stop]);
    expect(stops.indexOf(stop)).toBeLessThan(stops.indexOf(row));
  });

  it("shows itself at once as it takes keyboard focus, and goes a moment after focus leaves", () => {
    const { place, stop, wait } = drawList();
    act(() => stop.focus());
    expect(place()).toBe("top");
    act(() => stop.blur());
    wait(DURATION.linger - 1);
    expect(place()).toBe("top");
    wait(1);
    expect(place()).toBe("hidden");
  });

  it("shows at once as keyboard focus reaches a row", () => {
    const { place, row } = drawList();
    act(() => row.focus());
    expect(place()).toBe("top");
  });

  it("moves to the bottom a frame later when the scroll that focus brings leaves the row under the top", () => {
    const { screen, place, row, wait } = drawList();
    const card = screen.shadow.querySelector("[data-on-this-page]") as HTMLElement;
    (card.parentElement as HTMLElement).getBoundingClientRect = () => MIDDLE;
    (screen.shadow.querySelector("[data-on-this-page-map]") as HTMLElement).getBoundingClientRect = () => rect(108, 122);
    // In sight as focus lands; the browser then scrolls it up to the middle's top edge, under where the map is.
    let at = rect(400, 40);
    row.getBoundingClientRect = () => at;
    act(() => row.focus());
    expect(place()).toBe("top");
    at = rect(110, 40);
    wait(16);
    expect(place()).toBe("bottom");
  });

  it("shows once the pointer has rested on a row, and stays while the pointer is in the map", () => {
    const { place, row, stop, wait } = drawList();
    act(() => {
      row.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });
    wait(DURATION.rest - 1);
    expect(place()).toBe("hidden");
    wait(1);
    expect(place()).toBe("top");
    // Over to the map: the row's leave starts the linger, the map's arrival cancels it.
    act(() => {
      row.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: stop }));
      stop.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: row }));
    });
    wait(DURATION.linger * 2);
    expect(place()).toBe("top");
  });

  it("doesn't show for a pointer that passes over a row without resting", () => {
    const { place, row, wait } = drawList();
    act(() => {
      row.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });
    wait(DURATION.rest / 2);
    act(() => {
      row.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
    });
    wait(DURATION.rest * 2);
    expect(place()).toBe("hidden");
  });
});
