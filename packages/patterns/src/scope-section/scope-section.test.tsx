// @vitest-environment jsdom
// ScopeSection, by role, inside a real shadow root (ADR 0003): the scope named as a
// heading, how far it reaches in words, Widen or Narrow, Reset this scope while it can,
// and its Instances folded behind their count, each a Checkbox whose row is the target; at
// the page, a fieldset per call site whose box leaves the whole site out, mixed while some
// of it is out.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MembersView } from "../view.js";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss, forcedColorRules, styleRules } from "../css.fixture.js";
import { MEMBERS, PAGE_MEMBERS, WORDS } from "../samples.js";
import { METER_MAX, ScopeSection } from "./scope-section.js";
import CSS from "./scope-section.css?inline";

afterEach(cleanup);

const SELECTED = MEMBERS.members[2]?.id as string;

/** Each of the meter's dots, by its tone. */
const tones = (meter: HTMLElement) => [...meter.children].map((dot) => dot.getAttribute("data-dot"));

function draw(members: MembersView, hue?: number | null) {
  const calls = { onScope: vi.fn(), onReset: vi.fn(), onToggle: vi.fn(), onHover: vi.fn() };
  const screen = renderInSurface(<ScopeSection members={members} selected={SELECTED} words={WORDS.inspector} hue={hue} {...calls} />);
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

  it("hues the meter by its component's place in the list, 0 among them, and takes none it isn't given", () => {
    for (const [hue, drawn] of [[0, "0"], [4, "4"], [null, null], [undefined, null]] as const) {
      const { screen } = draw(MEMBERS, hue);
      expect(screen.shadow.querySelector("[data-scope-meter]")?.getAttribute("data-hue")).toBe(drawn);
      cleanup();
    }
  });

  it("draws no meter past a dozen: the words alone say it", () => {
    const { screen } = draw({ ...MEMBERS, reach: { ...MEMBERS.reach, page: METER_MAX + 1 } });
    expect(screen.shadow.querySelector("[data-scope-meter]")).toBeNull();
  });

  it("widens and resets through its callbacks", async () => {
    const user = userEvent.setup({ document });
    const { screen, onScope, onReset } = draw(MEMBERS);
    const widen = screen.getByRole("button", { name: "Widen to All on page · 7" });
    await user.click(widen);
    expect(onScope).toHaveBeenCalledWith("page");
    await user.click(screen.getByRole("button", { name: "Reset this scope" }));
    expect(onReset).toHaveBeenCalledWith(MEMBERS.reset.target);
  });

  it("opens on its own while one is left out, each Instance a checkbox by its name, the picked one tagged", async () => {
    const user = userEvent.setup({ document });
    const { screen, onToggle, onHover } = draw(MEMBERS);
    const count = screen.getByRole("button", { name: "4 Instances" });
    expect(count.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(WORDS.inspector.untick)).toBeTruthy();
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

  it("takes a click anywhere on a row's words, as its box would", async () => {
    const user = userEvent.setup({ document });
    const { screen, onToggle } = draw(MEMBERS);
    await user.click(screen.getByText("Remove Ana"));
    expect(onToggle).toHaveBeenCalledWith("exclude", ["ana"]);
    await user.click(screen.getByText(WORDS.inspector.picked));
    expect(onToggle).toHaveBeenLastCalledWith("exclude", [SELECTED]);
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

  it("groups the page's Instances by call site, one box leaving the whole site out, and lists the server's apart", async () => {
    const user = userEvent.setup({ document });
    const { screen, onToggle, onHover } = draw(PAGE_MEMBERS);
    expect(screen.getByRole("button", { name: "Narrow to All in MemberRowMenu · 4" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reset this scope" })).toBeTruthy();
    // Dani is left out, so the list is open.
    expect(screen.getByRole("button", { name: "6 Instances" }).getAttribute("aria-expanded")).toBe("true");
    const sites = screen.getAllByRole("group");
    expect(sites.map((site) => site.querySelector("legend")?.textContent)).toEqual(["member-row-menu.tsx:37 · 4", "invite-form.tsx:12 · 2"]);
    const invite = screen.getByRole("checkbox", { name: "invite-form.tsx:12 · 2" });
    expect(invite.getAttribute("aria-checked")).toBe("true");
    await user.click(invite);
    expect(onToggle).toHaveBeenCalledWith("exclude", ["eva", "fia"]);
    await user.hover(screen.getByText("invite-form.tsx:12"));
    expect(onHover).toHaveBeenLastCalledWith(["eva", "fia"]);
    expect(screen.getByRole("list", { name: "Server-rendered" }).textContent).toBe("Footer Button" + "On the server");
    expect(screen.getAllByRole("list").map((list) => list.getAttribute("role"))).toEqual(["list", "list", "list"]);
  });

  it("marks a call site with some Instances left out as mixed, and its box brings them back", async () => {
    const user = userEvent.setup({ document });
    const { screen, onToggle, onHover } = draw(PAGE_MEMBERS);
    const menu = screen.getByRole("checkbox", { name: "member-row-menu.tsx:37 · 4" });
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

  it("passes axe, folded and open, at a call site and at the page", async () => {
    const calls = { onScope: () => {}, onReset: () => {}, onToggle: () => {}, onHover: () => {} };
    const screen = renderInSurface(
      <>
        <ScopeSection members={MEMBERS} selected={SELECTED} words={WORDS.inspector} {...calls} />
        <ScopeSection members={PAGE_MEMBERS} selected={SELECTED} words={WORDS.inspector} {...calls} />
      </>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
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

  it("draws a left-out Instance in GrayText under forced colours, its name or its id", () => {
    const { screen } = draw({ ...MEMBERS, outUnmounted: [{ id: "gone", tag: { kind: "left-out-unmounted", text: "Left out, not mounted" } }] });
    const forced = forcedColorRules(CSS);
    expect(forced.map((rule) => rule.selector)).toEqual(["[data-scope-who][data-out], [data-scope-out]"]);
    expect(forced[0]?.declares.color?.toLowerCase()).toBe("graytext");
    expect([...screen.shadow.querySelectorAll(forced[0]?.selector ?? "")].map((part) => part.textContent)).toEqual(["Remove Dani", "gone"]);
  });
});
