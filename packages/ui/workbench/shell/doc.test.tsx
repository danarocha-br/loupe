// The Playground's code line: what a caller would write for the props pressed, every default
// left out, a required prop always written, a number in braces.

import { describe, expect, it } from "vitest";
import { codeLine, playground, resolve } from "./doc.js";

type Props = { tone: string; n: number; look: string; round: boolean };

const spec = playground<Props>({
  name: "Mark",
  controls: [
    { prop: "tone", values: ["info", "changed"], default: "info", required: true },
    { prop: "n", values: [1, 12], default: 1, required: true },
    { prop: "look", values: ["plain", "ringed"], default: "plain" },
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
    expect(codeLine(spec, resolve(spec, { tone: "changed", n: 12, look: "ringed", round: true }))).toBe('<Mark tone="changed" n={12} look="ringed" round />');
  });
});
