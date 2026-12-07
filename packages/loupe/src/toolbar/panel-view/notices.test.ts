// A notice's glyph, by its kind, and an Instance note's, by its reason: the ones Paper
// draws each get their own, and every other kind or reason the warning.

import { describe, expect, it } from "vitest";
import type { LayerStatus } from "../../layer-status.js";
import { layerNotice, noteGlyph, notGeneratedNotice, overridesOffNotice } from "./notices.js";

const COMMAND = "pnpm -C apps/app exec loupe generate";
const INTACT: LayerStatus = { command: COMMAND, missing: false, format: null, stale: [], notGenerated: null };

describe("a notice's glyph", () => {
  it("is the missing layer's dashed layers, Overrides' slashed circle, and the warning for the rest", () => {
    const notices = [
      layerNotice({ ...INTACT, missing: true }),
      layerNotice({ ...INTACT, format: { layer: 2, runtime: 1, newer: true } }),
      layerNotice({ ...INTACT, stale: [{ source: "ds/button.tsx", components: ["Button"], changed: ["ds/button.tsx"] }] }),
      notGeneratedNotice(["MemberNote"], COMMAND),
      overridesOffNotice("React reported no fiber."),
    ];
    expect(notices.map((notice) => [notice?.kind, notice?.glyph])).toEqual([
      ["missing", "layers-dashed"],
      ["format", "warning"],
      ["stale", "warning"],
      ["not-generated", "warning"],
      ["overrides-off", "circle-slash"],
    ]);
  });
});

describe("noteGlyph", () => {
  it("draws a server and a card struck through for their reasons, the warning for the rest", () => {
    const kinds = ["server", "unadapted", "overrides-off", "spreads", "no-meta", "no-editable"] as const;
    expect(kinds.map((kind) => [kind, noteGlyph(kind)])).toEqual([
      ["server", "server"],
      ["unadapted", "no-adapter"],
      ["overrides-off", "other"],
      ["spreads", "other"],
      ["no-meta", "other"],
      ["no-editable", "other"],
    ]);
  });
});
