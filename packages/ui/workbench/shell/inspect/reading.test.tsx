// @vitest-environment jsdom
// A reading's literals by design (`reading.ts`): a literal written on an element outside the
// stylesheet is looked for in the `.tsx` of the Loupe component that rendered it, and kept through
// a re-read. jsdom has no cascade: the explained literals are made by hand, on elements React
// really rendered, so the parts module finds their files as on a board. The cascade's half is the
// explain layer's browser test, and a pinned icon's row the patterns' `panel.browser.test.tsx`.

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { PointerIcon } from "../../../src/index.js";
import type { Explained } from "./explain/index.js";
import { carryHomes, withHomes } from "./reading.js";
import type { Reading } from "./rows.js";
import { resolveSources } from "./sources.js";
import { UI_SOURCES } from "./ui-sources.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SOURCES = resolveSources([UI_SOURCES]);

/** The line of `icon.tsx` that writes the glyphs' stroke, from 1. */
const STROKE_LINE = (() => {
  const text = Object.values(import.meta.glob<string>("../../../src/icon/icon.tsx", { query: "?raw", import: "default", eager: true }))[0] ?? "";
  const at = text.split("\n").findIndex((line) => line.includes("strokeWidth={1.25}"));
  if (at < 0) throw new Error("icon.tsx writes no strokeWidth={1.25}.");
  return at + 1;
})();

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
});

/** Renders `node` and returns the element `selector` finds in it. */
function rendered(node: ReactNode, selector: string): Element {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(node));
  return container.querySelector(selector) as Element;
}

/** A reading whose one literal, `property`, `element` writes as `text` by `via`. */
const readingOf = (element: Element, via: "attribute" | "style", property: string, text: string, value: string): Reading => {
  const explained: Explained = { property, value, equals: [], source: null, unclear: via === "attribute" ? "attribute" : "inline", written: { element, via, name: property, text } };
  return { trace: { values: [{ property, value, tokens: [], literal: true }], tokens: {}, animating: false }, explained: [explained] };
};

describe("withHomes()", () => {
  it("finds a literal's home in the component's own source: the icon's stroke in icon.tsx", async () => {
    const svg = rendered(<PointerIcon />, "svg");
    const found = await withHomes(readingOf(svg, "attribute", "stroke-width", "1.25", "1.25px"), SOURCES);
    expect(found?.homes).toEqual({ "stroke-width": { file: "packages/ui/src/icon/icon.tsx", line: STROKE_LINE } });
  });

  it("looks for nothing where an element isn't a Loupe component's: a sample's own style", () => {
    const sample = rendered(<div style={{ width: 12 }} />, "div");
    expect(withHomes(readingOf(sample, "style", "width", "12px", "12px"), SOURCES)).toBeUndefined();
  });

  it("gives the reading back as it was where the component's source doesn't write the value", async () => {
    const svg = rendered(<PointerIcon />, "svg");
    const reading = readingOf(svg, "attribute", "stroke-width", "2", "2px");
    expect(await withHomes(reading, SOURCES)).toBe(reading);
  });

  it("looks for nothing without the workbench's sources", () => {
    const svg = rendered(<PointerIcon />, "svg");
    expect(withHomes(readingOf(svg, "attribute", "stroke-width", "1.25", "1.25px"), undefined)).toBeUndefined();
  });
});

describe("carryHomes()", () => {
  const home = { file: "packages/ui/src/icon/icon.tsx", line: 35 };
  const svg = () => document.createElementNS("http://www.w3.org/2000/svg", "svg");

  it("keeps the homes of the literals a new reading still has written as they were", () => {
    const element = svg();
    const earlier: Reading = { ...readingOf(element, "attribute", "stroke-width", "1.25", "1.25px"), homes: { "stroke-width": home, width: home } };
    expect(carryHomes(readingOf(element, "attribute", "stroke-width", "1.25", "1.25px"), earlier).homes).toEqual({ "stroke-width": home });
  });

  it("keeps none where a literal is written anew: another text, another element", () => {
    const element = svg();
    const earlier: Reading = { ...readingOf(element, "attribute", "stroke-width", "1.25", "1.25px"), homes: { "stroke-width": home } };
    const changed = readingOf(element, "attribute", "stroke-width", "2", "2px");
    expect(carryHomes(changed, earlier)).toBe(changed);
    const moved = readingOf(svg(), "attribute", "stroke-width", "1.25", "1.25px");
    expect(carryHomes(moved, earlier)).toBe(moved);
    expect(carryHomes(moved, undefined)).toBe(moved);
  });
});
