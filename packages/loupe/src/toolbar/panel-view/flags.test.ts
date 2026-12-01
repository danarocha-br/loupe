// A flag's glyph, decided from its options: a toggle for a flag that is on or off (declared so,
// or with no options, offered as on and off), a tag for any other.

import { describe, expect, it } from "vitest";
import { flagsCard } from "./flags.js";

describe("flagsCard's glyphs", () => {
  it("draws a toggle for on or off and a tag for other options, previewed or not", () => {
    const card = flagsCard({
      status: "ready",
      definitions: [
        { key: "beta-banner" },
        {
          key: "dark-mode",
          options: [
            { value: true, label: "On" },
            { value: false, label: "Off" },
          ],
        },
        { key: "plan-tier", options: [{ value: "free" }, { value: "pro" }, { value: "team" }] },
        { key: "retries", options: [{ value: 0 }, { value: 1 }] },
        { key: "only-on", options: [{ value: true }] },
      ],
      overrides: { "plan-tier": "pro", "beta-banner": true, "left-over": "x" },
      error: null,
    });
    expect(card.rows.map((row) => [row.key, row.glyph, row.previewing])).toEqual([
      ["beta-banner", "toggle", true],
      ["dark-mode", "toggle", false],
      ["plan-tier", "tag", true],
      ["retries", "tag", false],
      ["only-on", "tag", false],
      // Not declared: no options to read, so a tag.
      ["left-over", "tag", true],
    ]);
  });
});
