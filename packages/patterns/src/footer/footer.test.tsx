// @vitest-environment jsdom
// PanelFooter, by role, inside a real shadow root (ADR 0003): one row of light or dark, ↺
// (Reset all), the count seen as it is said, and Copy Proposal in its slot; and its bar slot
// over it: the undo bar after a reset, and the copied toast above it.

import { userEvent } from "@testing-library/user-event";
import { act, createRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss, styleRules } from "../css.fixture.js";
import { COPIED_TITLE, FOOTER, FOOTER_EMPTY, UNDO_OFFER, WORDS } from "../samples.js";
import { CopyToast } from "../copy-flow/copy-flow.js";
import { PanelFooter, type PanelFooterProps } from "./footer.js";
import CSS from "./footer.css?inline";

afterEach(cleanup);

function draw(props: Partial<PanelFooterProps> = {}) {
  const calls = { onResetAll: vi.fn(), onConfirm: vi.fn(), onUndo: vi.fn(), onTheme: vi.fn() };
  const screen = renderInSurface(
    <PanelFooter footer={FOOTER} words={WORDS.footer} undo={null} theme="light" copy={<button type="button">Copy Proposal</button>} {...calls} {...props} />,
  );
  return { screen, ...calls };
}

describe("PanelFooter", () => {
  it("draws its count in its two parts, the words it says, and nothing hidden", () => {
    const { screen } = draw();
    expect(screen.getByRole("contentinfo")).toBeTruthy();
    const count = screen.shadow.querySelector("[data-footer-count]") as HTMLElement;
    // Seen and heard alike: the parts read as the phrase the view says.
    expect(count.textContent).toBe(FOOTER.countText);
    expect(screen.getByText(FOOTER.count.changes).hasAttribute("data-footer-changes")).toBe(true);
    const heldOpen = screen.shadow.querySelector("[data-footer-held-open]");
    expect(heldOpen?.querySelector("[data-footer-separator]")?.textContent).toBe(WORDS.footer.countSeparator);
    expect(heldOpen?.querySelector("[data-footer-held-open-words]")?.textContent).toBe(FOOTER.count.heldOpen);
    // No hidden copy of it, and nothing of it hidden.
    expect(count.closest("[aria-hidden]")).toBeNull();
    expect(count.querySelector(".sr-only, [aria-hidden], [aria-label]")).toBeNull();
    expect(count.hasAttribute("aria-label")).toBe(false);
    // The footer's only hidden words name its glyph buttons.
    const hidden = [...screen.shadow.querySelectorAll("[data-footer] .sr-only")];
    expect(hidden.every((words) => words.closest("[data-footer-theme], [data-footer-reset]"))).toBe(true);
    cleanup();
    const empty = draw({ footer: FOOTER_EMPTY }).screen;
    expect(empty.shadow.querySelector("[data-footer-count]")?.textContent).toBe("No changes");
    expect(empty.shadow.querySelector("[data-footer-held-open]")).toBeNull();
  });

  it("asks before Reset all from ↺, named Reset all, and hides ↺ with nothing to reset", async () => {
    const user = userEvent.setup({ document });
    const { screen, onResetAll } = draw();
    const reset = screen.getByRole("button", { name: "Reset all", description: WORDS.footer.resetAllTitle });
    expect(reset.getAttribute("title")).toBe("Reset all…");
    expect(reset.getAttribute("data-look")).toBe("tool");
    await user.click(reset);
    expect(onResetAll).toHaveBeenCalledTimes(1);
    cleanup();
    const empty = draw({ footer: FOOTER_EMPTY }).screen;
    expect(empty.queryByRole("button", { name: "Reset all" })).toBeNull();
  });

  it("offers Undo on a bar over the card, beside what a reset dropped, and draws no bar without an offer", async () => {
    const user = userEvent.setup({ document });
    const { screen, onUndo } = draw({ undo: UNDO_OFFER });
    const undo = screen.getByRole("button", { name: "Undo" });
    const bar = undo.closest("[data-footer-undo]") as HTMLElement;
    // On Bar: a tick hidden from a screen reader, the offer's words, a round Undo.
    expect(bar.hasAttribute("data-bar")).toBe(true);
    expect(bar.querySelector("[data-bar-lead]")?.getAttribute("aria-hidden")).toBe("true");
    expect(bar.querySelector("[data-bar-title]")?.textContent).toBe(UNDO_OFFER);
    expect([undo.getAttribute("data-look"), undo.getAttribute("data-size"), undo.hasAttribute("data-round")]).toEqual(["secondary", "lg", true]);
    // No live role of its own: the view's announcer says the offer.
    expect(bar.closest("[role], [aria-live]")).toBeNull();
    expect(bar.querySelector("[role], [aria-live]")).toBeNull();
    // Above the card, never in it: the footer stays whole.
    const card = screen.shadow.querySelector("[data-footer]") as HTMLElement;
    expect(card.contains(bar)).toBe(false);
    expect(bar.parentElement?.hasAttribute("data-footer-slot")).toBe(true);
    expect(bar.parentElement?.nextElementSibling).toBe(card);
    await user.click(undo);
    expect(onUndo).toHaveBeenCalledTimes(1);
    screen.rerender(<PanelFooter footer={FOOTER} words={WORDS.footer} undo={null} theme="light" copy={null} onResetAll={() => {}} onConfirm={() => {}} onUndo={() => {}} onTheme={() => {}} />);
    expect(screen.shadow.querySelector("[data-footer-undo]")).toBeNull();
    expect(screen.shadow.querySelector("[data-footer-slot]")?.childElementCount).toBe(0);
  });

  it("stacks the copied toast above the undo bar in the slot, never over it or the card", () => {
    const { screen } = draw({ undo: UNDO_OFFER, toast: <CopyToast title={COPIED_TITLE} words={WORDS.copy} /> });
    const slot = screen.shadow.querySelector("[data-footer-slot]") as HTMLElement;
    expect([...slot.children].map((bar) => (bar.hasAttribute("data-copy-toast") ? "toast" : bar.hasAttribute("data-footer-undo") ? "undo" : "?"))).toEqual(["toast", "undo"]);
    // Both in the sheet's flow, so neither stands over the middle or the card; empty, it takes no room. Only a
    // leaving undo bar leaves the flow, so its room closes as it fades.
    const slotRules = styleRules(CSS).filter((rule) => rule.selector.startsWith("[data-footer-slot]"));
    expect(slotRules.find((rule) => rule.selector === "[data-footer-slot]")?.declares).toMatchObject({ flex: "none", position: "relative" });
    // Its bars stay in its flow: relative, to stand over a leaving bar, at most.
    expect(slotRules.filter((rule) => rule.selector !== "[data-footer-slot]").every((rule) => [undefined, "relative"].includes(rule.declares.position))).toBe(true);
    // Empty, it is drawn only while its room closes on the last bar to go.
    expect(slotRules.find((rule) => rule.selector === "[data-footer-slot]:empty:not([data-moving])")?.declares.display).toBe("none");
    const outOfFlow = styleRules(CSS).filter((rule) => rule.declares.position === "absolute" || rule.declares.position === "fixed");
    expect(outOfFlow.map((rule) => rule.selector)).toEqual(["[data-footer-undo][data-leaving]", "[data-reset-mark]"]);
  });

  it("presses the theme in dark, its tooltip naming the other", async () => {
    const user = userEvent.setup({ document });
    const { screen, onTheme } = draw();
    const theme = screen.getByRole("button", { name: "Dark theme" });
    expect(theme.getAttribute("aria-pressed")).toBe("false");
    expect(theme.getAttribute("title")).toBe(WORDS.footer.theme.toDark);
    await user.click(theme);
    expect(onTheme).toHaveBeenCalledTimes(1);
    cleanup();
    const dark = draw({ theme: "dark" }).screen.getByRole("button", { name: "Dark theme" });
    expect(dark.getAttribute("aria-pressed")).toBe("true");
    expect(dark.getAttribute("title")).toBe(WORDS.footer.theme.toLight);
  });

  it("draws one row, the theme, ↺, the count, then Copy Proposal, and Tabs through them in that order", () => {
    const { screen } = draw();
    const row = screen.shadow.querySelector("[data-footer-row]");
    expect([...(row?.children ?? [])].map((part) => part.textContent)).toEqual(["Dark theme", "Reset all", FOOTER.countText, "Copy Proposal"]);
    // Tab follows the document here: no stop is taken out of it or moved ahead.
    const stops = screen.getAllByRole("button").filter((button) => button.tabIndex === 0 && !(button as HTMLButtonElement).disabled);
    expect(stops.map((button) => button.textContent)).toEqual(["Dark theme", "Reset all", "Copy Proposal"]);
    expect(screen.shadow.querySelector("[tabindex]:not([tabindex='0']):not([tabindex='-1'])")).toBeNull();
  });

  it("has no axe violations, with changes, an offer and the toast, and with nothing", async () => {
    const { screen } = draw({ undo: UNDO_OFFER, toast: <CopyToast title={COPIED_TITLE} words={WORDS.copy} /> });
    expect(await axeViolations(screen.host)).toEqual([]);
    cleanup();
    const empty = draw({ footer: FOOTER_EMPTY, theme: "dark" }).screen;
    expect(await axeViolations(empty.host)).toEqual([]);
  });
});

