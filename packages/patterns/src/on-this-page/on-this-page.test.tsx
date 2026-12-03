// @vitest-environment jsdom
// OnThisPage, by role, inside a real shadow root (ADR 0003, ADR 0006): the list's level-2
// heading, which says the rows' order and takes focus, and its count, then what the view gives
// it, the page map, one Tab stop before a named list of rows, in that order. The map draws
// where the view puts it, out of the list's flow in every place, and the card says where the
// pointer and keyboard focus are, for the view to time and place it.

import { userEvent } from "@testing-library/user-event";
import { act, createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss, styleRules } from "../css.fixture.js";
import { GroupRow } from "../group-row/group-row.js";
import { PageMap } from "../page-map/page-map.js";
import { LIST_BOXES, LIST_GROUPS, LIST_SUMMARY, WORDS } from "../samples.js";
import type { MapPlace } from "../view.js";
import { type ListPresence, OnThisPage } from "./on-this-page.js";
import CSS from "./on-this-page.css?inline";
import SHEET_CSS from "../sheet/sheet.css?inline";

afterEach(cleanup);

const none = () => {};

function draw({ headingRef = createRef<HTMLHeadingElement>(), map = "hidden", onPresence }: { headingRef?: React.RefObject<HTMLHeadingElement | null>; map?: MapPlace; onPresence?: (presence: ListPresence) => void } = {}) {
  return renderInSurface(
    <OnThisPage
      words={WORDS.list}
      headingRef={headingRef}
      summary={LIST_SUMMARY}
      map={map}
      pageMap={<PageMap groups={LIST_GROUPS} boxes={LIST_BOXES} lit={null} words={WORDS.list} onPoint={none} onSelect={none} />}
      onPresence={onPresence}
    >
      {LIST_GROUPS.map((group) => (
        <GroupRow key={group.component} group={group} lit={false} words={WORDS.inspector} onPoint={none} onSite={none} onInstance={none} onHover={none} />
      ))}
    </OnThisPage>,
  );
}

/** What Tab goes through in the card, in order: user-event's Tab doesn't walk into a shadow root, so the stops are read from `tabIndex`. */
function tabStops(screen: ReturnType<typeof draw>): HTMLElement[] {
  return [...screen.shadow.querySelectorAll<HTMLElement>("button, [tabindex]")].filter((element) => element.tabIndex >= 0);
}

describe("OnThisPage", () => {
  it("heads the list with its title, the rows' order and its count, then the map before the rows", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const screen = draw({ headingRef });
    const heading = screen.getByRole("heading", { level: 2, name: "On this page · most used first" });
    expect(heading.parentElement?.textContent).toBe("On this page · most used first" + "2 components");
    // The layers glyph before it is drawing alone.
    expect(heading.previousElementSibling?.getAttribute("aria-hidden")).toBe("true");
    const map = screen.getByRole("toolbar", { name: "Page map" });
    const rows = screen.getByRole("list", { name: "Components on this page" });
    expect(map.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole("listitem").filter((item) => item.parentElement === rows)).toHaveLength(2);
  });

  it("gives the view its heading, focusable from script, for focus to land on as the list opens", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const screen = draw({ headingRef });
    const heading = screen.getByRole("heading", { level: 2 });
    expect(headingRef.current).toBe(heading);
    expect([heading.tabIndex, heading.hasAttribute("data-view-heading")]).toEqual([-1, true]);
    headingRef.current?.focus();
    expect(screen.shadow.activeElement).toBe(heading);
  });

  it("draws the map where the view puts it, the same map in every place", () => {
    const places = (["hidden", "top", "bottom"] as const).map((map) => {
      const screen = draw({ map });
      const card = screen.shadow.querySelector<HTMLElement>("[data-on-this-page]");
      const place = screen.getByRole("toolbar", { name: "Page map" }).parentElement;
      const drawn = [card?.dataset.map, place?.hasAttribute("data-on-this-page-map"), screen.getAllByRole("button", { name: /^Inspect / }).length];
      cleanup();
      return drawn;
    });
    expect(places).toEqual([
      ["hidden", true, 7],
      ["top", true, 7],
      ["bottom", true, 7],
    ]);
  });

  it("keeps the map one Tab stop before the rows, in the Tab order while hidden too", () => {
    const screen = draw({ map: "hidden" });
    const map = screen.getByRole("toolbar", { name: "Page map" });
    const stops = tabStops(screen);
    // One stop in the map, and it comes first: Tab from the start's tiles reaches it, then goes on into the rows.
    expect(stops.filter((stop) => map.contains(stop))).toHaveLength(1);
    expect(map.contains(stops[0] ?? null)).toBe(true);
    expect(stops.slice(1).every((stop) => !map.contains(stop))).toBe(true);
    expect(stops[1]?.closest("[data-on-this-page-rows]")).toBeTruthy();
    // Hidden is see-through and let through, never out of reach: nothing hides it from a keyboard or a screen reader.
    for (let at: Element | null = stops[0] ?? null; at && at !== screen.shadow.host; at = at.parentElement) {
      expect([at.hasAttribute("inert"), at.hasAttribute("hidden"), at.getAttribute("aria-hidden")]).toEqual([false, false, null]);
    }
  });

  it("says where the pointer is: a row, the map, or neither as it leaves them", async () => {
    const user = userEvent.setup({ document });
    const onPresence = vi.fn<(presence: ListPresence) => void>();
    const screen = draw({ map: "top", onPresence });
    const row = screen.getByRole("button", { name: /^Button/ });
    await user.hover(row);
    expect(onPresence).toHaveBeenLastCalledWith({ by: "pointer", at: expect.any(Element) });
    expect(row.contains(onPresence.mock.lastCall?.[0].at as Element)).toBe(true);
    await user.hover(tabStops(screen)[0] as HTMLElement);
    expect(onPresence).toHaveBeenLastCalledWith({ by: "pointer", at: "map" });
    await user.unhover(screen.getByRole("toolbar"));
    expect(onPresence).toHaveBeenLastCalledWith({ by: "pointer", at: null });
  });

  it("says where keyboard focus is: a row, the map as it takes focus, or neither as it leaves them", () => {
    const onPresence = vi.fn<(presence: ListPresence) => void>();
    const screen = draw({ map: "hidden", onPresence });
    const block = tabStops(screen)[0];
    const row = screen.getByRole("button", { name: /^Button/ });
    act(() => block?.focus());
    expect(onPresence).toHaveBeenLastCalledWith({ by: "focus", at: "map" });
    act(() => row.focus());
    expect(onPresence).toHaveBeenLastCalledWith({ by: "focus", at: row });
    act(() => row.blur());
    expect(onPresence).toHaveBeenLastCalledWith({ by: "focus", at: null });
  });

  it("leaves focus a click brings to the pointer: the map waits for the pointer to rest", async () => {
    const user = userEvent.setup({ document });
    const onPresence = vi.fn<(presence: ListPresence) => void>();
    const screen = draw({ map: "hidden", onPresence });
    await user.click(screen.getByRole("button", { name: /^Button/ }));
    expect(onPresence.mock.calls.map(([presence]) => presence.by)).not.toContain("focus");
  });

  it("has no axe violations, the map hidden or shown", async () => {
    expect(await axeViolations(draw({ map: "hidden" }).host)).toEqual([]);
    cleanup();
    expect(await axeViolations(draw({ map: "top" }).host)).toEqual([]);
  });
});

