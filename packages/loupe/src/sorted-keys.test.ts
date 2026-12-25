import { describe, expect, it } from "vitest";
import { sortedKeys } from "./sorted-keys.js";

describe("JSON with sorted keys", () => {
  it("writes every object's members in byte order, keeping arrays' order", () => {
    const value = { b: [{ d: 1, c: undefined, a: 2 }, 3, 1], a: { z: null, B: true }, B: new Date(0) };
    expect(JSON.stringify(value, sortedKeys)).toBe('{"B":"1970-01-01T00:00:00.000Z","a":{"B":true,"z":null},"b":[{"a":2,"d":1},3,1]}');
  });

  it("leaves a value that holds no object as it is", () => {
    expect(JSON.stringify("b", sortedKeys)).toBe('"b"');
    expect(JSON.stringify(null, sortedKeys)).toBe("null");
    expect(JSON.stringify(undefined, sortedKeys)).toBeUndefined();
  });
});
