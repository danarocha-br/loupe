// @vitest-environment jsdom
// The isolated view's parts (`@loupe/ui/workbench`'s `readParts`) on a pattern: a pattern drawn
// on a primitive is one part, the pattern's, built from the primitive and UI SDK's part; a
// pattern's own unexported helpers (ScopeMoveButton) and its part attributes (ScopeReset ›
// glyph) are parts of their own, of the pattern's kind and folder. Its primitive half is
// `@loupe/ui`'s (`workbench/shell/inspect/parts.test.tsx`).

import { builtFromLine, type Part, readParts } from "@loupe/ui/workbench";
import { afterEach, describe, expect, it } from "vitest";
import { ScopeReset, ScopeSection } from "../src/index.js";
import { MEMBERS, WORDS } from "../src/samples.js";
import { cleanup, renderInSurface } from "../src/testing.fixture.js";

afterEach(cleanup);

/** A part's folder, from the packages: `patterns/src/scope-section`. None for a UI SDK part. */
const partFolder = (part: Part): string | undefined => part.source?.file.replace(/^packages\//, "").replace(/\/[^/]*$/, "");

/** A part's name, kind, folder and what it is built from, by its path of names. */
const flat = (parts: readonly Part[], around = ""): [string, string, string, string][] =>
  parts.flatMap((part) => {
    const path = around ? `${around} › ${part.name}` : part.name;
    return [[path, part.kind, partFolder(part) ?? "", builtFromLine(part)] as [string, string, string, string], ...flat(part.children, path)];
  });

function draw() {
  const none = () => {};
  const screen = renderInSurface(
    <div data-content="">
      <ScopeSection members={MEMBERS} selected={MEMBERS.members[2]?.id as string} words={WORDS.inspector} onScope={none} onToggle={none} onHover={none} />
      <ScopeReset reset={MEMBERS.reset} words={WORDS.inspector} onReset={none} />
    </div>,
  );
  return readParts(screen.shadow.querySelector("[data-content]") as Element);
}

describe("a pattern's parts", () => {
  it("names a pattern drawn on a primitive by the pattern, built from the primitive and UI SDK's part", () => {
    const [section, reset] = draw();
    expect([section?.name, section?.kind, section && partFolder(section), section && builtFromLine(section)]).toEqual(["ScopeSection", "Pattern", "patterns/src/scope-section", "Collapsible (primitive) · collapsible (UI SDK)"]);
    expect([reset?.name, reset?.kind, reset && partFolder(reset), reset && builtFromLine(reset)]).toEqual(["ScopeReset", "Pattern", "patterns/src/scope-section", ""]);
  });

  it("makes a pattern's unexported helpers and its part attributes parts of the pattern's", () => {
    const parts = flat(draw());
    const named = (name: string) => parts.find(([path]) => path.endsWith(name));
    expect(named("ScopeMoveButton")).toEqual([expect.stringMatching(/^ScopeSection › .*ScopeMoveButton$/), "Pattern", "patterns/src/scope-section", "Button (primitive) · button (UI SDK)"]);
    expect(named("ScopeReset › glyph")).toEqual(["ScopeReset › ScopeReset › glyph", "Pattern", "patterns/src/scope-section", ""]);
    // The Collapsible's trigger and panel are the primitive's own, inside the pattern's part.
    expect(parts.map(([path]) => path)).toEqual(expect.arrayContaining([expect.stringMatching(/^ScopeSection › CollapsibleTrigger$/), expect.stringMatching(/^ScopeSection › CollapsiblePanel$/)]));
  });
});
