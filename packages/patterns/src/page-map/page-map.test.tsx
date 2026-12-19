// @vitest-environment jsdom
// PageMap, by role, inside a real shadow root (ADR 0003, ADR 0006): one Tab stop, not one
// per block; the arrow keys between blocks in the order a page reads; a name for each that
// tells Instances of one component apart, the app's words in the app's language; focus
// lighting what the pointer does; and nothing drawn while nothing has a box.

import { userEvent } from "@testing-library/user-event";
import { act, useState } from "react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { GroupItem } from "../view.js";
import { axeViolations, cleanup, renderInSurface, tooltipWords } from "../testing.fixture.js";
import { atRest, expectPatternCss, forcedColorRules, selectorsOf, styleRules } from "../css.fixture.js";
import { MAP_BOXES, MAP_GROUPS, PAGE_BOXES, PAGE_GROUPS, WORDS } from "../samples.js";
import { type MapBox, PageMap } from "./page-map.js";
import CSS from "./page-map.css?inline";

afterEach(cleanup);

/** The map as the view holds it: the pointed component is the map's, lit, and shared with the rows. */
function Sheet({
  onSelect = () => {},
  onPoint = () => {},
  boxes = MAP_BOXES,
  nameLang,
}: {
  onSelect?(id: string): void;
  onPoint?(group: GroupItem | null): void;
  boxes?: ReadonlyMap<string, MapBox>;
  nameLang?: string;
}) {
  const [lit, setLit] = useState<string | null>(null);
  return (
    <PageMap
      groups={MAP_GROUPS}
      boxes={boxes}
      lit={lit}
      words={WORDS.list}
      nameLang={nameLang}
      onPoint={(group) => {
        setLit(group?.component ?? null);
        onPoint(group);
      }}
      onSelect={onSelect}
    />
  );
}

const setup = () => userEvent.setup({ document });
/** Each key pressed from here on, with whether a handler prevented it (the browser's default), read once every handler has run. */
function keysPressed() {
  const pressed: [string, boolean][] = [];
  const record = (event: KeyboardEvent) => {
    if (!["Alt", "Control", "Meta", "Shift"].includes(event.key)) pressed.push([event.key, event.defaultPrevented]);
  };
  document.addEventListener("keydown", record);
  onTestFinished(() => document.removeEventListener("keydown", record));
  return pressed;
}

/** The blocks that hold the Tab stop, by their names: one, always. */
const stop = (screen: ReturnType<typeof renderInSurface>) =>
  screen
    .getAllByRole("button")
    .filter((block) => block.tabIndex === 0)
    .map((block) => block.textContent);
const lit = (screen: ReturnType<typeof renderInSurface>) => screen.getAllByRole("button").filter((block) => block.hasAttribute("data-lit"));

