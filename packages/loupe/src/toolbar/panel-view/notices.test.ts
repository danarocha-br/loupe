// A notice's glyph, by its kind, and an Instance note's, by its reason: the ones Paper
// draws each get their own, and every other kind or reason the warning.

import { describe, expect, it } from "vitest";
import { type PrintedCommand, REPO_ROOT } from "../../command-line.js";
import type { LayerStatus } from "../../layer-status.js";
import { layerNotice, noteGlyph, notGeneratedNotice, overridesOffNotice } from "./notices.js";
import { commandTitle, toReadProps } from "./words.js";

const COMMAND: PrintedCommand = { text: "pnpm -C apps/app exec loupe generate", from: REPO_ROOT };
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

describe("where to run the command", () => {
  const AWAY: PrintedCommand = { text: "pnpm exec loupe generate", from: 'the app\'s folder "apps/a&b"' };

  it("is the sentence's, and the command a notice shows holds nothing else", () => {
    const notices = [
      layerNotice({ ...INTACT, command: AWAY, missing: true }),
      layerNotice({ ...INTACT, command: AWAY, format: { layer: 0, runtime: 1, newer: false } }),
      layerNotice({ ...INTACT, command: AWAY, stale: [{ source: "ds/button.tsx", components: ["Button"], changed: ["ds/button.tsx"] }] }),
      notGeneratedNotice(["MemberNote"], AWAY),
    ];
    for (const notice of notices) {
      expect(notice?.command, notice?.kind).toBe(AWAY.text);
      expect(notice?.body, notice?.kind).toContain(`from ${AWAY.from}`);
      expect(notice?.body, notice?.kind).not.toContain(REPO_ROOT);
    }
    expect(toReadProps(AWAY)).toBe('from the app\'s folder "apps/a&b" to read its props.');
  });

  it("is added to a tooltip only where it isn't the repo root", () => {
    expect(commandTitle(COMMAND)).toBe(COMMAND.text);
    expect(commandTitle(AWAY)).toBe('pnpm exec loupe generate, from the app\'s folder "apps/a&b"');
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
