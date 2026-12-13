// @vitest-environment jsdom
// The parts module (parts.ts) on a primitive, as React draws it in a surface: each part one box,
// named by the outermost Loupe component that draws it, its kind and folder by the file it is
// defined in, built from the rest (UI SDK's by `data-slot`); a part attribute names a part of
// its own; an Icon's paths, the workbench's own elements and plain unmarked elements are none;
// a page may hide or rename a part. Its pattern half is `@loupe/patterns`' (`workbench/parts.test.tsx`).
// It reads React's internals: a React upgrade that moves one fails here.

import { act, useState } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it } from "vitest";
import { Button, CheckIcon, Collapsible, CollapsiblePanel, CollapsibleTrigger, Kbd, Row, RowName, Tag } from "../../../src/index.js";
import { cleanup, renderInSurface } from "../../../src/surface/render.fixture.js";
import { builtFromLine, type Part, partsAlong, pathTo, readParts } from "./parts.js";

afterEach(cleanup);

/** A part's folder, from the packages: `ui/src/collapsible`. None for a UI SDK part. */
const partFolder = (part: Part): string | undefined => part.source?.file.replace(/^packages\//, "").replace(/\/[^/]*$/, "");

/** A part as the view says it: its name, kind and folder, what it is built from, and the parts in it. */
type Said = [name: string, kind: string, folder: string, builtFrom: string, children: Said[]];
const said = (parts: readonly Part[]): Said[] => parts.map((part) => [part.name, part.kind, partFolder(part) ?? "", builtFromLine(part), said(part.children)]);

/** A Collapsible, its trigger with a glyph, and in its panel a Button and a Row with a glyph and a name, in a plain wrapper. */
function draw() {
  const screen = renderInSurface(
    <div data-content="">
      <Collapsible defaultOpen>
        <CollapsibleTrigger>
          <span>Open</span> <CheckIcon size={12} />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <div>
            <Button>Go</Button>
          </div>
          <Row glyph={<CheckIcon size={12} />}>
            <RowName>Name</RowName>
          </Row>
        </CollapsiblePanel>
      </Collapsible>
    </div>,
  );
  return { screen, content: screen.shadow.querySelector("[data-content]") as Element };
}

/** A Tag, then a Button that takes the Tag away. */
function Shifting() {
  const [tag, setTag] = useState(true);
  return (
    <div data-content="">
      {tag && <Tag>First</Tag>}
      <Button onClick={() => setTag(false)}>Last</Button>
    </div>
  );
}

describe("readParts", () => {
  it("reads a primitive's parts, one a box, named by the outermost Loupe component and built from the rest", () => {
    const { content } = draw();
    expect(said(readParts(content))).toEqual([
      [
        "Collapsible",
        "Primitive",
        "ui/src/collapsible",
        "collapsible (UI SDK)",
        [
          ["CollapsibleTrigger", "Primitive", "ui/src/collapsible", "collapsible-trigger (UI SDK)", [["CheckIcon", "Primitive", "ui/src/icon", "Icon (primitive)", []]]],
          [
            "CollapsiblePanel",
            "Primitive",
            "ui/src/collapsible",
            "collapsible-panel (UI SDK)",
            [
              ["Button", "Primitive", "ui/src/button", "button (UI SDK)", []],
              [
                "Row",
                "Primitive",
                "ui/src/row",
                "",
                [
                  ["Row › glyph", "Primitive", "ui/src/row", "", [["CheckIcon", "Primitive", "ui/src/icon", "Icon (primitive)", []]]],
                  ["RowName", "Primitive", "ui/src/row", "", []],
                ],
              ],
            ],
          ],
        ],
      ],
    ]);
  });

  it("gives each part its box: the element it draws", () => {
    const { screen, content } = draw();
    const [fold] = readParts(content);
    expect(fold?.element.getAttribute("data-slot")).toBe("collapsible");
    expect(fold?.children[0]?.element).toBe(screen.getByRole("button", { name: "Open" }));
  });

  it("finds the innermost part around an element, by its path, and every part along it", () => {
    const { screen, content } = draw();
    const parts = readParts(content);
    // The word "Open" is a plain span: it belongs to the trigger around it.
    const path = pathTo(parts, screen.getByText("Open")) ?? [];
    expect(path).toEqual([0, 0]);
    expect(partsAlong(parts, path).map((part) => part.name)).toEqual(["Collapsible", "CollapsibleTrigger"]);
    // The Button's plain wrapper is the panel's; the Button is its own.
    const go = screen.getByRole("button", { name: "Go" });
    expect(partsAlong(parts, pathTo(parts, go.parentElement as Element) ?? []).map((part) => part.name)).toEqual(["Collapsible", "CollapsiblePanel"]);
    expect(partsAlong(parts, pathTo(parts, go) ?? []).map((part) => part.name)).toEqual(["Collapsible", "CollapsiblePanel", "Button"]);
    expect(pathTo(parts, content)).toBeUndefined();
    expect(partsAlong(parts, [0, 9])).toEqual([]);
  });

  it("leaves an Icon's paths to the Icon", () => {
    const { screen, content } = draw();
    const icon = readParts(content)[0]?.children[0]?.children[0];
    const path = screen.shadow.querySelector("svg path") as Element;
    expect(icon?.element.tagName.toLowerCase()).toBe("svg");
    expect(partsAlong(readParts(content), pathTo(readParts(content), path) ?? []).at(-1)?.name).toBe("CheckIcon");
  });

  it("lets a page hide a part, keeping what is in it, or rename one", () => {
    const { content } = draw();
    const parts = readParts(content, { hide: ["CollapsiblePanel"], rename: { CheckIcon: "Tick" } });
    expect(parts[0]?.children.map((part) => part.name)).toEqual(["CollapsibleTrigger", "Button", "Row"]);
    expect(parts[0]?.children[0]?.children[0]?.name).toBe("Tick");
  });

  it("reads none where React keeps no fiber", () => {
    expect(readParts(document.createElement("div"))).toEqual([]);
  });

  it("reads the tree React has committed, after a render took a part away", () => {
    const { screen } = { screen: renderInSurface(<Shifting />) };
    const content = screen.shadow.querySelector("[data-content]") as Element;
    expect(readParts(content).map((part) => part.name)).toEqual(["Tag", "Button"]);
    act(() => screen.shadow.querySelector("button")?.click());
    const parts = readParts(content);
    expect(parts.map((part) => part.name)).toEqual(["Button"]);
    expect(parts[0]?.element.textContent).toBe("Last");
  });

  it("finds content a portal draws into an element outside the surface", () => {
    const outside = document.body.appendChild(document.createElement("div"));
    try {
      renderInSurface(
        <div>
          {createPortal(
            <div data-content="">
              <Button>Go</Button>
            </div>,
            outside,
          )}
        </div>,
      );
      const content = outside.querySelector("[data-content]") as Element;
      expect(said(readParts(content))).toEqual([["Button", "Primitive", "ui/src/button", "button (UI SDK)", []]]);
    } finally {
      cleanup();
      outside.remove();
    }
  });

  it("keeps what it learned of a component past React's limit on development stacks", () => {
    const first = renderInSurface(
      <div data-content="">
        <Kbd>K</Kbd>
      </div>,
    );
    expect(said(readParts(first.shadow.querySelector("[data-content]") as Element))).toEqual([["Kbd", "Primitive", "ui/src/kbd", "", []]]);
    cleanup();
    // React gives real stacks to the first 10,000 elements it makes in a second; the rest share a stand-in's.
    const past = renderInSurface(
      <div data-content="">
        {Array.from({ length: 10_001 }, (_, index) => (
          <span key={index} hidden />
        ))}
        <Kbd>K</Kbd>
      </div>,
    );
    expect(said(readParts(past.shadow.querySelector("[data-content]") as Element))).toEqual([["Kbd", "Primitive", "ui/src/kbd", "", []]]);
  });
});