describe("PageMap", () => {
  it("is one named toolbar of blocks, each named for its own Instance and carrying its component's hue", () => {
    const screen = renderInSurface(<Sheet />);
    expect(screen.getByRole("toolbar", { name: "Page map" })).toBeTruthy();
    expect(
      screen
        .getAllByRole("button")
        .map((block) => block.textContent)
        .sort(),
    ).toEqual([
      "Inspect Button 1 of 3, Ana Souza",
      "Inspect Button 2 of 3, Bruno Lima",
      // No name on screen: the call site says which.
      "Inspect Button 3 of 3, members.tsx:btn-3",
      "Inspect Card 1 of 1, Team",
    ]);
    const button = screen.getByRole("button", { name: /Button 1 of 3/ });
    expect([button.getAttribute("data-hue"), tooltipWords(button)]).toEqual(["0", "Button ×3"]);
    expect(screen.getByRole("button", { name: /Card 1 of 1/ }).getAttribute("data-hue")).toBe("1");
  });

  it("keeps the app's words in the app's language, apart from Loupe's own", () => {
    const screen = renderInSurface(<Sheet nameLang="pt-BR" />);
    const name = screen.getByRole("button", { name: /Button 1 of 3/ }).querySelector("[lang]");
    expect(name?.textContent).toBe("Ana Souza");
    expect(name?.getAttribute("lang")).toBe("pt-BR");
    expect(name?.getAttribute("dir")).toBe("auto");
    // Where the Instance shows no name, what is read is Loupe's own: its call site.
    expect(screen.getByRole("button", { name: /Button 3 of 3/ }).querySelector("[lang]")).toBeNull();
  });

  it("places each block where its Instance sits, in the page's shape", () => {
    const screen = renderInSurface(<Sheet />);
    const card = screen.getByRole("button", { name: /Card 1 of 1/ });
    // The page is 200 × 190: the card is the whole width, under the buttons.
    expect([card.style.left, card.style.top, card.style.width]).toEqual(["0%", `${(90 / 190) * 100}%`, "100%"]);
  });

  it("draws its blocks in the order a page reads, a small one stacked over a large one it sits in", () => {
    // A badge inside the card: smaller, it stays on top to be pointed at, though the page reads it after.
    const boxes = new Map([...MAP_BOXES, ["btn-3", { left: 20, top: 120, width: 30, height: 20 }]]);
    const screen = renderInSurface(<Sheet boxes={boxes} />);
    const blocks = screen.getAllByRole("button");
    // The DOM's order is what a screen reader's virtual cursor reads.
    expect(blocks.map((block) => block.textContent?.match(/\w+ \d of \d/)?.[0])).toEqual(["Button 1 of 3", "Button 2 of 3", "Card 1 of 1", "Button 3 of 3"]);
    const z = (name: RegExp) => Number(screen.getByRole("button", { name }).style.zIndex);
    expect(z(/Button 3 of 3/)).toBeGreaterThan(z(/Card 1 of 1/));
    expect(z(/Button 1 of 3/)).toBeGreaterThan(z(/Card 1 of 1/));
  });

  it("puts the lit one of two blocks that share a box on top, a smaller block inside still over both", () => {
    // The card renders the first button's element, as a wrapper does; a third Button sits inside them.
    const shared = { left: 0, top: 90, width: 200, height: 100 };
    const boxes = new Map([...MAP_BOXES, ["btn-1", shared], ["card-1", shared], ["btn-3", { left: 20, top: 120, width: 30, height: 20 }]]);
    const screen = renderInSurface(<Sheet boxes={boxes} />);
    const block = (name: RegExp) => screen.getByRole("button", { name });
    const z = (name: RegExp) => Number(block(name).style.zIndex);
    for (const [lit, under] of [
      [/Button 1 of 3/, /Card 1 of 1/],
      [/Card 1 of 1/, /Button 1 of 3/],
    ] as const) {
      act(() => block(lit).focus());
      expect(z(lit), String(lit)).toBeGreaterThan(z(under));
      expect(z(/Button 3 of 3/), String(lit)).toBeGreaterThan(z(lit));
    }
  });

  it("marks an unlit block inside a lit one, which would hide its hue, and no other", () => {
    // Button 3 sits inside the card, as a child its wrapper nearly fills; Button 2 only overlaps it.
    const boxes = new Map([...MAP_BOXES, ["card-1", { left: 0, top: 90, width: 200, height: 100 }], ["btn-2", { left: 180, top: 80, width: 40, height: 20 }], ["btn-3", { left: 0, top: 90, width: 199, height: 99 }]]);
    const screen = renderInSurface(<Sheet boxes={boxes} />);
    const block = (name: RegExp) => screen.getByRole("button", { name });
    const over = () => screen.getAllByRole("button").filter((one) => one.hasAttribute("data-over-lit"));
    expect(over()).toEqual([]);
    act(() => block(/Card 1 of 1/).focus());
    expect(over()).toEqual([block(/Button 3 of 3/)]);
    // Lit itself, it keeps its fill, and the larger card under it isn't over anything.
    act(() => block(/Button 3 of 3/).focus());
    expect(over()).toEqual([]);
  });

  it("counts a block flush with a lit one's edges as inside it, measured a hair past them", () => {
    const boxes = new Map([...MAP_BOXES, ["card-1", { left: 0, top: 90, width: 200, height: 100 }], ["btn-3", { left: -0.01, top: 89.99, width: 200.02, height: 50 }]]);
    const screen = renderInSurface(<Sheet boxes={boxes} />);
    act(() => screen.getByRole("button", { name: /Card 1 of 1/ }).focus());
    expect(screen.getByRole("button", { name: /Button 3 of 3/ }).hasAttribute("data-over-lit")).toBe(true);
  });

  it("draws what is small and holds nothing as a mark, and what holds it, a large or a long block as a shape", () => {
    const screen = renderInSurface(<PageMap groups={PAGE_GROUPS} boxes={PAGE_BOXES} lit={null} words={WORDS.list} onPoint={() => {}} onSelect={() => {}} />);
    const marks = (value: string) => new Set([...screen.shadow.querySelectorAll(`[data-map-mark="${value}"]`)].map((block) => block.getAttribute("data-map-block")?.split("-")[0]));
    // A row's Button holds an icon, but is too small to show it: the Button is the mark, the icon inside it isn't drawn.
    expect(marks("")).toEqual(new Set(["Button", "Icon", "Avatar", "Badge"]));
    expect([...screen.shadow.querySelectorAll('[data-map-mark="inside"]')].map((block) => block.getAttribute("data-map-block")).sort()).toEqual(["Icon-1", "Icon-2", "Icon-3", "Icon-4"]);
    const small = (id: string) => screen.shadow.querySelector(`[data-map-block="${id}"]`)?.hasAttribute("data-map-small");
    expect(["Shell-1", "Header-1", "Row-1", "NavItem-1", "Badge-1"].map(small)).toEqual([false, false, true, true, true]);
  });

  it("draws a wrapper and the child that fills it as the same mark", () => {
    // The card renders the button's element, measured a hair larger.
    const boxes = new Map([["card-1", { left: 0, top: 0, width: 40.2, height: 20.1 }], ["btn-1", { left: 0, top: 0, width: 40, height: 20 }], ["btn-3", { left: 0, top: 0, width: 800, height: 600 }]]);
    const screen = renderInSurface(<Sheet boxes={boxes} />);
    const mark = (name: RegExp) => screen.getByRole("button", { name }).getAttribute("data-map-mark");
    expect([mark(/Card 1 of 1/), mark(/Button 1 of 3/), mark(/Button 3 of 3/)]).toEqual(["", "", null]);
  });

  it("names each block's Instance in data-map-block, for a view to find it again whatever its words", () => {
    const screen = renderInSurface(<Sheet />);
    expect(screen.getByRole("button", { name: /Button 2 of 3/ }).getAttribute("data-map-block")).toBe("btn-2");
  });

  it("keeps focus on a block the page's layout moves to another place in reading order", async () => {
    const screen = renderInSurface(<Sheet />);
    const block = () => screen.getByRole("button", { name: /Button 1 of 3/ });
    act(() => block().focus());
    // The first Button drops below the second: React moves its node, which would lose focus.
    await act(async () => screen.rerender(<Sheet boxes={new Map([...MAP_BOXES, ["btn-1", { left: 0, top: 50, width: 40, height: 20 }]])} />));
    expect(screen.getAllByRole("button")[0]?.textContent).toMatch(/Button 2 of 3/);
    expect(screen.shadow.activeElement).toBe(block());
  });

  it("keeps the Tab stop on the first block in reading order as the layout moves, until one is focused", async () => {
    const screen = renderInSurface(<Sheet />);
    // The first Button drops below the second, which now reads first.
    await act(async () => screen.rerender(<Sheet boxes={new Map([...MAP_BOXES, ["btn-1", { left: 0, top: 50, width: 40, height: 20 }]])} />));
    expect(stop(screen)).toEqual(["Inspect Button 2 of 3, Bruno Lima"]);
  });

  it("gives the Tab stop back to the first block when the one last focused goes", async () => {
    const screen = renderInSurface(<Sheet />);
    act(() => screen.getByRole("button", { name: /Card 1 of 1/ }).focus());
    act(() => screen.getByRole("button", { name: /Card 1 of 1/ }).blur());
    expect(stop(screen)).toEqual(["Inspect Card 1 of 1, Team"]);
    // The card unmounts: it has no box.
    await act(async () => screen.rerender(<Sheet boxes={new Map([...MAP_BOXES].filter(([id]) => id !== "card-1"))} />));
    expect(stop(screen)).toEqual(["Inspect Button 1 of 3, Ana Souza"]);
  });

  it("is one Tab stop, on the first block in reading order", () => {
    // user-event's Tab doesn't walk into a shadow root: the stop is read from `tabIndex`.
    const screen = renderInSurface(<Sheet />);
    expect(stop(screen)).toEqual(["Inspect Button 1 of 3, Ana Souza"]);
    expect(screen.getAllByRole("button").filter((block) => block.tabIndex === -1)).toHaveLength(3);
  });

  it("moves between blocks with the arrow keys, in the order a page reads, and the Tab stop goes with focus", async () => {
    const user = setup();
    const screen = renderInSurface(<Sheet />);
    const block = (name: RegExp) => screen.getByRole("button", { name });
    block(/Button 1 of 3/).focus();

    await user.keyboard("{ArrowRight}");
    expect(screen.shadow.activeElement).toBe(block(/Button 2 of 3/));
    await user.keyboard("{ArrowDown}");
    expect(screen.shadow.activeElement).toBe(block(/Button 3 of 3/));
    await user.keyboard("{End}");
    expect(screen.shadow.activeElement).toBe(block(/Card 1 of 1/));
    // Nothing past the end: the key leaves focus where it is, and is used up, so the list doesn't scroll.
    const pressed = keysPressed();
    await user.keyboard("{ArrowRight}");
    expect(screen.shadow.activeElement).toBe(block(/Card 1 of 1/));
    expect(pressed).toEqual([["ArrowRight", true]]);
    expect(block(/Card 1 of 1/).tabIndex).toBe(0);
    expect(block(/Button 1 of 3/).tabIndex).toBe(-1);

    await user.keyboard("{ArrowLeft}");
    expect(screen.shadow.activeElement).toBe(block(/Button 3 of 3/));
    await user.keyboard("{Home}");
    expect(screen.shadow.activeElement).toBe(block(/Button 1 of 3/));
    await user.keyboard("{ArrowUp}");
    expect(screen.shadow.activeElement).toBe(block(/Button 1 of 3/));
  });

  it("shows the focused block's words in its tooltip as the arrows reach it, one at a time", async () => {
    const user = setup();
    const screen = renderInSurface(<Sheet />);
    const block = (name: RegExp) => screen.getByRole("button", { name });
    const shown = () => [...screen.shadow.querySelectorAll('[role="tooltip"][data-open]')].map((tip) => tip.textContent);
    // Focus from the keyboard: user-event's Tab doesn't walk into a shadow root, so it moves UI SDK's modality alone.
    await user.keyboard("{Tab}");
    act(() => block(/Button 1 of 3/).focus());
    expect(shown()).toEqual(["Button ×3"]);
    await user.keyboard("{End}");
    expect(shown()).toEqual([tooltipWords(block(/Card 1 of 1/))]);
    expect(shown()).not.toEqual(["Button ×3"]);
    await user.keyboard("{Home}");
    expect(shown()).toEqual(["Button ×3"]);
  });

  it("leaves a key with a modifier to the browser", async () => {
    const user = setup();
    const screen = renderInSurface(<Sheet />);
    screen.getByRole("button", { name: /Button 1 of 3/ }).focus();
    const pressed = keysPressed();
    for (const modifier of ["Alt", "Control", "Meta", "Shift"]) {
      await user.keyboard(`{${modifier}>}{ArrowRight}{ArrowDown}{End}{/${modifier}}`);
      expect(screen.shadow.activeElement, modifier).toBe(screen.getByRole("button", { name: /Button 1 of 3/ }));
    }
    // Not prevented either: Alt and Left is the browser's Back.
    expect(pressed.filter(([, prevented]) => prevented)).toEqual([]);
    expect(pressed).toHaveLength(12);
  });

  it("lights its component on focus, as the pointer does, and lets go on blur", async () => {
    const onPoint = vi.fn();
    const screen = renderInSurface(<Sheet onPoint={onPoint} />);
    const ana = screen.getByRole("button", { name: /Button 1 of 3/ });
    act(() => ana.focus());
    expect(onPoint).toHaveBeenLastCalledWith(expect.objectContaining({ component: "Button" }));
    expect(screen.getByRole("toolbar").hasAttribute("data-lit")).toBe(true);
    expect(lit(screen)).toHaveLength(3);

    // Across to another component: the first's blocks go dark as the second's light.
    act(() => screen.getByRole("button", { name: /Card 1 of 1/ }).focus());
    expect(onPoint).toHaveBeenLastCalledWith(expect.objectContaining({ component: "Card" }));
    expect(lit(screen)).toHaveLength(1);

    act(() => screen.getByRole("button", { name: /Card 1 of 1/ }).blur());
    expect(onPoint).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("toolbar").hasAttribute("data-lit")).toBe(false);
  });

  it("lights from the pointer too, and lets go as it leaves the map", async () => {
    const user = setup();
    const onPoint = vi.fn();
    const screen = renderInSurface(<Sheet onPoint={onPoint} />);
    await user.hover(screen.getByRole("button", { name: /Card 1 of 1/ }));
    expect(onPoint).toHaveBeenLastCalledWith(expect.objectContaining({ component: "Card" }));
    await user.unhover(screen.getByRole("toolbar"));
    expect(onPoint).toHaveBeenLastCalledWith(null);
  });

  it("inspects the block's Instance on Enter and on Space", async () => {
    const user = setup();
    const onSelect = vi.fn();
    const screen = renderInSurface(<Sheet onSelect={onSelect} />);
    screen.getByRole("button", { name: /Card 1 of 1/ }).focus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenLastCalledWith("card-1");
    await user.keyboard(" ");
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("draws nothing while nothing has a box", () => {
    const screen = renderInSurface(<Sheet boxes={new Map()} />);
    expect(screen.queryByRole("toolbar")).toBeNull();
  });

  it("has no axe violations", async () => {
    const screen = renderInSurface(<Sheet />);
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("PageMap's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
  });

  it("draws an unlit block as a soft shape with no line, a mark in stroke, and gives either its hue only while lit", () => {
    const blocks = styleRules(CSS).filter((rule) => !rule.forced && rule.selector.startsWith("[data-map-"));
    const drawn = (selector: string) => JSON.stringify(blocks.find((rule) => rule.selector === selector)?.declares);
    expect(drawn("[data-map-block]")).toContain("var(--unlit)");
    // The gap that parts it from what it sits on is the card's colour: no ring of its own.
    expect(drawn("[data-map-block]")).toContain("0 0 0 1px var(--card)");
    expect(drawn("[data-map-block]")).not.toMatch(/--hue|--stroke/);
    expect(drawn("[data-map-block][data-map-mark]")).toBe(JSON.stringify({ background: "var(--stroke)" }));
    expect(drawn('[data-map-block][data-map-mark="inside"]')).toContain("transparent");
    // Drawing nothing, it lets the pointer through to the mark it sits in, which shows.
    expect(drawn('[data-map-block][data-map-mark="inside"]')).toContain('"pointer-events":"none"');
    expect(drawn("[data-map-block][data-lit]")).toContain("inset 0 0 0 1px var(--hue)");
    expect(drawn("[data-map-mark][data-lit]")).toContain("var(--hue)");
    expect(drawn("[data-map-block][data-over-lit]")).toContain("transparent");
    // No block is faded: the unlit ones keep their contrast while another component is lit.
    expect(styleRules(CSS).filter((rule) => "opacity" in rule.declares)).toEqual([]);
  });

  it("keeps its forced colours on the blocks it draws: a border each, the lit ones filled", () => {
    const screen = renderInSurface(<Sheet />);
    act(() => screen.getByRole("button", { name: /Card 1 of 1/ }).focus());
    const forced = forcedColorRules(CSS);
    expect(forced.map((rule) => rule.selector)).toEqual(["[data-map-block]", "[data-map-block][data-lit]", "[data-map-block][data-lit]:focus-visible"]);
    for (const rule of forced) {
      for (const selector of selectorsOf(rule.selector)) expect(screen.shadow.querySelector(atRest(selector)), selector).not.toBeNull();
    }
    expect(forced[1]?.declares["forced-color-adjust"]).toBe("none");
    expect(forced[1]?.declares["box-shadow"]).toBe("none");
  });
});
