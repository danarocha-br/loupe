// What the workbenches' dev server (`../vite.ts`, `../save.ts`) and the shell (`index.tsx`) say to
// each other: a module of plain values and types both can import, the one in Node and the other in
// the page.

/** Files' text by repository path: `packages/ui/src/tokens.ts`. */
export type FileTexts = Record<string, string>;

/** The event the dev server sends with the whole stylesheet, once a `.css` it is made of changes, or a `tokens.ts` Save wrote. */
export const STYLESHEET_EVENT = "loupe:workbench-stylesheet";

/**
 * What the stylesheet event carries: the whole stylesheet, and the text of each `.css` that changed
 * since the last one was sent, a hand edit's too, so the shell's store follows any `.css` edit.
 */
export type StylesheetUpdate = { stylesheet: string; files: FileTexts };

/** The event the dev server sends to every tab of its workbench once a Save has written: the written files' text, as the answer carries it. */
export const SAVED_EVENT = "loupe:workbench-saved";

export type SavedUpdate = { files: FileTexts };

/** Where the page sends a Save: a `POST` of `{ records }`, as JSON: the frame's savable tweak records alone, as `planSave` tags them; one the server wouldn't write refuses the whole Save. */
export const SAVE_PATH = "/__loupe/save";

/** The header a Save carries the page's token in. */
export const SAVE_HEADER = "x-loupe-save";

/** The `<meta name>` the dev server puts its token in, minted as it starts. No meta, no Save: a build, a test, a server without the plugin. */
export const SAVE_TOKEN_META = "loupe-save-token";

/** A file by its repository path, and its whole text. */
export type FileText = { file: string; text: string };

/** A file a Save wrote: its text now, and how many of its lines changed. */
export type SavedFile = FileText & { lines: number };

/** A token Save wrote that `packages/loupe/DESIGN.md`'s front matter names too: `space-lg`, as `spacing.lg`. DESIGN.md is written by hand, so it has to be updated to match. */
export type DesignNamed = { token: string; entry: string };

/** A token whose value in its file isn't the one the tweak is from: `space-lg` is `14` there now. A file changed while Save was writing names the file alone. */
export type MovedToken = { file: string; token?: string; now?: string };

/**
 * The dev server's answer to a Save, by its HTTP status. Never an absolute path, and no text but what
 * Save wrote, or read for a refusal.
 * - 200 `saved`: every file written, and the tokens DESIGN.md names among those saved.
 * - 409 `moved`: what moved, and the text on disk of each file that did, for the page to rebase on.
 * - 422 `not-savable`: a tweak the server won't write, though the page sent it (the disagreement is logged); its file, where it named one plainly.
 * - 403 `forbidden`, a stale token or a foreign or missing `Origin`; 423 `busy`, the Save lock not had within 5 s.
 * - 500 `unwritten`: nothing written, everything rolled back; the file that failed, where one did, and the OS's reason (`EACCES`).
 * - 500 `partial`: the files a failed rollback left written, with their text, and the file that wasn't.
 * - 400 `invalid`, 405, 413 and 415: a request the page never makes.
 */
export type SaveAnswer =
  | { outcome: "saved"; files: SavedFile[]; designMd: DesignNamed[] }
  | { outcome: "moved"; moved: MovedToken[]; files: FileText[] }
  | { outcome: "not-savable"; file?: string }
  | { outcome: "forbidden" }
  | { outcome: "busy" }
  | { outcome: "unwritten"; file?: string; reason: string }
  | { outcome: "partial"; written: FileText[]; unwritten: string; reason: string }
  | { outcome: "invalid" | "method-not-allowed" | "too-large" | "unsupported-media-type" };
