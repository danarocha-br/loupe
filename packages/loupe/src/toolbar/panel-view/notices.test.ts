// An Instance note's glyph, by its reason: the three Paper draws each get their own, and every
// other reason the warning.

import { describe, expect, it } from "vitest";
import { noteGlyph } from "./notices.js";

describe("noteGlyph", () => {
  it("draws a server, a card struck through and a circle struck through for their reasons, the warning for the rest", () => {
    const kinds = ["server", "unadapted", "overrides-off", "spreads", "no-meta", "no-editable"] as const;
    expect(kinds.map((kind) => [kind, noteGlyph(kind)])).toEqual([
      ["server", "server"],
      ["unadapted", "no-adapter"],
      ["overrides-off", "overrides-off"],
      ["spreads", "other"],
      ["no-meta", "other"],
      ["no-editable", "other"],
    ]);
  });
});
