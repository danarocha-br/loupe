// @vitest-environment jsdom
// FlagsCard and FlagRow, by role, inside a real shadow root (ADR 0003): a flag's options as
// one radio group named by its key, what shows now, Clear while previewed, a refused write
// said under the flags, and, while previews are off, one disclosure that says why.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TagIcon, ToggleIcon } from "@loupe/ui";
import { axeViolations, cleanup, glyphMarkup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss } from "../css.fixture.js";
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

  it("says a refused write under the flags, and turns its buttons off while a write is out", () => {
    const { screen } = draw(FLAGS, true);
    expect(screen.getByText("Failed to fetch").querySelector("[data-dot]")).not.toBeNull();
    expect((screen.getByRole("button", { name: "Clear" }) as HTMLButtonElement).disabled).toBe(true);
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

describe("FlagsCard's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
  });

  it("fills a tag's hole in `changed` while its flag is previewed, and only a tag's", () => {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);
    const fills = [...(style.sheet?.cssRules ?? [])]
      .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.style.getPropertyValue("fill") !== "")
      .map((rule) => [rule.selectorText, rule.style.getPropertyValue("fill")]);
    style.remove();
    expect(fills).toEqual([['[data-flag][data-flag-glyph="tag"][data-previewing] [data-row-glyph] circle', "var(--changed)"]]);
  });

  // jsdom lays nothing out, so the rules are read. A chip sized from nothing (flex: 1) let each
  // squeeze to its narrowest, breaking "Off" into "Of f"; on a crowded row it did the same
  // ("Nort h Am eri ca"). The options sit at their own widths and wrap onto lines of their own.
  it("keeps each option's words whole: chips sit at their own widths and never narrow past a word, and a crowded row wraps", () => {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);
    const rules = [...(style.sheet?.cssRules ?? [])].filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule);
    const declared = (selector: string, property: string) => rules.find((rule) => rule.selectorText === selector)?.style.getPropertyValue(property);
    style.remove();
    expect(declared("[data-flag] [data-chip]", "flex")).toBe("none");
    // The primitive lets a chip narrow to nothing (min-width: 0) and break anywhere: a flag's chip doesn't.
    expect(declared("[data-flag] [data-chip]", "min-width")).toBe("auto");
    expect(declared("[data-flag] [data-chip]", "max-width")).toBe("100%");
    expect(declared('[data-flag] [data-chip] [data-part="label"]', "overflow-wrap")).toBe("break-word");
  });

  it("washes a previewed flag in `changed`, and a refused write in `error` with its words in `ink`", () => {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);
    const rules = [...(style.sheet?.cssRules ?? [])].filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule);
    const declared = (selector: string, property: string) => rules.find((rule) => rule.selectorText === selector)?.style.getPropertyValue(property);
    style.remove();
    expect(declared("[data-flag][data-previewing]", "background")).toBe("var(--changed-wash)");
    expect(declared("[data-flag][data-previewing] [data-flag-state]", "color")).toBe("var(--changed-text)");
    expect(declared("[data-flags-error]", "background")).toBe("var(--error-wash)");
    expect(declared("[data-flags-error]", "color")).toBe("var(--ink)");
  });
});
