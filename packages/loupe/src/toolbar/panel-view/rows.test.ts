// A prop's glyph, decided from its name's words, its kind and its options: each kind by the
// names that take it, the names that only look like them, and where two rules meet, the one
// that decides.

import { describe, expect, it } from "vitest";
import type { PropGlyph } from "@loupe/patterns";
import { glyphOf } from "./rows.js";

type Row = Parameters<typeof glyphOf>[0];
const prop = (name: string, more: Partial<Row> = {}): Row => ({ name, ...more });
const ON_OFF = { options: [true, false] } as const;

describe("glyphOf", () => {
  const cases: [PropGlyph, Row[]][] = [
    ["size", [prop("size"), prop("iconSize"), prop("fontSize")]],
    ["variant", [prop("variant"), prop("intent"), prop("appearance"), prop("kind")]],
    ["colour", [prop("tone"), prop("color"), prop("colour"), prop("colorScheme"), prop("theme")]],
    ["off", [prop("disabled", ON_OFF), prop("hidden", ON_OFF), prop("readOnly", ON_OFF)]],
    ["focus", [prop("autoFocus", ON_OFF), prop("focusable"), prop("onFocusOutside")]],
    ["text", [prop("children"), prop("label", { text: true })]],
    ["state", [prop("open", { state: true, ...ON_OFF }), prop("value", { state: true })]],
    ["toggle", [prop("loop", ON_OFF), prop("asChild", { options: [false, true] })]],
    ["align", [prop("align"), prop("alignOffset"), prop("justify")]],
    ["side", [prop("side"), prop("sideOffset"), prop("placement"), prop("position"), prop("tooltip-placement")]],
    ["layer", [prop("modal", ON_OFF), prop("overlay")]],
    ["code", [prop("className"), prop("class"), prop("style"), prop("contentClassName"), prop("buttonStyle")]],
    [
      "other",
      [
        prop("type"),
        prop("href"),
        prop("count", { options: [1, 2] }),
        prop("loop", { options: [true] }),
        // A word inside another word is not that word.
        prop("onInteractOutside"),
        prop("composition"),
        prop("milestone"),
        prop("fontStyle", { options: ["normal", "italic"] }),
      ],
    ],
  ];
  it.each(cases)("draws %s for its names", (glyph, rows) => {
    expect(rows.map((row) => [row.name, glyphOf(row)])).toEqual(rows.map((row) => [row.name, glyph]));
  });

  it("decides by the first rule that matches", () => {
    // A class name before anything its name holds, a colour before a variant, focus before off.
    expect(glyphOf(prop("overlayClassName"))).toBe("code");
    expect(glyphOf(prop("colorVariant"))).toBe("colour");
    expect(glyphOf(prop("disableFocus", ON_OFF))).toBe("focus");
    // A State prop draws its state, whatever its name, and not a toggle when it is true or false.
    expect(glyphOf(prop("open", { state: true, ...ON_OFF }))).toBe("state");
    expect(glyphOf(prop("modal", { state: true, ...ON_OFF }))).toBe("state");
    expect(glyphOf(prop("selectedColor", { state: true }))).toBe("state");
    // A side or an alignment that is label text still draws where it goes.
    expect(glyphOf(prop("align", { text: true }))).toBe("align");
  });
});
