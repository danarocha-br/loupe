// @vitest-environment jsdom
// GroupRow, by role, inside a real shadow root (ADR 0003): a component's row is a list item
// whose button names it, counts it and says what is exceptional; it opens to its call
// sites' cards and its unmounted Instances, and points, picks and opens through its callbacks.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GroupItem } from "../view.js";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss, styleRules } from "../css.fixture.js";
import { BUTTON_GROUP, MENU_ITEM_GROUP, NOT_GENERATED_GROUP, WORDS } from "../samples.js";
import { GroupRow } from "./group-row.js";
import CSS from "./group-row.css?inline";

afterEach(cleanup);

function draw(group: GroupItem, lit = false) {
  const calls = { onPoint: vi.fn(), onSite: vi.fn(), onInstance: vi.fn(), onHover: vi.fn() };
  const screen = renderInSurface(
    <ul role="list" aria-label="Components on this page">
      <GroupRow group={group} lit={lit} words={WORDS.inspector} {...calls} />
    </ul>,
  );
  const row = screen.getByRole("listitem");
  const trigger = screen.getByRole("button", { expanded: false });
  return { screen, row, trigger, ...calls };
}

describe("GroupRow", () => {
  it("names its component, counts it, and says only what is exceptional, in its component's hue", () => {
    const { row, trigger } = draw(BUTTON_GROUP);
    expect(trigger.textContent).toBe("Button ×6" + "1 Instance changed");
    expect(row.getAttribute("data-hue")).toBe("0");
    expect(row.querySelector("[data-swatch]")?.getAttribute("aria-hidden")).toBe("true");
    expect(row.querySelector("[data-group-bar] i")?.getAttribute("style")).toBe("width: 100%;");
    expect(row.querySelector("[data-group-bar]")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("breaks a long name between its words, and marks an inspect-only component with the eye, its name and its reason", () => {
    const { screen, row, trigger } = draw(MENU_ITEM_GROUP);
    expect(row.querySelector("[data-group-name]")?.querySelectorAll("wbr")).toHaveLength(2);
    expect(row.hasAttribute("data-inspect-only")).toBe(true);
    expect(row.querySelector("[data-group-name] [data-icon]")?.getAttribute("aria-hidden")).toBe("true");
    // The grey and the eye are the look alone: the trigger's name says it in words, after the component's.
    // jsdom names each `<wbr>` a space, where Chromium names it nothing.
    const name = new RegExp(`^Drop ?down ?Menu ?Item ${WORDS.list.onPage.inspectOnly} ×1 Not generated yet `);
    expect(screen.getByRole("button", { name })).toBe(trigger);
    expect(trigger.getAttribute("title")).toBe("npx loupe generate");
    expect(trigger.textContent).toBe("DropdownMenuItem inspect only ×1" + "Not generated yet" + "Source changed" + "1 not mounted");
  });

  it("says Not generated yet as a note, with no status chip, and keeps the command as its tooltip", () => {
    const { row, trigger } = draw(NOT_GENERATED_GROUP);
    const notes = [...row.querySelectorAll("[data-note]")].map((note) => [note.getAttribute("data-note"), note.textContent]);
    expect(notes).toEqual([
      ["not-generated", "Not generated yet"],
      ["stale", "Source changed"],
    ]);
    // A status chip is a Tag with a mark: the row has none, and no dot before a note.
    expect(row.querySelector("[data-tag-icon]")).toBeNull();
    expect(row.querySelector("[data-note] [data-dot]")).toBeNull();
    expect(trigger.getAttribute("title")).toBe("npx loupe generate");
  });

  it("says nothing of inspect only while an Override can reach it", () => {
    const { screen, row, trigger } = draw(BUTTON_GROUP);
    expect(row.hasAttribute("data-inspect-only")).toBe(false);
    expect(screen.getByRole("button", { name: "Button ×6 1 Instance changed" })).toBe(trigger);
    expect(trigger.hasAttribute("title")).toBe(false);
  });

  it("takes the hover wash while its component is lit from the map", () => {
    expect(draw(BUTTON_GROUP, true).row.hasAttribute("data-lit")).toBe(true);
    cleanup();
    expect(draw(BUTTON_GROUP).row.hasAttribute("data-lit")).toBe(false);
  });

  it("points at its component from the pointer and from focus", async () => {
    const user = userEvent.setup({ document });
    const { trigger, onPoint } = draw(BUTTON_GROUP);
    await user.hover(trigger);
    expect(onPoint).toHaveBeenLastCalledWith(BUTTON_GROUP);
    await user.unhover(trigger);
    expect(onPoint).toHaveBeenLastCalledWith(null);
    trigger.focus();
    expect(onPoint).toHaveBeenLastCalledWith(BUTTON_GROUP);
  });

  it("opens to its call sites, each a card that picks them, and a dot that picks one", async () => {
    const user = userEvent.setup({ document });
    const { screen, trigger, onSite, onInstance } = draw(BUTTON_GROUP);
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("2 call sites · pick one to inspect")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /^Inspect invite-form\.tsx:12: / }));
    expect(onSite).toHaveBeenCalledWith(BUTTON_GROUP.sites[1]);
    await user.click(screen.getByRole("button", { name: "Inspect Actions for Dani Reis" }));
    expect(onInstance).toHaveBeenCalledWith("dani");
  });

  it("lists an Instance that holds an Override but isn't mounted, with its numbers, its tags and what it holds", async () => {
    const user = userEvent.setup({ document });
    const { screen, trigger, onInstance } = draw(MENU_ITEM_GROUP);
    await user.click(trigger);
    const gone = screen.getByRole("button", { name: /member-row-menu\.tsx:42#m1/ });
    expect(gone.textContent).toBe("2" + "member-row-menu.tsx:42#m1" + "No Instance mounted");
    expect(screen.getByRole("img", { name: "Change 2" })).toBeTruthy();
    expect(screen.getByTestId("held-values").textContent).toBe('children "Remover" · Current "Remove" (last seen)');
    expect(screen.getAllByRole("list").map((list) => list.getAttribute("role"))).toEqual(["list", "list", "list"]);
    await user.click(gone);
    expect(onInstance).toHaveBeenCalledWith("item-2");
  });

  it("passes axe, closed and open", async () => {
    const user = userEvent.setup({ document });
    const calls = { onPoint: () => {}, onSite: () => {}, onInstance: () => {}, onHover: () => {} };
    const screen = renderInSurface(
      <ul role="list" aria-label="Components on this page">
        <GroupRow group={BUTTON_GROUP} lit={false} words={WORDS.inspector} {...calls} />
        <GroupRow group={MENU_ITEM_GROUP} lit words={WORDS.inspector} {...calls} />
        <GroupRow group={NOT_GENERATED_GROUP} lit={false} words={WORDS.inspector} {...calls} />
      </ul>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
    for (const trigger of screen.getAllByRole("button", { expanded: false })) await user.click(trigger);
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("GroupRow's CSS", () => {
  it("gives the bar and the count a line of their own in a row too narrow for the name beside them", () => {
    // jsdom lays nothing out and asks no container its width: the rules are read as written.
    expect(CSS).toMatch(/\[data-group-row\] \{[^}]*container: group-row \/ inline-size/);
    const narrow = CSS.match(/@container group-row \(max-width: 15em\) \{\n([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(narrow).toContain('grid-template-areas: "mark name name name" ". bar n ." ". sub sub sub"');
    expect(narrow).toContain('grid-template-areas: "mark name name name go" ". bar n . ." ". sub sub sub sub"');
  });

  it("draws amber on the changed Instances' note alone", () => {
    // Amber means changed: "Not generated yet" and "Source changed" are why a prop can't be set, drawn neutral.
    const amber = styleRules(CSS).filter((rule) => /changed|warn/.test(rule.declares.color ?? ""));
    expect(amber.map((rule) => rule.selector)).toEqual(['[data-note="overrides"]']);
  });

  it("draws a focused row as a button's focus inside it, lit or not: the ring 4px in, its halo out to the edge, the wash only under the pointer", () => {
    const rules = styleRules(CSS);
    const of = (selector: string) => rules.find((rule) => rule.selector === selector)?.declares;
    const halo = "inset 0 0 0 4px var(--focus-halo)";
    expect(of("[data-group-row] [data-collapsible-trigger]:focus-visible")).toMatchObject({ "outline-offset": "-5px", "box-shadow": halo });
    expect(of("[data-group-row][data-lit] [data-collapsible-trigger]:focus-visible")).toMatchObject({ background: "transparent", "box-shadow": halo });
    // Under the pointer the wash fills inside the ring alone, the card's ground under the halo, as a button's fill.
    expect(of("[data-group-row] [data-collapsible-trigger]:focus-visible:hover")).toMatchObject({ "box-shadow": `${halo}, inset 0 0 0 4px var(--card)` });
    // The lit rule weighs as much as the plain focus rule and comes later: the lit focus rule outweighs it.
    const at = (selector: string) => rules.findIndex((rule) => rule.selector === selector);
    expect(at("[data-group-row][data-lit] [data-collapsible-trigger]:focus-visible")).toBeGreaterThan(at("[data-group-row][data-lit] [data-collapsible-trigger]"));
  });

  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
  });
});
