// @vitest-environment jsdom
// HeldForReview, by role, inside a real shadow root (ADR 0003): a level-2 heading after its
// pause glyph, its count, and a list item per held record with what it names, Discard, why
// it is held and what it would set; Discard goes out through its callback.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss } from "../css.fixture.js";
import { HELD, HELD_META, WORDS } from "../samples.js";
import { HeldForReview } from "./held-for-review.js";
import CSS from "./held-for-review.css?inline";

afterEach(cleanup);

function draw(items = HELD) {
  const onDiscard = vi.fn();
  const screen = renderInSurface(<HeldForReview items={items} meta={HELD_META} words={WORDS.list} onDiscard={onDiscard} />);
  return { screen, onDiscard };
}

describe("HeldForReview", () => {
  it("heads its card after the pause glyph, hidden from assistive technology, with its count in mono", () => {
    const { screen } = draw();
    const heading = screen.getByRole("heading", { level: 2, name: "Held for review" });
    const glyph = heading.previousElementSibling;
    expect(glyph?.hasAttribute("data-icon")).toBe(true);
    expect(glyph?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText(HELD_META).getAttribute("data-meta")).toBe("mono");
  });

  it("lists each record as a Row item: what it names, Discard, why it is held, and what it would set", () => {
    const { screen } = draw();
    const rows = screen.getAllByRole("listitem").filter((item) => item.hasAttribute("data-row"));
    expect(rows.map((row) => row.getAttribute("data-row"))).toEqual(["item", "item"]);
    expect(rows[0]?.textContent).toBe(HELD[0]?.label + "Discard" + HELD[0]?.why + 'variant "outline"');
    expect(screen.getAllByTestId("held-values").map((values) => values.children.length)).toEqual([1, 2]);
    expect(screen.getAllByRole("list").map((list) => list.getAttribute("role"))).toEqual(["list", "list", "list"]);
  });

  it("discards a record through its callback", async () => {
    const user = userEvent.setup({ document });
    const { screen, onDiscard } = draw();
    await user.click(screen.getByRole("button", { name: `Discard ${HELD[1]?.full}` }));
    expect(onDiscard).toHaveBeenCalledWith(HELD[1]?.target);
  });

  it("names each Discard by the record it drops in full, its file's path included, after the word it shows", () => {
    const { screen } = draw();
    const discards = screen.getAllByRole("button", { name: /^Discard / });
    expect(discards.map((button) => button.getAttribute("aria-label"))).toEqual(HELD.map((item) => `Discard ${item.full}`));
    expect(discards.map((button) => button.textContent)).toEqual(["Discard", "Discard"]);
  });

  it("draws nothing while nothing is held", () => {
    const { screen } = draw([]);
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("has no axe violations", async () => {
    expect(await axeViolations(draw().screen.host)).toEqual([]);
  });
});

describe("HeldForReview's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
  });
});
