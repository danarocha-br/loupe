// The Playground's code line: what a caller would write for the props pressed, every default
// left out, a required prop always written, a number in braces; and the same code broken over
// lines where it is long, as View code shows it and Copy code copies it.

import { describe, expect, it } from "vitest";
import { codeBlock, codeLine, playground, resolve } from "./doc.js";

type Props = { tone: string; n: number; variant: string; round: boolean };

const spec = playground<Props>({
  name: "Mark",
  controls: [
    { prop: "tone", values: ["info", "changed"], default: "info", required: true },
    { prop: "n", values: [1, 12], default: 1, required: true },
    { prop: "variant", values: ["plain", "ringed"], default: "plain" },
    { prop: "round", values: [false, true], default: false },
  ],
  render: () => null,
  children: () => "",
});

describe("the Playground's code line", () => {
  it("writes a required prop even at the value it starts at, and a number in braces", () => {
    expect(codeLine(spec, resolve(spec, {}))).toBe('<Mark tone="info" n={1} />');
  });

  it("leaves out a prop at its default, and writes one pressed away from it", () => {
    expect(codeLine(spec, resolve(spec, { tone: "changed", n: 12, variant: "ringed", round: true }))).toBe('<Mark tone="changed" n={12} variant="ringed" round />');
  });

  it("writes a string a quoted attribute can't hold, and children that aren't JSX text, as a JS string", () => {
    const drawn = resolve(spec, {});
    expect(codeLine(spec, drawn, { label: 'Say "hi"', note: "1. A line\n2. A line", path: "a\\b", hint: "a < b", children: "a < b {name}" })).toBe(
      '<Mark tone="info" n={1} label={"Say \\"hi\\""} note={"1. A line\\n2. A line"} path={"a\\\\b"} hint={"a < b"}>{"a < b {name}"}</Mark>',
    );
    expect(codeLine(spec, drawn, { children: "Ship" })).toBe('<Mark tone="info" n={1}>Ship</Mark>');
    expect(codeLine(spec, drawn, { children: "a > b }" })).toBe('<Mark tone="info" n={1}>{"a > b }"}</Mark>');
    expect(codeLine(spec, drawn, { children: "line1\nline2" })).toBe('<Mark tone="info" n={1}>{"line1\\nline2"}</Mark>');
  });

  it("writes a character reference as a JS string, which JSX would read as the character it names, and a lone & as it is", () => {
    const drawn = resolve(spec, {});
    expect(codeLine(spec, drawn, { label: "a &amp; b", note: "&#60;b", hint: "Save & close", children: "&lt;b&gt;" })).toBe(
      '<Mark tone="info" n={1} label={"a &amp; b"} note={"&#60;b"} hint="Save & close">{"&lt;b&gt;"}</Mark>',
    );
    expect(codeLine(spec, drawn, { children: "Save & close" })).toBe('<Mark tone="info" n={1}>Save & close</Mark>');
  });

  it("leaves the Playground's own children as the JSX its author wrote", () => {
    const withIcon = playground<{ tone: string }>({
      name: "Mark",
      controls: [{ prop: "tone", values: ["info"], default: "info", required: true }],
      render: () => null,
      children: () => "<Icon />Save",
    });
    expect(codeLine(withIcon, resolve(withIcon, {}))).toBe('<Mark tone="info"><Icon />Save</Mark>');
  });
});

describe("the Playground's code, as View code and Copy code have it", () => {
  const dialog = playground<{ heading: string; note: string; wide: boolean }>({
    name: "Dialog",
    controls: [
      { prop: "heading", values: ["Go?", "Discard these drafts?"], default: "Go?", required: true },
      { prop: "note", values: ["", "They can't come back."], default: "" },
      { prop: "wide", values: [false, true], default: false },
    ],
    render: () => null,
    children: () => "<Icon />Discard all of these drafts",
  });

  it("is its line while that is short", () => {
    const drawn = resolve(spec, {});
    expect(codeBlock(spec, drawn)).toBe(codeLine(spec, drawn));
  });

  it("puts its children on a line of their own, then its props too where they are too many for one", () => {
    expect(codeBlock(dialog, resolve(dialog, {}))).toBe('<Dialog heading="Go?">\n  <Icon />Discard all of these drafts\n</Dialog>');
    expect(codeBlock(dialog, resolve(dialog, { heading: "Discard these drafts?", note: "They can't come back.", wide: true }))).toBe(
      ["<Dialog", '  heading="Discard these drafts?"', '  note="They can\'t come back."', "  wide", ">", "  <Icon />Discard all of these drafts", "</Dialog>"].join("\n"),
    );
  });

  it("closes a component with no children on the line its props end on, or one of its own", () => {
    const drawn = resolve(spec, { tone: 'a tone "in quotes" that is long', variant: "ringed", round: true });
    expect(codeBlock(spec, drawn).split("\n").at(-1)).toBe("/>");
  });
});
