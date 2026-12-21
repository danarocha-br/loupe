// A value as the Proposal's JSON holds it: how the builder turns what an Instance
// showed into JSON, and caps a Current value. It reads only the Toolbar's formatting
// of a value, the Proposal's strings and its types.

import { formatCurrent } from "../toolbar/format.js";
import { capText } from "./strings.js";
import type { JsonValue } from "./types.js";

/** A value as JSON: functions, elements and other non-JSON values become how the Toolbar shows them. */
export function toJson(value: unknown, seen: WeakSet<object> = new WeakSet()): JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  const plain =
    Array.isArray(value) ||
    (typeof value === "object" && !("$$typeof" in value) && Object.getPrototypeOf(value) === Object.prototype);
  if (!plain) return formatCurrent(value);
  const object = value as object;
  if (seen.has(object)) return "[Circular]";
  seen.add(object);
  const result: JsonValue = Array.isArray(object)
    ? object.map((inner) => toJson(inner, seen))
    : Object.fromEntries(Object.entries(object).map(([key, inner]) => [key, toJson(inner, seen)]));
  seen.delete(object);
  return result;
}

/** Half of a character: what a cut by UTF-16 unit leaves at the end. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/**
 * A Current value as the JSON holds it: page text, capped at 500 characters (ADR 0013).
 * A string keeps its first 500; an object or array over 500 becomes the short text
 * the Toolbar shows for it. Either way `cut` says so.
 */
export function cappedCurrent(value: JsonValue): { value: JsonValue; cut: boolean } {
  if (typeof value === "string") {
    const kept = capText(value);
    return { value: kept.text, cut: kept.cut };
  }
  if (value === null || typeof value !== "object") return { value, cut: false };
  if (!capText(JSON.stringify(value)).cut) return { value, cut: false };
  // The Toolbar's short text ends where it cuts, which can be inside a character.
  return { value: formatCurrent(value).replace(LONE_SURROGATE, ""), cut: true };
}