describe("OnThisPage's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    // Focus that lands on the heading by keyboard draws the ground's ring, as the Inspector's
    // heading does: Alt+Shift+L, Show and Back land here, and a heading with no ring looks as if nothing happened.
    expect(CSS).not.toMatch(/h2:focus/);
  });

  it("draws the map out of the list's flow in every place, so the rows never move under the pointer", () => {
    const rules = styleRules(CSS);
    expect(rules.find((rule) => rule.selector === "[data-on-this-page-map]")?.declares.position).toBe("absolute");
    // No place puts it back in the flow, nor out of the Tab order: hidden is a fade and the pointer let through.
    const places = rules.filter((rule) => rule.selector.includes("[data-map="));
    expect(places.map((rule) => rule.selector)).toEqual([
      '[data-on-this-page][data-map="bottom"] > [data-on-this-page-map]',
      '[data-on-this-page][data-map="hidden"] > [data-on-this-page-map]',
    ]);
    for (const rule of places) {
      expect(Object.keys(rule.declares).filter((property) => ["position", "display", "visibility", "height", "margin"].some((p) => property.startsWith(p)))).toEqual([]);
    }
    expect(places[1]?.declares).toMatchObject({ opacity: "0", "pointer-events": "none" });
  });

  it("floats the map on the place's own ground, so the lift's ring inside the edge, dark's, stays in sight", () => {
    const declared = (selector: string) => styleRules(CSS).find((rule) => rule.selector === selector)?.declares;
    expect(JSON.stringify(declared("[data-on-this-page-map]"))).toMatch(/var\(--card\).*var\(--lift-popover\)/);
    // An inset shadow paints under the children: one with a ground would hide it.
    expect(declared("[data-on-this-page] > [data-on-this-page-map] > *")).toEqual({ "background-color": "transparent" });
  });

  it("falls back, where CSS anchor positioning is missing, to the middle itself: over it, never over the header", () => {
    /** What a CSS string declares inside its `@supports not (anchor-name: …)` blocks, by selector. */
    const fallback = (css: string) => {
      const style = document.createElement("style");
      style.textContent = css;
      document.head.append(style);
      const found: Record<string, Record<string, string>> = {};
      for (const rule of [...(style.sheet?.cssRules ?? [])]) {
        // jsdom parses `@supports` but has no `CSSSupportsRule` global: read the rule by its shape.
        const supports = rule as CSSRule & { conditionText?: string; cssRules?: CSSRuleList };
        if (!supports.cssRules || !/^not \(anchor-name: *--[a-z-]+\)$/.test(supports.conditionText ?? "")) continue;
        for (const inner of [...supports.cssRules]) {
          if (!(inner instanceof CSSStyleRule)) continue;
          const declares: Record<string, string> = {};
          for (let i = 0; i < inner.style.length; i++) {
            const property = inner.style[i] as string;
            declares[property] = inner.style.getPropertyValue(property);
          }
          found[inner.selectorText] = declares;
        }
      }
      style.remove();
      return found;
    };
    // The middle is the map's containing block there alone: with anchors, it must not be one, or the map would scroll with it.
    expect(fallback(SHEET_CSS)).toEqual({ "[data-sheet-middle]": { position: "relative" } });
    expect(styleRules(SHEET_CSS).filter((rule) => rule.selector === "[data-sheet-middle]").map((rule) => rule.declares.position)).not.toContain("relative");
    // The map, 8px in from the middle's sides and top, or from its foot, by nothing an older browser drops.
    const map = fallback(CSS);
    expect(map).toEqual({
      "[data-on-this-page-map]": { top: "var(--space-md)", left: "var(--space-md)", right: "var(--space-md)" },
      '[data-on-this-page][data-map="bottom"] > [data-on-this-page-map]': { top: "auto", bottom: "var(--space-md)" },
    });
    expect(JSON.stringify(map)).not.toMatch(/anchor\(/);
  });
});
