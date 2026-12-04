// @vitest-environment jsdom
// Legend, inside a real shadow root (ADR 0003): what a chip's marks mean, said once, hidden
// from assistive technology since each chip says its own; the app's value only when a
// chip rings it.

import { afterEach, describe, expect, it } from "vitest";
import { axeViolations, cleanup, renderInSurface } from "../testing.fixture.js";
import { expectPatternCss } from "../css.fixture.js";
import { Legend } from "./legend.js";
import CSS from "./legend.css?inline";
import { WORDS } from "../samples.js";

afterEach(cleanup);

const ONE = { several: false, some: false, app: true, default: true };

describe("Legend", () => {
  const marks = (legend: Element) => [...legend.querySelectorAll("[data-legend-mark]")].map((mark) => [mark.getAttribute("data-legend-mark"), mark.getAttribute("data-swatch")]);

  it("says what each mark means, the app's value only when a chip rings it", () => {
    const screen = renderInSurface(<Legend words={WORDS.inspector} marks={ONE} />);
    const legend = screen.shadow.querySelector("[data-legend]") as HTMLElement;
    expect(legend.textContent).toBe("Shows now" + "App’s value" + "Default");
    expect(marks(legend)).toEqual([["shown", "fill"], ["app", "dashed"], ["default", null]]);
    cleanup();
    const without = renderInSurface(<Legend words={WORDS.inspector} marks={{ ...ONE, app: false }} />);
    expect(without.shadow.querySelector("[data-legend]")?.textContent).toBe("Shows now" + "Default");
  });

  it("speaks for all across several Instances, and marks a value only some hold", () => {
    const screen = renderInSurface(<Legend words={WORDS.inspector} marks={{ ...ONE, several: true, some: true }} />);
    const legend = screen.shadow.querySelector("[data-legend]") as HTMLElement;
    expect(legend.textContent).toBe("Shows on all" + "On some" + "App’s value" + "Default");
    expect(marks(legend)).toEqual([["shown", "fill"], ["some", "outline"], ["app", "dashed"], ["default", null]]);
    cleanup();
    const bare = renderInSurface(<Legend words={WORDS.inspector} marks={{ several: true, some: true, app: false, default: false }} />);
    expect(bare.shadow.querySelector("[data-legend]")?.textContent).toBe("Shows on all" + "On some");
  });

  it("is hidden from assistive technology: each chip says its own marks", async () => {
    const screen = renderInSurface(<Legend words={WORDS.inspector} marks={{ ...ONE, several: true, some: true }} />);
    expect(screen.queryByText("On some")).toBeTruthy();
    expect(screen.shadow.querySelector("[data-legend]")?.getAttribute("aria-hidden")).toBe("true");
    expect(await axeViolations(screen.host)).toEqual([]);
  });
});

describe("Legend's CSS", () => {
  it("sits in the patterns layer, written against attributes, its values the tokens'", () => {
    expectPatternCss(CSS);
    expect(CSS).toContain("var(--chosen)");
    expect(CSS).toContain("var(--changed)");
    expect(CSS).toContain("var(--mixed-edge)");
    expect(CSS).toMatch(/@media \(forced-colors: active\)/);
  });
});
