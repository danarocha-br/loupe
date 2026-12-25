// One order for an object's members, where their order says nothing: the meta files and the ledger are written with
// it, so a rerun writes the same bytes, and two flag values are compared by it. It runs in the browser too, so it
// imports nothing.

/** A `JSON.stringify` replacer that writes each object's members in byte order, never locale order (number-like keys
 *  stay first, as `JSON.stringify` always puts them). Arrays keep theirs. */
export function sortedKeys(_key: string, value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)));
}
