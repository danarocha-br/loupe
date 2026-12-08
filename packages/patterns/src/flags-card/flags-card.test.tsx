// @vitest-environment jsdom
// FlagsCard and FlagRow, by role, inside a real shadow root (ADR 0003): a flag's options as
// one radio group named by its key, what shows now, Clear while previewed, a refused write
// said under the flags, and, while previews are off, one disclosure that says why.

import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TagIcon, ToggleIcon } from "@loupe/ui";
import { axeViolations, cleanup, glyphMarkup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss, styleRules } from "../css.fixture.js";
import { FLAGS, FLAGS_CROWDED, FLAGS_GLYPHS, FLAGS_OFF, WORDS } from "../samples.js";
import { FlagsCard } from "./flags-card.js";
import CSS from "./flags-card.css?inline";

afterEach(cleanup);

function draw(flags = FLAGS, busy = false) {
  const calls = { onPreview: vi.fn(), onClear: vi.fn(), onClearAll: vi.fn(), onCopy: vi.fn(() => Promise.resolve()) };
  return { screen: renderInSurface(<FlagsCard flags={flags} busy={busy} words={WORDS.command} {...calls} />), ...calls };
}

describe("FlagsCard", () => {
  it("draws each flag's options as a radio group named by its key, with what shows now", () => {
    const { screen } = draw();
    expect(screen.getByRole("heading", { level: 2, name: "Feature flags" })).toBeTruthy();
    expect(screen.getByText("3 declared · 1 previewing").hasAttribute("data-meta")).toBe(true);
    const tier = screen.getByRole("radiogroup", { name: "plan-tier" });
    expect([...tier.querySelectorAll('[role="radio"]')].map((radio) => [radio.textContent, radio.getAttribute("aria-checked")])).toEqual([
      ["Free", "false"],
      ["Pro", "true"],
      ["Team", "false"],
    ]);
    expect(screen.getByText("Previewing Pro")).toBeTruthy();
    // While the app decides, nothing is checked.
    const banner = screen.getByRole("radiogroup", { name: "beta-banner" });
    expect([...banner.querySelectorAll('[aria-checked="true"]')]).toHaveLength(0);
    expect(screen.getByText("App decides")).toBeTruthy();
    expect(screen.getByText("No options declared: offered as on and off.")).toBeTruthy();
  });

  it("draws each flag's glyph, hidden: a toggle for on or off, a tag for other options", () => {
    for (const flags of [FLAGS, FLAGS_GLYPHS]) {
      const { screen } = draw(flags);
      const drawn = flags.rows.map((row) => {
        const glyph = screen.shadow.querySelector(`[data-flag="${row.key}"] > [data-row-glyph]`);
        return [row.key, glyph?.getAttribute("aria-hidden"), glyph?.innerHTML];
      });
      screen.unmount();
      expect(drawn).toEqual(flags.rows.map((row) => [row.key, "true", glyphMarkup(row.glyph === "tag" ? <TagIcon size={18} /> : <ToggleIcon size={18} />)]));
    }
  });

  it("previews an option, clears one flag, and clears them all, through its callbacks", async () => {
    const user = userEvent.setup({ document });
    const { screen, onPreview, onClear, onClearAll } = draw();
    await user.click(screen.getByRole("radio", { name: "Team" }));
    expect(onPreview).toHaveBeenCalledWith("plan-tier", "team");
    const clear = screen.getByRole("button", { name: "Clear" });
    await user.click(clear);
    expect(onClear).toHaveBeenCalledWith("plan-tier", clear);
    const all = screen.getByRole("button", { name: "Clear flag previews" });
    await user.click(all);
    expect(onClearAll).toHaveBeenCalledWith(all);
  });

  it("says a refused write under the flags, and turns its buttons off while a write is out, still focusable", () => {
    const { screen } = draw(FLAGS, true);
    expect(screen.getByText("Failed to fetch").querySelector("[data-dot]")).not.toBeNull();
    for (const name of ["Clear", "Clear flag previews"]) {
      const button = screen.getByRole("button", { name }) as HTMLButtonElement;
      expect([name, button.getAttribute("aria-disabled"), button.disabled, button.tabIndex]).toEqual([name, "true", false, 0]);
    }
  });

  it("keeps focus on Clear while its write runs, and the presses meanwhile do nothing", async () => {
    const user = userEvent.setup({ document });
    const onClear = vi.fn();
    function Card() {
      const [busy, setBusy] = useState(false);
      return (
        <FlagsCard
          flags={FLAGS}
          busy={busy}
          onPreview={() => {}}
          onClear={(key, from) => {
            onClear(key, from);
            setBusy(true);
          }}
          onClearAll={() => {}}
          words={WORDS.command}
          onCopy={() => Promise.resolve()}
        />
      );
    }
    const screen = renderInSurface(<Card />);
    const clear = screen.getByRole("button", { name: "Clear" });
    clear.focus();
    await user.keyboard("{Enter}");
    expect(screen.shadow.activeElement).toBe(clear);
    expect(clear.getAttribute("aria-disabled")).toBe("true");
    await user.keyboard("{Enter}");
    await user.click(clear);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(screen.shadow.activeElement).toBe(clear);
  });

  it("leaves Clear flag previews out of the Tab order with nothing to clear", () => {
    const { screen } = draw({ ...FLAGS, clearAll: { label: "Clear flag previews", enabled: false } });
    expect((screen.getByRole("button", { name: "Clear flag previews" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("folds previews off to one line that opens to why, and the fix's command", async () => {
    const user = userEvent.setup({ document });
    const { screen, onCopy } = draw(FLAGS_OFF);
    expect(screen.getByText("Unavailable")).toBeTruthy();
    const off = screen.getByRole("button", { name: /^Flag previews are off/ });
    expect(off.getAttribute("aria-expanded")).toBe("false");
    await user.click(off);
    expect(off.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(FLAGS_OFF.off?.reason as string)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(onCopy).toHaveBeenCalledWith("FLAGS_SECRET=");
    expect(screen.queryByRole("button", { name: "Clear flag previews" })).toBeNull();
  });

  it("says it is reading the flags, and when the app declares none", () => {
    const { screen } = draw({ ...FLAGS_OFF, meta: null, off: null, loading: "Reading the app’s flags…" });
    expect(screen.getByText("Reading the app’s flags…")).toBeTruthy();
    cleanup();
    const empty = draw({ ...FLAGS, meta: "0 declared · 0 previewing", rows: [], error: null, empty: "The app declares no flags." }).screen;
    expect(empty.getByText("The app declares no flags.")).toBeTruthy();
  });

  it("draws a crowded flag's options as one radio group, what shows now with them", () => {
    const { screen } = draw(FLAGS_CROWDED);
    expect(screen.getAllByRole("radio").map((radio) => radio.textContent)).toEqual(["North America", "Europe", "Asia Pacific", "Latin America"]);
    expect(screen.getByRole("radio", { name: "Asia Pacific" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Previewing Asia Pacific")).toBeTruthy();
  });

  it("has no axe violations, ready and off", async () => {
    const { screen } = draw();
    expect(await axeViolations(screen.host)).toEqual([]);
    cleanup();
    const off = draw(FLAGS_OFF).screen;
    expect(await axeViolations(off.host)).toEqual([]);
  });
});

/** What a rule of the CSS declares, by its selector. */
const declares = (selector: string) => styleRules(CSS).find((rule) => rule.selector === selector)?.declares ?? {};

describe("FlagsCard's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
  });

  it("fills a tag's hole in `changed` while its flag is previewed, and only a tag's", () => {
    const fills = styleRules(CSS)
      .filter((rule) => rule.declares.fill !== undefined)
      .map((rule) => [rule.selector, rule.declares.fill]);
    expect(fills).toEqual([['[data-flag][data-flag-glyph="tag"][data-previewing] [data-row-glyph] circle', "var(--changed)"]]);
  });

  it("places the options 10px under what precedes them, and leaves each chip's size to the primitive", () => {
    expect(declares("[data-flag-options]")).toMatchObject({ "margin-top": "var(--space-sm)" });
    expect(CSS).not.toMatch(/data-chip/);
  });

  it("washes a previewed flag in `changed`, and a refused write in `error` with its words in `ink`", () => {
    expect(declares("[data-flag][data-previewing]")).toMatchObject({ background: "var(--changed-wash)" });
    expect(declares("[data-flag][data-previewing] [data-flag-state]")).toMatchObject({ color: "var(--changed-text)" });
    expect(declares("[data-flags-error]")).toMatchObject({ background: "var(--error-wash)", color: "var(--ink)" });
  });
});
