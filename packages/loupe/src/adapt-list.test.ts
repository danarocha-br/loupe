import { describe, expect, it } from "vitest";
import { leadsOut, parseAdaptList } from "./adapt-list.js";

const list = (fields: Record<string, unknown>) =>
  JSON.stringify({ app: ["apps/web"], designSystem: ["packages/ui"], modules: {}, ...fields });

describe("parseAdaptList", () => {
  it("reads a format 2 file's components folder", () => {
    const parsed = parseAdaptList(list({ formatVersion: 2, components: { "packages/ui": "packages/ui/src/components/" } }));
    expect(parsed).toMatchObject({ formatVersion: 2, components: { "packages/ui": "packages/ui/src/components" } });
  });

  it("reads a format 1 file, which names none, as <root>/components", () => {
    expect(parseAdaptList(list({ formatVersion: 1 }))).toMatchObject({
      formatVersion: 1,
      components: { "packages/ui": "packages/ui/components" },
    });
  });

  it("takes a design system that is its own components folder", () => {
    expect(parseAdaptList(list({ formatVersion: 2, components: { "packages/ui": "packages/ui" } })).components).toEqual({
      "packages/ui": "packages/ui",
    });
  });

  it.each([
    [{ formatVersion: 3 }, "formatVersion is 3, this Loupe reads 1 and 2"],
    [{ formatVersion: 2 }, "components must be an object"],
    [{ formatVersion: 2, components: [] }, "components must be an object"],
    [{ formatVersion: 2, components: { "packages/ui": 1 } }, 'components["packages/ui"] must be a path'],
    [{ formatVersion: 2, components: {} }, 'components must name the components folder of "packages/ui"'],
    [
      { formatVersion: 2, components: { "packages/ui": "packages/ui/c", "packages/x": "packages/x" } },
      'components["packages/x"] names no designSystem root',
    ],
    [{ formatVersion: 2, components: { "packages/ui": "packages/uikit/components" } }, 'components["packages/ui"] must be inside it'],
  ])("refuses %j", (fields, reason) => {
    expect(() => parseAdaptList(list(fields), "x/adapt-list.json")).toThrow(reason);
  });

  // Its containment is read from the letters, so they must be plain: `..` leads out, and `//` places no source.
  it.each(["packages/ui/../other/components", "packages/ui//src/components", "packages/ui/./components", "/packages/ui/components"])(
    "refuses the components folder %s",
    (folder) => {
      const fields = { formatVersion: 2, components: { "packages/ui": folder } };
      expect(() => parseAdaptList(list(fields))).toThrow('components["packages/ui"] must be a plain path');
    },
  );
});

describe("leadsOut", () => {
  it.each(["..", "../x", "../..", "/elsewhere"])("says %s leads out of the folder it was taken from", (relative) => {
    expect(leadsOut(relative)).toBe(true);
  });

  it.each(["", ".", "x", "..x", "..x/y", "x/..y"])("says %j stays inside", (relative) => {
    expect(leadsOut(relative)).toBe(false);
  });
});
