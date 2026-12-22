// Whether two flag values are the same: a flag's option and the override it is
// previewed with. Its own module, so the Feature flags card's words (`panel-view/flags.ts`)
// don't pull the store's Server Actions into their import graph.

export function sameFlagValue(a: unknown, b: unknown): boolean {
  return written(a) === written(b);
}

/** A value as JSON with each object's members in one order, since their order says nothing. */
function written(value: unknown): string | undefined {
  return JSON.stringify(value, (_, at: unknown) =>
    typeof at === "object" && at !== null && !Array.isArray(at)
      ? Object.fromEntries(Object.entries(at).sort(([a], [b]) => (a < b ? -1 : 1)))
      : at,
  );
}
