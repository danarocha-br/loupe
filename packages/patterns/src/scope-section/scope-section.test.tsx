// @vitest-environment jsdom
// ScopeSection, by role, inside a real shadow root (ADR 0003): the scope named as a
// heading, how far it reaches in words, Widen or Narrow, and its Instances folded behind
// their count. At a call site they are "Instances" with how many are picked, each a
// Checkbox whose 32px row is the target, the hint at their foot; at the page, a fieldset per
// call site whose box, at the right, leaves the whole site out, mixed while some of it is
// out, its Instances as Toggle chips that press in or out, and no hint. ScopeReset, Reset this scope, is a row
// at the card's foot while the scope holds a record.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MembersView } from "../view.js";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss, forcedColorRules, styleRules } from "../css.fixture.js";
import { MEMBERS, PAGE_MEMBERS, WORDS } from "../samples.js";
import { METER_MAX, ScopeReset, ScopeSection } from "./scope-section.js";
import CSS from "./scope-section.css?inline";

afterEach(cleanup);

const SELECTED = MEMBERS.members[2]?.id as string;

/** Each of the meter's dots, by its tone. */
const tones = (meter: HTMLElement) => [...meter.children].map((dot) => dot.getAttribute("data-dot"));

function draw(members: MembersView) {
  const calls = { onScope: vi.fn(), onToggle: vi.fn(), onHover: vi.fn() };
  const screen = renderInSurface(<ScopeSection members={members} selected={SELECTED} words={WORDS.inspector} {...calls} />);
  return { screen, ...calls };
}

