// @vitest-environment jsdom
// Marks, by role, inside a real shadow root (ADR 0003): a change's number named as the
// change it numbers, a verdict in words, a tag in its kind's look, a name that breaks only
// between its words, and a word beside a title or a name.

import { afterEach, describe, expect, it } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { MAP_HUES } from "../tokens.js";
import { expectPatternCss } from "../css.fixture.js";
import { Breakable, ChangeKey, Keys, Meta, StatusChip, TagChip } from "./marks.js";
import CSS from "./marks.css?inline";
import { WORDS } from "../samples.js";

afterEach(cleanup);

describe("Marks", () => {
  it("draws a change's number as a Badge named as the change it numbers, hollow once nothing it numbers is mounted", async () => {
    const screen = renderInSurface(
      <p>
        <ChangeKey n={2} words={WORDS.inspector} /> variant <ChangeKey n={3} words={WORDS.inspector} disabled /> size
      </p>,
    );
    const two = screen.getByRole("img", { name: "Change 2" });
    expect([two.textContent, two.getAttribute("title"), two.hasAttribute("data-badge"), two.hasAttribute("data-disabled")]).toEqual(["2", "Change 2 in the Proposal", true, false]);
    expect(screen.getByRole("img", { name: "Change 3" }).hasAttribute("data-disabled")).toBe(true);
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("sets an Instance's change numbers side by side, and nothing when none reach it", () => {
    const screen = renderInSurface(
      <>
        <Keys keys={[1, 3]} words={WORDS.inspector} />
        <Keys keys={[]} words={WORDS.inspector} />
      </>,
    );
    expect(screen.getAllByRole("img").map((badge) => badge.getAttribute("aria-label"))).toEqual(["Change 1", "Change 3"]);
    expect(screen.shadow.querySelectorAll("[data-keys]")).toHaveLength(1);
  });

  it("says a verdict in words, Supported after a hidden tick, and a plain status by itself", async () => {
    const screen = renderInSurface(
      <p>
        <StatusChip status={{ kind: "supported", text: "Supported" }} check /> <StatusChip status={{ kind: "not-generated", text: "Not generated yet" }} title="Run loupe generate" />{" "}
        <StatusChip status={{ text: "Not on the page now" }} />
      </p>,
    );
    const supported = screen.getByText("Supported");
    expect([supported.getAttribute("data-status"), supported.querySelector("svg")?.getAttribute("aria-hidden")]).toEqual(["supported", "true"]);
    expect(screen.getByTitle("Run loupe generate").getAttribute("data-status")).toBe("not-generated");
    expect(screen.getByText("Not on the page now").getAttribute("data-status")).toBe("plain");
    expect(await axeViolations(screen.host)).toEqual([]);
  });

  it("draws a tag in its kind's look: dashed for what isn't there now, amber for out of date", () => {
    const screen = renderInSurface(
      <p>
        <TagChip tag={{ kind: "not-visible", text: "Not visible now" }} /> <TagChip tag={{ kind: "stale", text: "Source changed" }} />{" "}
        <TagChip tag={{ kind: "suspended", text: "Held for review" }} />
      </p>,
    );
    const look = (text: string) => screen.getByText(text).getAttribute("data-tag-look");
    expect([look("Not visible now"), look("Source changed"), look("Held for review")]).toEqual(["dashed", "amber", "ring"]);
  });

  it("breaks a name only where its words meet", () => {
    const screen = renderInSurface(
      <h2>
        <Breakable text="AlertDialogContent" />
      </h2>,
    );
    const heading = screen.getByRole("heading", { level: 2 });
    expect([heading.textContent, heading.innerHTML]).toEqual(["AlertDialogContent", "Alert<wbr>Dialog<wbr>Content"]);
  });

  it("sets a count, or a word in mono, beside what it qualifies, read where it stands with no tooltip", async () => {
    const screen = renderInSurface(
      <p>
        type <Meta mono>set by the library</Meta> · <Meta>2 · apply to nothing</Meta>
      </p>,
    );
    const word = screen.getByText("set by the library");
    expect([word.tagName, word.getAttribute("data-meta"), word.hasAttribute("title")]).toEqual(["SPAN", "mono", false]);
    expect(screen.getByText("2 · apply to nothing").getAttribute("data-meta")).toBe("");
    expect(screen.shadow.querySelector("p")?.textContent).toBe("type set by the library · 2 · apply to nothing");
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Marks' CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    expect(CSS).toContain("var(--font-label)");
    expect(CSS).toContain("var(--radius-pill)");
    expect(CSS).toMatch(/\[data-meta="mono"\] \{[^}]*font: var\(--font-mono-small\)/);
  });
});

describe("Marks' hues", () => {
  it("gives every map hue a `[data-hue]` rule, and none more", () => {
    const rules = [...CSS.matchAll(/\[data-hue="(\d+)"\] \{ --hue: var\(--map-hue-(\d+)\); \}/g)].map((match) => [match[1], match[2]]);
    expect(rules).toEqual(MAP_HUES.map((_, index) => [String(index), String(index)]));
  });
});
