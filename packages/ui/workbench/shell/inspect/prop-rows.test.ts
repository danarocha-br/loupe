// @vitest-environment jsdom
// The Props section's rows (prop-rows.ts): a prop given a value says it, marked where its default
// is known and isn't it; one not given says its default, the generator's first, else the one its
// state attribute says, else "default"; the props that can change come first, the rest inspect
// only with their reason, and what the component was given that its type doesn't declare after them.

import { describe, expect, it } from "vitest";
import type { ComponentMeta, PropMeta } from "../../props-file.js";
import { type PropRow, propRows } from "./prop-rows.js";

const options = (values: (string | number | boolean)[], value?: string | number | boolean | null, expression?: string): PropMeta => ({
  editable: true,
  kind: "options",
  options: values,
  status: "type-only",
  from: "repo",
  ...(value !== undefined ? { default: { source: "destructure", value, ...(expression ? { expression } : {}) } } : {}),
});
const inspectOnly = (reason: string): PropMeta => ({ editable: false, reason, from: "repo" });
const meta = (props: Record<string, PropMeta>): ComponentMeta => ({ shape: "function", props });

/** An element with these attributes, as a component draws it. */
function drawn(attributes: Record<string, string>): Element {
  const element = document.createElement("button");
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

/** A row's name, value and where it comes from, in one line: `size lg given, marked`. */
const line = (row: PropRow) => [row.name, row.value ?? "—", row.origin === "passed" ? (row.changed ? "given, marked" : "given") : row.origin].join(" ");

describe("a prop's value", () => {
  it("is the one it was given, marked where the generator's default is known and isn't it", () => {
    const rows = propRows(meta({ variant: options(["primary", "soft"]), type: options(["button", "submit"], "button"), size: options(["md", "lg"], "md") }), { name: "Button", file: "f", props: { variant: "primary", type: "button", size: "lg" } }, drawn({}));
    expect(rows.editable.map(line)).toEqual(["variant primary given", "type button given", "size lg given, marked"]);
  });

  it("not given, is the generator's default, else its state attribute's, in kebab-case, else not known", () => {
    const rows = propRows(
      meta({ type: options(["button", "submit"], "button"), size: options(["md", "lg"]), iconOnly: options([false, true]), loose: options([false, true]), tone: options(["a", "b"]) }),
      { name: "Button", file: "f", props: {} },
      drawn({ "data-size": "lg", "data-icon-only": "" }),
    );
    expect(rows.editable.map(line)).toEqual(["type button default", "size lg default", "iconOnly true default", "loose — unknown", "tone — unknown"]);
  });

  it("leaves a switch's value unknown where its attribute isn't drawn, though its others are: it may write none", () => {
    const rows = propRows(meta({ disabled: options([false, true]), variant: options(["soft", "tool"]), label: inspectOnly("OPEN TEXT") }), { name: "Badge", file: "f", props: { label: "Two" } }, drawn({ "data-variant": "soft" }));
    expect(rows.editable.map(line)).toEqual(["disabled — unknown", "variant soft default"]);
  });

  it("takes the exceptions the workbench declares: Chip's isDefault is data-default, Toggle's marksPressed data-unmarked turned over", () => {
    const chip = propRows(meta({ isDefault: options([false, true]) }), { name: "Chip", file: "f", props: {} }, drawn({ "data-default": "" }));
    expect(chip.editable.map(line)).toEqual(["isDefault true default"]);
    const toggle = (attributes: Record<string, string>) => propRows(meta({ marksPressed: options([false, true]), variant: options(["soft", "tool"]) }), { name: "Toggle", file: "f", props: { variant: "tool" } }, drawn(attributes)).editable.map(line);
    expect(toggle({ "data-unmarked": "", "data-variant": "tool" })).toEqual(["marksPressed false default", "variant tool given"]);
    // The one turned over left out: not known, as any other's.
    expect(toggle({ "data-variant": "tool" })).toEqual(["marksPressed — unknown", "variant tool given"]);
  });

  it("reads a default the generator wrote as an expression as none, and a number among numbers as a number", () => {
    const rows = propRows(meta({ mode: options(["text", "code"], null, "text"), size: options([12, 14]) }), { name: "Icon", file: "f", props: {} }, drawn({ "data-size": "14" }));
    expect(rows.editable.map(line)).toEqual(["mode — unknown", "size 14 default"]);
    expect(rows.editable[1]?.options).toEqual([12, 14]);
  });
});

describe("the rows' order", () => {
  it("puts the props that can change first, then the rest with their reason, then what its type doesn't declare", () => {
    const rows = propRows(meta({ onClick: inspectOnly("FUNCTION"), variant: options(["primary", "soft"]) }), { name: "Button", file: "f", props: { onClick: () => {}, variant: "soft", title: "Tool", key: "k" } }, drawn({ "data-variant": "soft" }));
    expect(rows.editable.map((row) => row.name)).toEqual(["variant"]);
    expect(rows.inspectOnly.map((row) => [row.name, row.value, row.reason])).toEqual([
      ["onClick", "function", "FUNCTION"],
      ["title", "Tool", "PASSED ON"],
    ]);
  });

  it("without a props file, gives the props it was given alone: words, numbers, on and off", () => {
    const rows = propRows(undefined, { name: "Badge", file: "f", props: { n: 2, label: "Two", children: "x", onClick: () => {} } }, drawn({}));
    expect(rows.editable.map(line)).toEqual(["n 2 given", "label Two given"]);
    expect(rows.inspectOnly).toEqual([]);
  });
});