describe("PanelFooter's bar slot as bars come and go", () => {
  /** A bar's height, as a 360px window lays one out. */
  const BAR = 56;
  let reduced = false;
  beforeEach(() => {
    reduced = false;
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") && reduced, media: query }));
    // jsdom lays nothing out: an inline height stands as set; the slot is as tall as its bars in its flow.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const height = this.style.height
        ? Number.parseFloat(this.style.height)
        : this.hasAttribute("data-footer-slot")
          ? [...this.children].filter((bar) => !bar.hasAttribute("data-leaving")).length * BAR
          : 0;
      return { height, width: 0, top: 0, left: 0, right: 0, bottom: height, x: 0, y: 0, toJSON() {} } as DOMRect;
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const footer = (props: Partial<PanelFooterProps> = {}) => (
    <PanelFooter footer={FOOTER} words={WORDS.footer} undo={null} theme="light" copy={null} onResetAll={() => {}} onConfirm={() => {}} onUndo={() => {}} onTheme={() => {}} {...props} />
  );
  const ends = (element: Element, propertyName: string) => element.dispatchEvent(Object.assign(new Event("transitionend", { bubbles: true }), { propertyName }));
  /** The slot watches its own DOM: its move starts once React's changes are in, before a frame is painted. */
  const changed = () => new Promise((resolve) => setTimeout(resolve));
  const slotOf = (screen: ReturnType<typeof renderInSurface>) => screen.shadow.querySelector<HTMLElement>("[data-footer-slot]")!;

  it("opens the room an undo bar takes from where it stood, then lets go to auto on the height's transitionend", async () => {
    const screen = renderInSurface(footer());
    const slot = slotOf(screen);
    screen.rerender(footer({ undo: UNDO_OFFER }));
    await changed();
    expect([slot.style.height, slot.getAttribute("data-moving")]).toEqual([`${BAR}px`, "open"]);
    // Another property's end, or a bar's, isn't the room's.
    ends(slot, "clip-path");
    ends(slot.querySelector("[data-footer-undo]")!, "height");
    expect(slot.style.height).toBe(`${BAR}px`);
    ends(slot, "height");
    expect([slot.style.height, slot.hasAttribute("data-moving")]).toEqual(["", false]);
  });

  it("opens the room a toast takes over a standing undo bar, though the footer itself didn't draw again", async () => {
    let show: (shown: boolean) => void = () => {};
    function Toast() {
      const [shown, setShown] = useState(false);
      show = setShown;
      return shown ? <CopyToast title={COPIED_TITLE} words={WORDS.copy} /> : null;
    }
    const screen = renderInSurface(footer({ undo: UNDO_OFFER, toast: <Toast /> }));
    const slot = slotOf(screen);
    act(() => show(true));
    await changed();
    expect([slot.style.height, slot.getAttribute("data-moving")]).toEqual([`${2 * BAR}px`, "open"]);
  });

  it("keeps an undo bar taken where it stood, inert and hidden, as it fades and its room closes, then lets it go", async () => {
    const undoRef = createRef<HTMLButtonElement>();
    const screen = renderInSurface(footer({ undo: UNDO_OFFER, undoRef }));
    const slot = slotOf(screen);
    expect(undoRef.current).not.toBeNull();
    screen.rerender(footer({ undoRef }));
    const bar = slot.querySelector<HTMLElement>("[data-footer-undo]")!;
    expect([bar.hasAttribute("data-leaving"), bar.hasAttribute("inert"), bar.getAttribute("aria-hidden")]).toEqual([true, true, "true"]);
    expect(bar.querySelector("[data-bar-title]")?.textContent).toBe(UNDO_OFFER);
    // Out of reach: the view's focus moves never land on it.
    expect(undoRef.current).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    await changed();
    expect([slot.style.height, slot.getAttribute("data-moving")]).toEqual(["0px", "close"]);
    ends(bar, "translate");
    expect(bar.isConnected).toBe(true);
    ends(bar, "opacity");
    await changed();
    expect(slot.querySelector("[data-footer-undo]")).toBeNull();
    // Out of the room's flow, its going leaves the closing move as it was: no fresh start.
    expect([slot.style.height, slot.getAttribute("data-moving")]).toEqual(["0px", "close"]);
    ends(slot, "height");
    expect([slot.style.height, slot.hasAttribute("data-moving")]).toEqual(["", false]);
  });

  it("lets a leaving bar go once its time is up should the transitionend never come", async () => {
    vi.useFakeTimers();
    try {
      const screen = renderInSurface(footer({ undo: UNDO_OFFER }));
      screen.rerender(footer());
      expect(screen.shadow.querySelector("[data-footer-undo][data-leaving]")).not.toBeNull();
      // The slot's move starts as its DOM changes are delivered, before the clock moves on.
      await act(async () => {});
      expect(slotOf(screen).getAttribute("data-moving")).toBe("close");
      await act(async () => vi.advanceTimersByTime(400));
      expect(screen.shadow.querySelector("[data-footer-undo]")).toBeNull();
      expect(slotOf(screen).hasAttribute("data-moving")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("takes a leaving bar back for a new offer, live again", () => {
    const screen = renderInSurface(footer({ undo: UNDO_OFFER }));
    screen.rerender(footer());
    screen.rerender(footer({ undo: "Discarded 1 held Override" }));
    const bar = screen.shadow.querySelector<HTMLElement>("[data-footer-undo]")!;
    expect([bar.hasAttribute("data-leaving"), bar.hasAttribute("inert"), bar.hasAttribute("aria-hidden")]).toEqual([false, false, false]);
    expect(screen.getByRole("button", { name: "Undo" })).toBeTruthy();
  });

  it("snaps under reduced motion: the room and the bar change at once", async () => {
    reduced = true;
    const screen = renderInSurface(footer());
    const slot = slotOf(screen);
    screen.rerender(footer({ undo: UNDO_OFFER }));
    await changed();
    expect([slot.style.height, slot.hasAttribute("data-moving")]).toEqual(["", false]);
    screen.rerender(footer());
    expect(slot.querySelector("[data-footer-undo]")).toBeNull();
    await changed();
    expect([slot.style.height, slot.hasAttribute("data-moving")]).toEqual(["", false]);
  });
});

describe("PanelFooter's CSS", () => {
  // What every rule with a selector declares, merged, outside forced colours.
  const declaredFor = (selector: string): Record<string, string> =>
    Object.assign({}, ...styleRules(CSS).filter((rule) => !rule.forced && rule.selector === selector).map((rule) => rule.declares));

  it("keeps a toast at the room's top while an undo bar leaves from under it, standing over that bar", () => {
    const rules = styleRules(CSS);
    const declares = (selector: string) => rules.find((rule) => rule.selector === selector)?.declares ?? {};
    expect(declares("[data-footer-slot]:has(> [data-footer-undo][data-leaving])")["justify-content"]).toBe("flex-start");
    expect(declares("[data-footer-slot] > :not([data-leaving])")).toMatchObject({ position: "relative", "z-index": "1" });
    // Within the slot alone: never over the card, which sticks over it while Reset all asks.
    expect(declares("[data-footer-slot]").isolation).toBe("isolate");
  });

  it("eases the slot's room on the copy split's pair, a leaving bar on the drawer's closing time, and snaps under reduced motion", () => {
    const rules = styleRules(CSS);
    const declares = (selector: string) => rules.find((rule) => rule.selector === selector)?.declares ?? {};
    expect(declares('[data-footer-slot][data-moving="open"]').transition).toBe("height var(--duration-close) var(--ease-land)");
    expect(declares('[data-footer-slot][data-moving="close"]').transition).toBe("height var(--duration-open) var(--ease-drawer)");
    expect(declares("[data-footer-undo][data-leaving]").transition).toBe(
      "opacity var(--duration-close) var(--ease-land), translate var(--duration-close) var(--ease-land)",
    );
    // At rest nothing is clipped, so a bar's lift shows; moving, only what rises above the slot is.
    expect(declares("[data-footer-slot]")["clip-path"]).toBeUndefined();
    expect(declares("[data-footer-slot][data-moving]")["clip-path"]).toMatch(/^inset\(0 /);
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\[data-footer-undo\] \{ animation: none; \}/);
  });

  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    expect(CSS).toContain("var(--font-title)");
  });

  it("keeps the footer at the sheet's foot while the confirm stands: its anchor can't be scrolled out of view", () => {
    const rules = styleRules(CSS).filter((rule) => rule.declares.position === "sticky" && rule.selector.startsWith("[data-footer]"));
    expect(rules.map((rule) => rule.selector)).toEqual(["[data-footer][data-asking]"]);
    expect(rules[0]?.declares.bottom).toMatch(/^0(px)?$/);
    // It is the confirm that makes it so: a footer with none drawn stays in its place (reset-all-confirm.test.tsx).
    const footer = draw().screen.shadow.querySelector<HTMLElement>("[data-footer]")!;
    expect(footer.matches(rules[0]!.selector)).toBe(false);
  });

  it("keeps rows of the confirm's list in a window too low for it", () => {
    // Measured in Chromium at 800 × 300 and a 32px default text size: the list keeps a row's first
    // line and a third of the next, and AlertDialog's box, scrolling whole, opens on that row and
    // the answers, the question above (alert-dialog.test.tsx).
    const body = "[data-reset-confirm] > [data-alert-dialog-body]";
    expect(declaredFor(body)["min-height"]).toBe("calc(2 * var(--space-xl) + var(--loupe-px) * 18)");
    expect(declaredFor(body)["max-height"]).toBe("calc(var(--loupe-px) * 236)");
    expect(declaredFor(`${body}:has([data-reset-item] + [data-reset-item])`)["min-height"]).toBe("calc(2 * var(--space-xl) + var(--loupe-px) * 27)");
  });

  it("leaves the confirm's rows unpositioned, the list holding their marks", () => {
    // Chromium paints a box's outline before the positioned boxes inside it: a positioned row's
    // wash and rule would cover the list's ring. The list holds the marks instead, and they scroll
    // with it.
    expect(declaredFor("[data-reset-confirm] > [data-alert-dialog-body]").position).toBe("relative");
    const rows = styleRules(CSS).filter((rule) => /\[data-reset-item[\]=]/.test(rule.selector));
    expect(rows.filter((rule) => rule.declares.position !== undefined)).toEqual([]);
    // The mark's top is where the row sets it, at the top of its words: its static position, at the
    // row's start whatever the row's own alignment.
    expect(declaredFor("[data-reset-mark]")).toMatchObject({ position: "absolute", "inset-inline-start": "var(--space-2xl)", "align-self": "flex-start" });
    expect(declaredFor("[data-reset-mark]").top).toBeUndefined();
  });
});
