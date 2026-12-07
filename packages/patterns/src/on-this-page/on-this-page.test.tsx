// @vitest-environment jsdom
// OnThisPage, by role, inside a real shadow root (ADR 0003): the list's level-2 heading, which
// says the rows' order and takes focus, and its count, then a named list of rows. The page map
// isn't its own: it is a card of its own before it in the list's flow (the view places it).

import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss } from "../css.fixture.js";
import { GroupRow } from "../group-row/group-row.js";
import { LIST_GROUPS, LIST_SUMMARY, WORDS } from "../samples.js";
import { OnThisPage } from "./on-this-page.js";
import CSS from "./on-this-page.css?inline";

afterEach(cleanup);

const none = () => {};

function draw({ headingRef = createRef<HTMLHeadingElement>() }: { headingRef?: React.RefObject<HTMLHeadingElement | null> } = {}) {
  return renderInSurface(
    <OnThisPage words={WORDS.list} headingRef={headingRef} summary={LIST_SUMMARY}>
      {LIST_GROUPS.map((group) => (
        <GroupRow key={group.component} group={group} lit={false} words={WORDS.inspector} onPoint={none} onSite={none} onInstance={none} onHover={none} />
      ))}
    </OnThisPage>,
  );
}

describe("OnThisPage", () => {
  it("heads the list with its title, the rows' order and its count, then the rows", () => {
    const screen = draw();
    const heading = screen.getByRole("heading", { level: 2, name: "On this page · most used first" });
    expect(heading.parentElement?.textContent).toBe("On this page · most used first" + "2 components");
    // The layers glyph before it is drawing alone.
    expect(heading.previousElementSibling?.getAttribute("aria-hidden")).toBe("true");
    const rows = screen.getByRole("list", { name: "Components on this page" });
    expect(heading.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole("listitem").filter((item) => item.parentElement === rows)).toHaveLength(2);
    // The map is no part of it: it stands before the card, in the list's flow.
    expect(screen.queryByRole("toolbar", { name: "Page map" })).toBeNull();
  });

  it("gives the view its heading, focusable from script, for focus to land on as the list opens", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    const screen = draw({ headingRef });
    const heading = screen.getByRole("heading", { level: 2 });
    expect(headingRef.current).toBe(heading);
    expect([heading.tabIndex, heading.hasAttribute("data-view-heading")]).toEqual([-1, true]);
    headingRef.current?.focus();
    expect(screen.shadow.activeElement).toBe(heading);
  });

  it("has no axe violations", async () => {
    expect(await axeViolations(draw().host)).toEqual([]);
  });
});

describe("OnThisPage's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    // Focus that lands on the heading by keyboard draws the ground's ring, as the Inspector's
    // heading does: Alt+Shift+L, Show and Back land here, and a heading with no ring looks as if nothing happened.
    expect(CSS).not.toMatch(/h2:focus/);
  });

  it("names no anchor and places nothing out of the list's flow", () => {
    expect(CSS).not.toMatch(/anchor|position:\s*absolute/);
  });
});
