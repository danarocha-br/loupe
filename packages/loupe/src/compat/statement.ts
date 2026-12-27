// Names the minor series 0.x was tested on, never a range.
export const STATEMENT =
  "Loupe 0.x supports: Next.js 16.3 with the App Router and Turbopack in development, " +
  "on Node 22 or Bun; a pnpm workspace (an npm one is not tested yet) " +
  "or a single app with no workspace (not tested yet); " +
  "TypeScript; one design system kept as a workspace package with its source (shadcn on Base UI; " +
  "an app's own components are not tested yet).";

export type Grade = "supported" | "untested" | "unsupported";

/** Every item the check grades, by its stable key: what `--accept-untested` may name. */
export const ITEM_KEYS = ["next", "router", "bundler", "runtime", "workspace", "typescript", "designSystem"] as const;

export type Item = {
  /** Stable key, recorded in the ledger with `seen` when an untested item is accepted. */
  key: (typeof ITEM_KEYS)[number];
  grade: Grade;
  /** What was found, as the line prints it. */
  label: string;
  /** The value the ledger remembers; a changed value asks again. */
  seen: string;
  /** Untested: one sentence of risk. Unsupported: what Loupe needs. */
  detail?: string;
  /** Unsupported only, when a fix exists. */
  fix?: string;
};
