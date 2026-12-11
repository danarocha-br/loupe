// @vitest-environment jsdom
// The Part panel's Props section on a pattern (`@loupe/ui/workbench`'s `propRows`), from this
// package's props file as the workbench gives it (`sources.ts`): a pattern's props are its own
// file's, the same rows as a primitive's, its objects and callbacks inspect only with their
// reason; a primitive inside it is the primitives' file's. Its primitive half is `@loupe/ui`'s
// (`workbench/shell/inspect/prop-rows.test.ts`, `props.test.tsx`).

import { liveComponent, type Part, propRows, readParts, resolveSources, UI_SOURCES } from "@loupe/ui/workbench";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Legend, PropRow } from "../src/index.js";
import { PROP_ITEMS, WORDS } from "../src/samples.js";
import { cleanup, renderInSurface } from "../src/testing.fixture.js";
import { PATTERNS_SOURCES } from "./sources.js";

afterEach(cleanup);

const sources = resolveSources([UI_SOURCES, PATTERNS_SOURCES]);

/** The parts drawn, outermost first, every level. */
const every = (parts: readonly Part[]): Part[] => parts.flatMap((part) => [part, ...every(part.children)]);

/** The rows of the first part named `name` in what `ui` draws. */
function rowsOf(ui: ReactNode, name: string) {
  const screen = renderInSurface(<div data-content="">{ui}</div>);
  const part = every(readParts(screen.shadow.querySelector("[data-content]") as Element)).find((each) => each.name === name) as Part;
  const rendered = liveComponent(part.element, name);
  return propRows(rendered && sources.props?.(rendered.file, rendered.name), rendered, part.element);
}

describe("a pattern's props, from the patterns' props file", () => {
  it("gives a pattern's options and its default, the generator's, and folds its objects and callbacks with their reason", () => {
    const none = () => {};
    const rows = rowsOf(<PropRow item={PROP_ITEMS[0] as never} words={WORDS.inspector} onSet={none} onText={none} onReset={none} onSelect={none} onHover={none} />, "PropRow");
    expect(rows.editable.map((row) => [row.name, row.value, row.how, row.options])).toEqual([["look", "inset", "default", ["inset", "item", "pair", "ruled"]]]);
    expect(rows.inspectOnly.map((row) => [row.name, row.reason])).toEqual([
      ["item", "OBJECT"],
      ["onHover", "FUNCTION"],
      ["onReset", "FUNCTION"],
      ["onSelect", "FUNCTION"],
      ["onSet", "FUNCTION"],
      ["onText", "FUNCTION"],
      ["oneLine", "FUNCTION"],
      ["words", "OBJECT"],
    ]);
  });

  it("gives one whose props are all objects none to change, every one inspect only", () => {
    const rows = rowsOf(<Legend words={WORDS.inspector} marks={{ several: false, some: false, app: true, default: true }} />, "Legend");
    expect(rows.editable).toEqual([]);
    expect(rows.inspectOnly.map((row) => [row.name, row.value, row.reason])).toEqual([
      ["marks", "{…}", "OBJECT"],
      ["words", "{…}", "OBJECT"],
    ]);
  });
});
