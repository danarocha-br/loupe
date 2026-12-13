// @vitest-environment jsdom
// HeldForReview, by role, inside a real shadow root (ADR 0003): a level-2 heading after its
// pause glyph, its count, and a list item per held record with what it names, why it is held,
// what it would set, Keep where it can be kept, and Discard; each goes out through its callback.

import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss } from "../css.fixture.js";
import { HELD, HELD_META, WORDS } from "../samples.js";
import { HeldForReview } from "./held-for-review.js";
import CSS from "./held-for-review.css?inline";

afterEach(cleanup);

function draw(items = HELD) {
  const onKeep = vi.fn();
  const onDiscard = vi.fn();
  const screen = renderInSurface(<HeldForReview items={items} meta={HELD_META} words={WORDS.list} onKeep={onKeep} onDiscard={onDiscard} />);
  return { screen, onKeep, onDiscard };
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

  it("lists each record as a Row item: what it names, why it is held, what it would set, and its answers", () => {
    const { screen } = draw();
    const rows = screen.getAllByRole("listitem").filter((item) => item.hasAttribute("data-row"));
    expect(rows.map((row) => row.getAttribute("data-row"))).toEqual(["item", "item"]);
    expect(rows[0]?.textContent).toBe(`${HELD[0]?.label}${HELD[0]?.why}variant "outline"KeepDiscard`);
    expect(screen.getAllByTestId("held-values").map((values) => values.children.length)).toEqual([1, 2]);
    expect(screen.getAllByRole("list").map((list) => list.getAttribute("role"))).toEqual(["list", "list", "list"]);
  });

  it("discards a record through its callback", async () => {
    const user = userEvent.setup({ document });
    const { screen, onDiscard } = draw();
    await user.click(screen.getByRole("button", { name: `Discard ${HELD[1]?.full}` }));
    expect(onDiscard).toHaveBeenCalledWith(HELD[1]?.target);
  });

  it("offers Keep, the primary button before Discard, only on a record that can be kept", () => {
    const { screen } = draw();
    const rows = screen.getAllByRole("listitem").filter((item) => item.hasAttribute("data-row"));
    const buttons = rows.map((row) => [...row.querySelectorAll("button")].map((button) => [button.textContent, button.dataset.variant, button.dataset.size]));
    expect(HELD.map((item) => item.keepable)).toEqual([true, false]);
    expect(buttons).toEqual([
      [
        ["Keep", "primary", "md"],
        ["Discard", "soft", "md"],
      ],
      [["Discard", "soft", "md"]],
    ]);
  });

  it("keeps a record through its callback, and nothing else", async () => {
    const user = userEvent.setup({ document });
    const { screen, onKeep, onDiscard } = draw();
    await user.click(screen.getByRole("button", { name: `Keep ${HELD[0]?.full}` }));
    expect(onKeep.mock.calls).toEqual([[HELD[0]?.target]]);
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("names each Keep by the record it keeps in full, its file's path included, after the word it shows", () => {
    const { screen } = draw(HELD.map((item) => ({ ...item, keepable: true })));
    const keeps = screen.getAllByRole("button", { name: /^Keep / });
    expect(keeps.map((button) => button.getAttribute("aria-label"))).toEqual(HELD.map((item) => `Keep ${item.full}`));
    expect(keeps.map((button) => button.textContent)).toEqual(["Keep", "Keep"]);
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