describe("ScopeSection", () => {
  it("names its scope as a heading and says how far it reaches, a dot for each Instance on the page", () => {
    const { screen } = draw(MEMBERS);
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("All in MemberRowMenu");
    expect(screen.getByText("3 of 4").tagName).toBe("B");
    expect(screen.getByText(/^Reaches/).textContent).toBe("Reaches 3 of 4 · 3 more on this page");
    const meter = screen.shadow.querySelector("[data-scope-meter]") as HTMLElement;
    expect(meter.getAttribute("aria-hidden")).toBe("true");
    // Three reached, one left out, three more on the page beyond the scope.
    expect(tones(meter)).toEqual(["current", "current", "current", "current-ring", "off", "off", "off"]);
  });

  it("dashes the dot of an Instance rendered on the server: counted, never changed", () => {
    const { screen } = draw(PAGE_MEMBERS);
    // Five reached, one left out, one on the server.
    const meter = screen.shadow.querySelector("[data-scope-meter]") as HTMLElement;
    expect(tones(meter)).toEqual(["current", "current", "current", "current", "current", "current-ring", "dashed"]);
  });

  it("says how many are on the server after the count, at the page only", () => {
    expect(draw(PAGE_MEMBERS).screen.getByText(/^Reaches/).textContent).toBe("Reaches 5 of 6 · +1 on the server");
    cleanup();
    const both = { ...PAGE_MEMBERS, reach: { ...PAGE_MEMBERS.reach, moreText: "2 more on this page" } };
    expect(draw(both).screen.getByText(/^Reaches/).textContent).toBe("Reaches 5 of 6 · 2 more on this page · +1 on the server");
    cleanup();
    expect(draw(MEMBERS).screen.getByText(/^Reaches/).textContent).not.toContain("server");
  });

  it("hues the meter by the view's hue, 0 among them, and takes none it isn't given", () => {
    for (const [hue, drawn] of [[0, "0"], [4, "4"], [null, null]] as const) {
      const { screen } = draw({ ...MEMBERS, hue });
      expect(screen.shadow.querySelector("[data-scope-meter]")?.getAttribute("data-hue")).toBe(drawn);
      cleanup();
    }
  });

  it("draws no meter past a dozen: the words alone say it", () => {
    const { screen } = draw({ ...MEMBERS, reach: { ...MEMBERS.reach, page: METER_MAX + 1 } });
    expect(screen.shadow.querySelector("[data-scope-meter]")).toBeNull();
  });

  it("widens through its callback, and leaves Reset this scope to the card's foot", async () => {
    const user = userEvent.setup({ document });
    const { screen, onScope } = draw(MEMBERS);
    const widen = screen.getByRole("button", { name: "Widen to All on page · 7" });
    // A scope's name can be long: Button wraps its words.
    expect(widen.hasAttribute("data-wrap")).toBe(true);
    await user.click(widen);
    expect(onScope).toHaveBeenCalledWith("page");
    expect(screen.queryByRole("button", { name: /Reset this scope/ })).toBeNull();
  });

  it("opens on its own while one is left out: Instances, how many are picked, a checkbox each by its name, the hint at the foot", async () => {
    const user = userEvent.setup({ document });
    const { screen, onToggle, onHover } = draw(MEMBERS);
    const count = screen.getByRole("button", { name: "4 Instances" });
    expect(count.getAttribute("aria-expanded")).toBe("true");
    const heading = screen.getByRole("heading", { level: 4 });
    expect(heading.textContent).toBe(WORDS.inspector.instances);
    expect(screen.getByText(MEMBERS.pickedText).getAttribute("data-meta")).toBe("mono");
    // The hint follows the rows, at the foot.
    const list = screen.shadow.querySelector("[data-scope-list]") as HTMLElement;
    expect(list.nextElementSibling?.textContent).toBe(WORDS.inspector.untick);
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes.map((box) => box.getAttribute("aria-checked"))).toEqual(["true", "true", "true", "false"]);
    expect(screen.getByRole("checkbox", { name: "Remove Caio picked" })).toBeTruthy();
    // "picked" is a faint mono word beside the name, not a tag.
    expect(screen.getByText(WORDS.inspector.picked).getAttribute("data-meta")).toBe("mono");
    const dani = screen.getByRole("checkbox", { name: "Remove Dani Left out" });
    await user.click(dani);
    expect(onToggle).toHaveBeenCalledWith("include", ["dani"]);
    await user.hover(dani.closest("li") as HTMLElement);
    expect(onHover).toHaveBeenLastCalledWith(["dani"]);
  });

  it("takes a click anywhere on a row, as its box would: the row is the Checkbox, padded to 32px", async () => {
    const user = userEvent.setup({ document });
    const { screen, onToggle } = draw(MEMBERS);
    await user.click(screen.getByText("Remove Ana"));
    expect(onToggle).toHaveBeenCalledWith("exclude", ["ana"]);
    await user.click(screen.getByText(WORDS.inspector.picked));
    expect(onToggle).toHaveBeenLastCalledWith("exclude", [SELECTED]);
    // The whole li is the Checkbox's label: nothing else in it to miss.
    const row = screen.getByText("Remove Ana").closest("li") as HTMLElement;
    expect([...row.children].map((part) => part.hasAttribute("data-checkbox"))).toEqual([true]);
  });

  it("disables every box while the scope is suspended", () => {
    const { screen } = draw({ ...MEMBERS, suspended: true });
    expect(screen.getAllByRole("checkbox").every((box) => box.hasAttribute("disabled"))).toBe(true);
  });

  it("stays folded while every Instance is in, and opens from its count", async () => {
    const user = userEvent.setup({ document });
    const all = { ...MEMBERS, members: MEMBERS.members.map((member) => ({ ...member, out: false, tag: null })) };
    const { screen } = draw(all);
    const count = screen.getByRole("button", { name: "4 Instances" });
    expect(count.getAttribute("aria-expanded")).toBe("false");
    await user.click(count);
    expect(count.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("checkbox")).toHaveLength(4);
  });

  it("groups the page's Instances by call site, its box at the right leaving the whole site out, and lists the server's apart", async () => {
    const user = userEvent.setup({ document });
    const { screen, onToggle, onHover } = draw(PAGE_MEMBERS);
    expect(screen.getByRole("button", { name: "Narrow to All in MemberRowMenu · 4" })).toBeTruthy();
    // Dani is left out, so the list is open.
    expect(screen.getByRole("button", { name: "6 Instances" }).getAttribute("aria-expanded")).toBe("true");
    const sites = screen.getAllByRole("group");
    expect(sites.map((site) => site.querySelector("legend")?.textContent)).toEqual(["member-row-menu.tsx:37\u00a0·\u00a04", "invite-form.tsx:12\u00a0·\u00a02"]);
    const invite = screen.getByRole("checkbox", { name: /^invite-form\.tsx:12\s·\s2$/ });
    expect(invite.getAttribute("aria-checked")).toBe("true");
    // The box stands after its words.
    const words = screen.getByText("invite-form.tsx:12").closest("[data-checkbox-text]") as Node;
    expect(invite.compareDocumentPosition(words) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    await user.click(invite);
    expect(onToggle).toHaveBeenCalledWith("exclude", ["eva", "fia"]);
    await user.hover(screen.getByText("invite-form.tsx:12"));
    expect(onHover).toHaveBeenLastCalledWith(["eva", "fia"]);
    const server = screen.getByRole("list", { name: "Server-rendered" });
    expect(server.textContent).toBe("Footer Button On the server");
    // No hint at the page: the server's row follows the last call site.
    expect(screen.queryByText(WORDS.inspector.untick)).toBeNull();
    expect(server.previousElementSibling).toBe(sites.at(-1));
  });

  it("draws the page's Instances as chips that press in or out, one by one", async () => {
    const user = userEvent.setup({ document });
    const { screen, onToggle, onHover } = draw(PAGE_MEMBERS);
    expect(screen.queryAllByRole("checkbox", { name: /^Remove|^Invite|^Cancel/ })).toEqual([]);
    expect(screen.getAllByRole("button", { pressed: true }).map((chip) => chip.textContent)).toEqual(["Remove Ana", "Remove Bia", "Remove Caio", "Invite", "Cancel"]);
    expect(screen.getAllByRole("button", { pressed: false }).map((chip) => chip.textContent)).toEqual(["Remove Dani"]);
    // An Instance's name can be long: Toggle wraps its words, and the chip lays out none of it.
    expect([...screen.getAllByRole("button", { pressed: true }), ...screen.getAllByRole("button", { pressed: false })].every((each) => each.hasAttribute("data-wrap"))).toBe(true);
    const chip = styleRules(CSS).find((rule) => rule.selector === "[data-scope-chip]")?.declares ?? {};
    expect(Object.keys(chip).filter((property) => /height|white-space|overflow-wrap|text-align|padding|align-items/.test(property))).toEqual([]);
    // Its edge is Button's `--button-edge`, so a one-line chip pads inside it and stays 28px.
    expect([chip["--button-edge"], chip["border-style"], chip["border-color"]]).toEqual(["1px", "solid", "var(--hairline)"]);
    expect(Object.keys(chip).filter((property) => property.startsWith("border"))).toEqual(["border-style", "border-color"]);
    const dani = screen.getByRole("button", { name: "Remove Dani", pressed: false });
    await user.click(dani);
    expect(onToggle).toHaveBeenCalledWith("include", ["dani"]);
    await user.click(screen.getByRole("button", { name: "Invite", pressed: true }));
    expect(onToggle).toHaveBeenLastCalledWith("exclude", ["eva"]);
    await user.hover(dani);
    expect(onHover).toHaveBeenLastCalledWith(["dani"]);
    // The Instance in hand is heavier, and current for a screen reader; no other chip is.
    const caio = screen.getByRole("button", { name: "Remove Caio", current: true });
    expect(caio.hasAttribute("data-picked")).toBe(true);
    expect(screen.getAllByRole("button", { current: true })).toEqual([caio]);
  });

  it("disables every chip while the page's scope is suspended", () => {
    const { screen } = draw({ ...PAGE_MEMBERS, suspended: true });
    const chips = [...screen.getAllByRole("button", { pressed: true }), ...screen.getAllByRole("button", { pressed: false })];
    expect(chips).toHaveLength(6);
    expect(chips.every((chip) => (chip as HTMLButtonElement).disabled)).toBe(true);
  });

  it("marks a call site with some Instances left out as mixed, and its box brings them back", async () => {
    const user = userEvent.setup({ document });
    const { screen, onToggle, onHover } = draw(PAGE_MEMBERS);
    const menu = screen.getByRole("checkbox", { name: /^member-row-menu\.tsx:37\s·\s4$/ });
    expect(menu.getAttribute("aria-checked")).toBe("mixed");
    // The row's words are the target, as the box is.
    await user.click(screen.getByText("member-row-menu.tsx:37"));
    expect(onToggle).toHaveBeenCalledWith("include", ["dani"]);
    // Focus on the site's box outlines its Instances; leaving clears them.
    menu.focus();
    expect(onHover).toHaveBeenLastCalledWith(MEMBERS.members.map((one) => one.id));
    menu.blur();
    expect(onHover).toHaveBeenLastCalledWith([]);
  });

  it("passes axe, folded and open, at a call site and at the page, with Reset this scope", async () => {
    const calls = { onScope: () => {}, onToggle: () => {}, onHover: () => {} };
    const screen = renderInSurface(
      <>
        <ScopeSection members={MEMBERS} selected={SELECTED} words={WORDS.inspector} {...calls} />
        <ScopeReset reset={MEMBERS.reset} words={WORDS.inspector} onReset={() => {}} />
        <ScopeSection members={PAGE_MEMBERS} selected={SELECTED} words={WORDS.inspector} {...calls} />
      </>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("ScopeReset", () => {
  it("is a row that resets the scope's record, saying what it holds, and nothing while it holds none", async () => {
    const user = userEvent.setup({ document });
    const onReset = vi.fn();
    const screen = renderInSurface(<ScopeReset reset={MEMBERS.reset} words={WORDS.inspector} onReset={onReset} />);
    const reset = screen.getByRole("button", { name: "Reset this scope 1 change · 3 Instances" });
    expect(reset.querySelector("[data-scope-reset-glyph]")?.getAttribute("aria-hidden")).toBe("true");
    await user.click(reset);
    expect(onReset).toHaveBeenCalledWith(MEMBERS.reset.target);
    cleanup();
    // A record that only leaves Instances out says how many.
    const page = renderInSurface(<ScopeReset reset={PAGE_MEMBERS.reset} words={WORDS.inspector} onReset={onReset} />);
    expect(page.getByRole("button", { name: "Reset this scope 1 left out" })).toBeTruthy();
    cleanup();
    const none = renderInSurface(<ScopeReset reset={{ ...MEMBERS.reset, enabled: false }} words={WORDS.inspector} onReset={onReset} />);
    expect(none.queryByRole("button")).toBeNull();
  });
});

describe("ScopeSection's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
  });

  it("colours the meter's dots by the component's hue, and in ink without one", () => {
    const declares = styleRules(CSS).find((rule) => rule.selector === "[data-scope-meter]")?.declares;
    expect(declares?.color).toBe("var(--hue, var(--ink))");
  });

  it("makes a member's whole 32px row its Checkbox: it fills the row and pads to 32px round its first line", () => {
    const declares = styleRules(CSS).find((rule) => rule.selector === "[data-scope-list] [data-checkbox]")?.declares;
    expect(declares?.flex).toBe("1");
    expect(declares?.["min-height"]).toBe("32px");
    expect(declares?.["padding-block"]).toBe("max(0px, calc((32px - 1lh) / 2))");
  });

  it("draws a left-out Instance in GrayText under forced colours, its name, its id or its chip, and keeps a chip's edge", () => {
    const { screen } = draw({ ...MEMBERS, outUnmounted: [{ id: "gone", tag: { kind: "left-out-unmounted", text: "Left out, not mounted" } }] });
    const forced = forcedColorRules(CSS);
    expect(forced.map((rule) => rule.selector)).toEqual(["[data-scope-who][data-out], [data-scope-out], [data-scope-chip][data-out]", "[data-scope-chip]"]);
    expect(forced[0]?.declares.color?.toLowerCase()).toBe("graytext");
    expect(forced[1]?.declares["border-color"]).toBe("ButtonText");
    expect([...screen.shadow.querySelectorAll("[data-scope-who][data-out], [data-scope-out]")].map((part) => part.textContent)).toEqual(["Remove Dani", "gone"]);
  });
});
