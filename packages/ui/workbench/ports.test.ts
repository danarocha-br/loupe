// The ports each workbench links to the other at (`ports.ts`): the dev servers' own, or the
// visual check's where it names them.

import { describe, expect, it } from "vitest";
import { WORKBENCH_PORTS, workbenchPorts } from "./ports.js";

describe("the workbenches' ports", () => {
  it("are the dev servers' own when nothing names others", () => {
    expect(WORKBENCH_PORTS).toEqual({ ui: 3200, patterns: 3201 });
    expect(workbenchPorts(undefined)).toBe(WORKBENCH_PORTS);
    expect(workbenchPorts("")).toBe(WORKBENCH_PORTS);
  });

  it("are the ones the visual check names, each it leaves out at its own", () => {
    expect(workbenchPorts('{"ui":3300,"patterns":3320}')).toEqual({ ui: 3300, patterns: 3320 });
    expect(workbenchPorts('{"patterns":3320}')).toEqual({ ui: 3200, patterns: 3320 });
    expect(workbenchPorts('{"ui":"3300"}')).toEqual(WORKBENCH_PORTS);
  });

  it("are the dev servers' own when what names them isn't JSON", () => {
    expect(workbenchPorts("ui=3300")).toBe(WORKBENCH_PORTS);
  });
});
