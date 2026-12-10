// The files a Save writes: the allow-list, as plain path rules both sides read. The page tags a tweak
// whose file isn't on it "copy only" and never sends it; the workbench's dev server builds its map of
// writable files from the same rules, at the repository's root, and looks a record's file up in it, never
// resolving a path the page sent. One module of plain values, like `../../hot.ts`, so the server and the
// page can't disagree; it imports nothing.
//
// `packages/patterns/src` below is a path the server reads at runtime, not an import: the workbench
// imports nothing outside its package (`../copy.test.ts`).
//
// Never shipped, nothing from Loupe.

/** One rule: a file by its repo-relative path, or every file under a folder with an extension. */
export type SavableRule = { readonly file: string } | { readonly folder: string; readonly extension: string };

/** The two `tokens.ts`, and every `.css` in the `src` of `@loupe/ui` and `@loupe/patterns`. */
export const SAVABLE: readonly SavableRule[] = [
  { file: "packages/ui/src/tokens.ts" },
  { file: "packages/patterns/src/tokens.ts" },
  { folder: "packages/ui/src", extension: ".css" },
  { folder: "packages/patterns/src", extension: ".css" },
];

/**
 * Whether Save writes `file`, a repo-relative path with `/`: one a rule names, spelled plainly. A path with
 * a `.` or `..` segment, an empty one, a backslash or a leading slash is never one, whatever it would
 * resolve to.
 */
export function isSavable(file: string): boolean {
  const parts = file.split("/");
  if (file.includes("\\") || parts.some((part) => part === "" || part === "." || part === "..")) return false;
  return SAVABLE.some((rule) =>
    "file" in rule ? file === rule.file : file.startsWith(`${rule.folder}/`) && file.endsWith(rule.extension) && file.length > rule.folder.length + 1 + rule.extension.length,
  );
}
