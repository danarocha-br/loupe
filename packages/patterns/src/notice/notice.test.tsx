// @vitest-environment jsdom
// Notice and InstanceNote, by role, inside a real shadow root (ADR 0003): a notice's title,
// a level-2 heading as every list card's is, after its kind's glyph, what counts it, what it says, a row per thing it is about, and
// the command with Copy; an Instance's note, a row read as a note.

import { userEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardOffIcon, CircleSlashIcon, LayersDashedIcon, ServerIcon, WarningIcon } from "@loupe/ui";
import { axeViolations, cleanup, glyphMarkup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss, forcedColorRules, styleRules } from "../css.fixture.js";
import { FORMAT_NOTICE, MISSING_NOTICE, NOT_GENERATED_NOTICE, NOTE, NOTES, OVERRIDES_OFF_NOTICE, STALE_NOTICE, WORDS } from "../samples.js";
import type { InstanceNoteGlyph, NoticeGlyph } from "../view.js";
import { InstanceNote, Notice } from "./notice.js";
import CSS from "./notice.css?inline";

afterEach(cleanup);

describe("Notice", () => {
  it("says what changed, what it reaches, and the command that fixes it", async () => {
    const user = userEvent.setup({ document });
    const onCopy = vi.fn(() => Promise.resolve());
    const screen = renderInSurface(<Notice notice={STALE_NOTICE} words={WORDS.command} onCopy={onCopy} />);
    const card = screen.getByTestId("stale-notice");
    const title = screen.getByRole("heading", { level: 2, name: "Source changed" });
    expect(card.querySelector("[data-dot]")).toBeNull();
    expect(screen.getByText("3 components").hasAttribute("data-meta")).toBe(true);
    expect(screen.getByText(STALE_NOTICE.body).tagName).toBe("P");
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Button, ButtonGroup ui/button.tsx", "Badge ui/badge.tsx"]);
    expect(screen.getAllByRole("list").map((list) => list.getAttribute("role"))).toEqual(["list"]);
    expect(screen.getByText("ui/button.tsx").getAttribute("title")).toBe("ds/components/ui/button.tsx");
    await user.click(screen.getByRole("button", { name: "Copy" }));
    expect(onCopy).toHaveBeenCalledWith(STALE_NOTICE.command);
    // The panel says it through its live regions: the card carries no role.
    expect(card.getAttribute("role")).toBeNull();
  });

  it("carries its tone, which the card is washed by", () => {
    const screen = renderInSurface(
      <>
        <Notice notice={STALE_NOTICE} words={WORDS.command} onCopy={() => Promise.resolve()} />
        <Notice notice={MISSING_NOTICE} words={WORDS.command} onCopy={() => Promise.resolve()} />
      </>,
    );
    expect(screen.getByTestId("stale-notice").getAttribute("data-tone")).toBe("amber");
    expect(screen.getByTestId("missing-notice").getAttribute("data-tone")).toBe("alert");
  });

  it("names the components a row each, and a red notice by its glyph", () => {
    const screen = renderInSurface(
      <>
        <Notice notice={NOT_GENERATED_NOTICE} words={WORDS.command} onCopy={() => Promise.resolve()} />
        <Notice notice={MISSING_NOTICE} words={WORDS.command} onCopy={() => Promise.resolve()} />
      </>,
    );
    expect(screen.getByRole("listitem").textContent).toBe("MemberNote");
    expect(screen.getByRole("heading", { level: 2, name: "Product layer missing" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(2);
  });

  it("draws its kind's glyph in the row's hidden glyph part, the warning for a kind with none of its own", () => {
    const expected: Record<NoticeGlyph, ReactNode> = {
      "layers-dashed": <LayersDashedIcon size={18} />,
      warning: <WarningIcon size={18} />,
      "circle-slash": <CircleSlashIcon size={18} />,
    };
    const notices = [STALE_NOTICE, NOT_GENERATED_NOTICE, MISSING_NOTICE, FORMAT_NOTICE, OVERRIDES_OFF_NOTICE];
    expect(new Set(notices.map((notice) => notice.glyph))).toEqual(new Set(Object.keys(expected)));
    const drawn = notices.map((notice) => {
      const screen = renderInSurface(<Notice notice={notice} words={WORDS.command} onCopy={() => Promise.resolve()} />);
      const glyph = screen.getByTestId(`${notice.kind}-notice`).querySelector(":scope > [data-row] > [data-row-glyph]");
      const result = [notice.kind, glyph?.getAttribute("aria-hidden"), glyph?.innerHTML];
      screen.unmount();
      return result;
    });
    expect(drawn).toEqual(notices.map((notice) => [notice.kind, "true", glyphMarkup(expected[notice.glyph])]));
  });

  it("draws no list, meta or command it doesn't have", () => {
    const screen = renderInSurface(<Notice notice={OVERRIDES_OFF_NOTICE} words={WORDS.command} onCopy={() => Promise.resolve()} />);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.shadow.querySelector("[data-meta]")).toBeNull();
    expect(screen.getByTestId("overrides-off-notice").textContent).toBe(`${OVERRIDES_OFF_NOTICE.title}${OVERRIDES_OFF_NOTICE.body}`);
  });

  it("has no axe violations", async () => {
    const screen = renderInSurface(
      <>
        <Notice notice={STALE_NOTICE} words={WORDS.command} onCopy={() => Promise.resolve()} />
        <Notice notice={MISSING_NOTICE} words={WORDS.command} onCopy={() => Promise.resolve()} />
        <Notice notice={OVERRIDES_OFF_NOTICE} words={WORDS.command} onCopy={() => Promise.resolve()} />
      </>,
    );
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("InstanceNote", () => {
  it("is a note: its title a heading over its paragraph, after the hidden glyph", async () => {
    const screen = renderInSurface(<InstanceNote note={NOTE} />);
    const note = screen.getByRole("note");
    expect(screen.getByRole("heading", { level: 3, name: NOTE.title })).toBeTruthy();
    expect(screen.getByText(NOTE.body).tagName).toBe("P");
    expect(note.querySelector("[data-row-glyph]")?.getAttribute("aria-hidden")).toBe("true");
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("draws its reason's glyph, and the warning for a reason with none of its own", () => {
    const expected: Record<InstanceNoteGlyph, ReactNode> = {
      server: <ServerIcon size={18} />,
      "no-adapter": <CardOffIcon size={18} />,
      other: <WarningIcon size={18} />,
    };
    expect(NOTES.map((note) => note.glyph).sort()).toEqual(Object.keys(expected).sort());
    const drawn = NOTES.map((note) => {
      const screen = renderInSurface(<InstanceNote note={note} />);
      const glyph = screen.getByRole("note").querySelector("[data-row-glyph]")?.innerHTML;
      screen.unmount();
      return [note.glyph, glyph];
    });
    expect(drawn).toEqual(NOTES.map((note) => [note.glyph, glyphMarkup(expected[note.glyph])]));
  });
});

describe("Notice's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    expect(CSS).toContain("var(--font-small)");
  });

  it("washes a red notice in `error-wash` over the card, sets no words in `error` but its glyph, and drops the wash under forced colours", () => {
    const rules = styleRules(CSS);
    expect(rules.find((rule) => rule.selector === '[data-notice][data-tone="alert"]' && !rule.forced)?.declares["background-image"]).toBe(
      "linear-gradient(var(--error-wash), var(--error-wash))",
    );
    expect(forcedColorRules(CSS)).toEqual([{ selector: '[data-notice][data-tone="alert"]', declares: { "background-image": "none" } }]);
    // `error` is a mark: dark is 4.09:1 on `tile`, under text's floor. Its glyph is the one place it is set as a colour.
    expect(rules.filter((rule) => /var\(--error\)/.test(rule.declares["color"] ?? "")).map((rule) => rule.selector)).toEqual([
      '[data-notice][data-tone="alert"] > [data-notice-content] > [data-row-glyph]',
    ]);
  });

  it("draws a notice's glyph in its tone, `changed` and in a red notice `error`, colour only", () => {
    const rules = styleRules(CSS);
    const glyph = (selector: string) => rules.find((candidate) => candidate.selector === selector && !candidate.forced)?.declares;
    expect(glyph("[data-notice-content] > [data-row-glyph]")).toEqual({ color: "var(--changed)" });
    expect(glyph('[data-notice][data-tone="alert"] > [data-notice-content] > [data-row-glyph]')).toEqual({ color: "var(--error)" });
  });

  it("draws an Instance note's glyph in `icon`", () => {
    expect(styleRules(CSS).find((rule) => rule.selector === "[data-instance-note] [data-row-glyph]")?.declares["color"]).toBe("var(--icon)");
  });
});
