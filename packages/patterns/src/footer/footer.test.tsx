// @vitest-environment jsdom
// PanelFooter, by role, inside a real shadow root (ADR 0003): one row of light or dark, ↺
// (Reset all), the count seen as it is said, and Copy Proposal in its slot; and the undo
// offer after a reset.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss, styleRules } from "../css.fixture.js";
import { FOOTER, FOOTER_EMPTY, UNDO_OFFER, WORDS } from "../samples.js";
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

  it("offers Undo beside what a reset dropped, and draws nothing in its place without an offer", async () => {
    const user = userEvent.setup({ document });
    const { screen, onUndo } = draw({ undo: UNDO_OFFER });
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(undo.closest("[data-footer-undo]")?.textContent).toBe(`${UNDO_OFFER}Undo`);
    await user.click(undo);
    expect(onUndo).toHaveBeenCalledTimes(1);
    screen.rerender(<PanelFooter footer={FOOTER} words={WORDS.footer} undo={null} theme="light" copy={null} onResetAll={() => {}} onConfirm={() => {}} onUndo={() => {}} onTheme={() => {}} />);
    expect(screen.shadow.querySelector("[data-footer-undo]")?.textContent).toBe("");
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

  it("has no axe violations, with changes and an offer, and with nothing", async () => {
    const { screen } = draw({ undo: UNDO_OFFER });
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
