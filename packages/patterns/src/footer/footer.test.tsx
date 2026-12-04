// @vitest-environment jsdom
// PanelFooter, by role, inside a real shadow root (ADR 0003): one row of light or dark, ↺
// (Reset all), the count seen as it is said, and Copy Proposal in its slot; and its bar slot
// over it: the undo bar after a reset, and the copied toast above it.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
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
    // Both in the sheet's flow, so neither stands over the middle or the card; empty, it takes no room.
    const slotRules = styleRules(CSS).filter((rule) => rule.selector.startsWith("[data-footer-slot]"));
    expect(slotRules.find((rule) => rule.selector === "[data-footer-slot]")?.declares.flex).toBe("none");
    expect(slotRules.every((rule) => rule.declares.position === undefined)).toBe(true);
    expect(slotRules.find((rule) => rule.selector === "[data-footer-slot]:empty")?.declares.display).toBe("none");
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

describe("PanelFooter's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    expect(CSS).toContain("var(--font-title)");
  });

  it("keeps the footer at the sheet's foot while the confirm stands: its anchor can't be scrolled out of view", () => {
    const rules = styleRules(CSS).filter((rule) => rule.declares.position === "sticky");
    expect(rules.map((rule) => rule.selector)).toEqual(["[data-footer][data-asking]"]);
    expect(rules[0]?.declares.bottom).toMatch(/^0(px)?$/);
    // It is the confirm that makes it so: a footer with none drawn stays in its place (reset-all-confirm.test.tsx).
    const footer = draw().screen.shadow.querySelector<HTMLElement>("[data-footer]")!;
    expect(footer.matches(rules[0]!.selector)).toBe(false);
  });
});
