// Save in Tweak mode (the Save map's S4: its tickets 03 and 04): a frame's savable tweaks written into
// the files they come from, in the working tree only, through the workbench's dev server
// (`../../save.ts`, `POST /__loupe/save`). "Save…" is first in the tweak list's actions, with the Tweak
// switch on or off, as Copy changes is; the confirm popover is the guard against accidents. It is
// there only where the page has the server's token (`<meta name="loupe-save-token">`): no meta, no
// server to save through (a test, a build).
//
// - **Its name** carries the count, "Save 2 of 3 tweaks…" where a prop or a swap stays to copy, and it
//   is `aria-disabled` with the reason where nothing can be saved. A copy-only row in the list is
//   tagged with why (`tweak.tsx`).
// - **The popover**, a non-modal dialog in the view's own: the copy's plain-words header, the files,
//   Save and Cancel, focus on its Save so Enter confirms. Esc closes it alone, focus back on "Save…"
//   (the view holds its `cancel` for it, as for a pin); a press outside cancels. No shortcut.
// - **While saving**, its Save reads "Saving…", `aria-disabled`, the popover `aria-busy`; "Saving…" is
//   said only past 1 s. Cancel and Esc stay live: closing it doesn't stop the write, and the outcome is
//   then said in the list's status line instead.
// - **A refusal** stays in the popover, its first line, under `role="alert"`, "Nothing saved: …", the
//   tweaks kept; its Save live where a retry can help. A moved file's text on disk goes into the shell's
//   store and every frame's tweaks are rebased on it (`tweaks/rebase.ts`), so the popover redraws.
// - **Once saved**, the popover closes, every saved tweak clears (the file holds it) and every frame's
//   tweaks of the same tokens are rebased, the list stays open with "Saved 3 tweaks to tokens.ts and
//   button.css", each file a button that opens it, said politely, and focus goes back to "Save…".
//
// A swap (the Save map's S5) saves as its part's rule rewritten, so its line says what else moves ("also
// moves 4 parts"). Two parts that rule draws, swapped to one token, are two tweaks, as the list's rows and
// the counts say, and one edit, as the popover says. Once saved it leaves the tweaks, but its boards keep drawing it until the stylesheet
// carrying its rule is drawn (`tweaks/held.ts`); every other frame's swaps are rebased on what Save wrote
// (`tweaks/rebase.ts`).
//
// The page sends the frame's savable records alone, as `planSave` tags them; the server plans again from
// the files on disk. Page DOM, in the page's own colours. Never shipped, nothing from Loupe.

import { type KeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { type FileText, SAVE_HEADER, SAVE_PATH, SAVE_TOKEN_META, type SaveAnswer } from "../hot.js";
import { base, type CopyContext, type CopyOnly, copyOnlyIn, declarationKey, headerLine, nameOf, planSave, plural, RULE_CHANGED, type SavePlan, type SaveRefusal, SWAPPED_TWICE, shown, swapName, THEMES_DIFFER } from "./copy/index.js";
import type { Files, TokenSwapTweak, TweakRecord } from "./copy/record.js";
import { UI_TOKENS } from "./copy/tokens-source.js";
import type { Location } from "./sources.js";
import { fileText } from "./store.js";
import { startSaving } from "./tweaks/held.js";
import { rebaseSavedSwaps, rebaseTweaks, tokensFiles } from "./tweaks/rebase.js";

/** What Tweak mode saves through: the dev server's token, the workbench it serves, and what a Save's answer refreshes. */
export type SaveTweaking = {
  /** The server's token, from the page's `<meta name="loupe-save-token">`. */
  token: string;
  /** The frame's address, `button/looks`: its saved swaps are held on its boards until their stylesheet is drawn. */
  frame: string;
  /** The workbench's package, `@loupe/ui`: the words for starting its server again, and the one the other workbench is. */
  workbench: string;
  /** Takes files' new text into the shell's store (`store.ts`'s `refresh`). */
  refresh(files: Files): Promise<unknown>;
  /** Opens a file at a line in the reader's editor. */
  open(location: Location): void;
  /** Holds the view's Esc for the popover while it stands, `close` answering it; undefined lets it go. */
  holdEscape(close: (() => void) | undefined): void;
};

/** The dev server's token, from the page's meta; none where there is no server to save through. */
export const saveToken = (): string | undefined => document.querySelector<HTMLMetaElement>(`meta[name="${SAVE_TOKEN_META}"]`)?.content || undefined;

/** The separator before a list's item at `index` of `length`: none, ", ", then " and " before the last. */
const separator = (index: number, length: number) => (index === 0 ? "" : index === length - 1 ? " and " : ", ");

/** Words in a list: `a`, `a and b`, `a, b and c`. */
const and = (words: readonly string[]) => words.map((word, index) => separator(index, words.length) + word).join("");

/** Files by their own names, `tokens.ts`, or, where two share one, by their paths. */
const named = (files: readonly string[]): string[] => files.map((file) => (files.some((other) => other !== file && base(other) === base(file)) ? shown(file) : base(file)));

/** A token value the tokens files don't place: it stays to copy, its own line in the copy, and the rest still save. */
const UNPLACED = "not in the tokens files";

/** Why a tweak stays to copy: a copy-only one's reason, or a token value the tokens files don't place. */
export type KeptReason = CopyOnly | typeof UNPLACED;

/** A reason a tweak stays to copy, as the disabled Save's reason says it. */
const phrase = (reason: KeptReason): string => {
  if (reason === "a prop") return reason;
  if (reason === "no rule found") return "a swap with no rule found";
  if (reason === UNPLACED) return "a token not in the tokens files";
  if (reason === THEMES_DIFFER) return "a swap whose themes' rules differ";
  if (reason === SWAPPED_TWICE) return "a swap whose rule is swapped twice";
  if (reason === RULE_CHANGED) return "a swap whose rule changed";
  return `a swap in ${reason.replace(/ isn't saved$/, "")}`;
};

/** Why nothing here can be saved: "Nothing here can be saved: a prop, and a swap with no rule found, are copied." */
export function nothingWords(reasons: readonly KeptReason[]): string {
  const phrases = [...new Set(reasons.map(phrase))];
  if (phrases.length === 1) return `Nothing here can be saved: ${phrases[0]} is copied.`;
  return `Nothing here can be saved: ${phrases.slice(0, -1).join(", ")}, and ${phrases.at(-1)}, are copied.`;
}

/** The OS's code for a write that failed, in words: `EACCES`, "permission denied". */
const REASONS: Record<string, string> = {
  EACCES: "permission denied",
  EPERM: "permission denied",
  EROFS: "a read-only file system",
  ENOSPC: "no space left on the disk",
  EBUSY: "the file is busy",
  EISDIR: "it is a folder",
  ENOENT: "it is gone",
};
const reasonWords = (reason: string) => REASONS[reason] ?? reason;

/** What the popover says of a Save that wrote nothing, or not all: its words, whether Save again can help, and whether to offer Copy changes. */
export type Refusal = { words: string; live: boolean; copy?: boolean };

/**
 * "space-lg is 14 there now, not 10", for each token of a file that moved; "Button's border-radius rule
 * changed there", for a swap whose declaration's line isn't as it was placed, which its frame then places
 * again; a file that changed as Save wrote it, by itself.
 */
function movedWords(moved: readonly { file: string; token?: string; now?: string }[], sent: readonly TweakRecord[]): string {
  const files = [...new Set(moved.map((each) => each.file))];
  const tokens = moved.flatMap(({ token, now }) => {
    if (token !== undefined && sent.some((each) => each.kind === "token-swap" && swapName(each) === token)) return [`${token} rule changed there, and the swap is placed again`];
    if (token === undefined || now === undefined) return [];
    const record = sent.find((each) => each.kind === "token-value" && nameOf(each) === token);
    return [`${token} is ${now} there now${record ? `, not ${record.from}` : ""}`];
  });
  if (tokens.length === 0) return `Nothing saved: ${and(named(files))} changed as Save was writing. Save again to write what is shown.`;
  return `Nothing saved: ${and(named(files))} changed since this view read ${files.length === 1 ? "it" : "them"}. ${tokens.join("; ")}.`;
}

/** A refusal `planSave` made on the page, before anything was sent. */
function plannedWords(refusals: readonly SaveRefusal[], sent: readonly TweakRecord[]): Refusal {
  const moved = refusals.flatMap((refusal) => (refusal.kind === "moved" ? [{ file: refusal.file, token: refusal.token, now: refusal.now }] : []));
  if (moved.length > 0) return { words: movedWords(moved, sent), live: true };
  // A token value the tokens files don't place: a copy carries it as a described line, never a Save.
  const unplaced = refusals.flatMap((refusal) => (refusal.kind === "unplaced" ? [refusal.words] : []));
  return { words: `Nothing saved: ${unplaced.join("; ")}. Copy it instead.`, live: false };
}

/** What a refusal from the server says; null for a Save it made. */
export function refusalOf(answer: SaveAnswer | null, sent: readonly TweakRecord[], workbench: string): Refusal | null {
  if (answer === null) return { words: `Nothing saved: the workbench's server didn't answer. Start it with pnpm --filter ${workbench} dev, then Save again.`, live: true };
  switch (answer.outcome) {
    case "saved":
      return null;
    case "moved":
      return { words: movedWords(answer.moved, sent), live: true };
    case "forbidden":
      return { words: "Nothing saved: the workbench's server has restarted since this page loaded. Copy your changes, then reload.", live: false, copy: true };
    case "busy":
      return { words: "Nothing saved: the other workbench is saving. Save again in a moment.", live: true };
    case "not-savable":
      return { words: answer.file ? `Nothing saved: ${answer.file} isn't a file Save writes.` : "Nothing saved: the workbench's server won't write one of these tweaks.", live: false };
    case "unwritten":
      return { words: `Nothing saved: ${answer.file ? base(answer.file) : "a file"} couldn't be written (${reasonWords(answer.reason)}). The files are as they were.`, live: true };
    case "partial":
      return { words: `Saved ${and(named(answer.written.map(({ file }) => file)))} but not ${base(answer.unwritten)}. Undo with git checkout, or Save again.`, live: true };
    default:
      return { words: `Nothing saved: the workbench's server refused the request (${answer.outcome}).`, live: false };
  }
}

/** Sends the records; the server's answer, or null where none came (the server stopped, or answered with something that isn't one). */
async function post(records: readonly TweakRecord[], token: string): Promise<SaveAnswer | null> {
  try {
    const response = await fetch(SAVE_PATH, { method: "POST", headers: { "content-type": "application/json", [SAVE_HEADER]: token }, body: JSON.stringify({ records }) });
    const answer = (await response.json()) as SaveAnswer;
    return typeof answer?.outcome === "string" ? answer : null;
  } catch {
    return null;
  }
}

/** The files as the store has them now, over the text the view was drawn from. */
const filesNow = (files: Files): Files => Object.fromEntries(Object.entries(files).map(([file, text]) => [file, fileText(file) ?? text]));

/** A tweak that stays to copy, and why. */
type Kept = { record: TweakRecord; reason: KeptReason };

/**
 * A Save of the records: `planSave`'s, of every token value the tokens files place, and what stays
 * to copy, a token value they don't place among them, so the rest still save.
 */
function planOf(records: readonly TweakRecord[], files: Files): { plan: SavePlan; kept: Kept[]; unplaced: ReadonlySet<string> } {
  const keptOf = (plan: SavePlan): Kept[] => plan.tweaks.flatMap((tweak) => (tweak.savable ? [] : [{ record: tweak.record, reason: tweak.reason }]));
  const first = planSave(records, { files });
  const unplaced = new Set(first.refusals.flatMap((refusal) => (refusal.kind === "unplaced" && refusal.record.kind === "token-value" ? [nameOf(refusal.record)] : [])));
  if (unplaced.size === 0) return { plan: first, kept: keptOf(first), unplaced };
  const isUnplaced = (record: TweakRecord) => record.kind === "token-value" && unplaced.has(nameOf(record));
  const plan = planSave(
    records.filter((record) => !isUnplaced(record)),
    { files },
  );
  const left = first.tweaks.flatMap((tweak) => (isUnplaced(tweak.record) ? [{ record: tweak.record, reason: UNPLACED } satisfies Kept] : []));
  return { plan, kept: [...keptOf(plan), ...left], unplaced };
}

/** A saved file in the status line: its name, and where it opens, the first line Save changed. */
type SavedFile = { name: string; at: Location };

/**
 * Where savable swaps write one declaration, to one token (two parts its rule draws, each a tweak of the list),
 * a line for each such rule: "2 of these swap one rule, border-radius at button.css:34: one edit."
 */
export function oneEditWords(savable: readonly TweakRecord[]): string[] {
  const rules = new Map<string, TokenSwapTweak[]>();
  for (const record of savable) if (record.kind === "token-swap") rules.set(declarationKey(record), [...(rules.get(declarationKey(record)) ?? []), record]);
  return [...rules.values()].flatMap(([first, ...more]) => (first && more.length > 0 ? [`${more.length + 1} of these swap one rule, ${first.property} at ${base(first.file ?? "")}:${first.line}: one edit.`] : []));
}

/** What the list's status line says: a Save made, or an outcome said there because the popover had closed. */
type Status = { saved: { count: number; files: SavedFile[]; design: string[] } } | { words: string };

/** A saved Save's DESIGN.md sentence: " DESIGN.md names height-lg: update it to match.", or none. */
const designWords = (design: readonly string[]) => (design.length > 0 ? ` DESIGN.md names ${and(design)}: update ${design.length === 1 ? "it" : "them"} to match.` : "");

/** The status line's words alone, as the view says them where the list has gone. */
const statusWords = (status: Status) =>
  "words" in status ? status.words : `Saved ${plural(status.saved.count, "tweak")} to ${and(status.saved.files.map(({ name }) => name))}.${designWords(status.saved.design)}`;

/** A frame's tweaks in one string, to tell a new tweak from the ones the status line was said over. */
const signature = (records: readonly TweakRecord[]) => JSON.stringify(records.map((record) => [record.kind, record.target, record.theme, record.to]));

/** How long a Save runs before "Saving…" is said: a quick one says only what it saved. */
const SAY_SAVING_MS = 1000;

/**
 * The Save of a frame's tweaks in the tweak list: its button, first in the actions; its popover, under
 * them; and the list's status line. `records` are the frame's tweak records as copied; `copyAll` copies
 * them, for a refusal that loses them on a reload.
 */
export function useSave({
  save,
  records,
  context,
  say,
  copyAll,
}: {
  save: SaveTweaking | undefined;
  records: readonly TweakRecord[];
  context: CopyContext;
  say(words: string): void;
  copyAll(): void;
}): { button: ReactNode; popover: ReactNode; status: ReactNode; holdsList: boolean; keptReason(record: TweakRecord): KeptReason | null; close(): void } | null {
  const popoverId = useId();
  const titleId = useId();
  const reasonId = useId();
  const statusId = useId();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<Refusal>();
  const [status, setStatus] = useState<{ status: Status; signature?: string }>();
  const trigger = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  // Whether the popover stands, read where an answer comes after it may have closed.
  const standing = useRef(false);
  standing.current = open;
  // The store's last refresh from an answer: a Save waits for it, so it plans from the text it brought.
  const refreshing = useRef<Promise<unknown>>(Promise.resolve());
  // Focus back on "Save…" once the popover has gone.
  const refocus = useRef(false);
  // A press already under way: set before its first wait, so a second press can't send the records again.
  const pressing = useRef(false);
  // Whether the list is there to say an outcome in its status line: not once it has closed, nor once the
  // head has gone with the part unpinned. An outcome then is said by the view instead.
  const listed = useRef(true);
  useEffect(() => {
    listed.current = true;
    return () => {
      listed.current = false;
    };
  }, []);

  // What a press reads once the store has the text an answer brought: the latest records, and the files as the store has them now.
  const latest = useRef({ records, context });
  latest.current = { records, context };

  // Planned from the files as the store has them, as a press plans: Save writes what the popover shows.
  const { plan, kept: copied, unplaced } = planOf(records, filesNow(context.files));
  const reasonOf = copyOnlyIn(records);
  const savable = plan.tweaks.filter((tweak) => tweak.savable).map((tweak) => tweak.record);
  const now = signature(records);

  // The status line was said over the tweaks as they were once the Save cleared its own: a new tweak, or a Save, takes it away.
  useEffect(() => {
    if (status && status.signature === undefined) setStatus({ ...status, signature: now });
    else if (status && status.signature !== now) setStatus(undefined);
  }, [status, now]);
  useLayoutEffect(() => {
    if (open) confirm.current?.focus();
    else if (refocus.current) {
      refocus.current = false;
      trigger.current?.focus();
    }
  }, [open]);

  const dismiss = (focusBack: boolean) => {
    refocus.current = focusBack;
    setOpen(false);
    setRefusal(undefined);
  };
  // While it stands, the view's Esc closes it alone, focus back on "Save…"; a press outside it cancels it.
  const hold = save?.holdEscape;
  useLayoutEffect(() => {
    if (!open || !hold) return;
    hold(() => dismiss(true));
    return () => hold(undefined);
  }, [open, hold]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !popover.current?.contains(target) && !trigger.current?.contains(target)) dismiss(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);

  if (!save) return null;

  /**
   * Takes files' text from an answer: every frame's tweaks rebased on it at once, the store refreshed with
   * it. A Save's own (`saved`, the records it wrote from `before`) rebases every frame's swaps by the text
   * too, and holds its own frame's on their boards until their stylesheet is drawn.
   */
  const take = (files: readonly FileText[], saved?: { records: readonly TweakRecord[]; before: Files }) => {
    const texts = Object.fromEntries(files.map(({ file, text }) => [file, text]));
    if (saved) rebaseSavedSwaps(save.frame, saved.records, saved.before, texts);
    rebaseTweaks({ ...tokensFiles(), ...texts });
    refreshing.current = save.refresh(texts).catch((error: unknown) => console.error("The workbench couldn't take the saved files' text:", error));
  };

  const press = async () => {
    if (pressing.current || refusal?.live === false) return;
    pressing.current = true;
    try {
      await send();
    } finally {
      pressing.current = false;
    }
  };

  // An outcome in the list's status line, or said by the view where the list has gone.
  const tell = (said: Status) => {
    if (listed.current) setStatus({ status: said });
    else say(statusWords(said));
  };

  const send = async () => {
    await refreshing.current;
    const { records: current, context: { files } } = latest.current;
    const before = filesNow(files);
    const { plan: planned } = planOf(current, before);
    const sent = planned.tweaks.filter((tweak) => tweak.savable).map((tweak) => tweak.record);
    if (sent.length === 0) return;
    if (planned.refusals.length > 0) {
      const words = plannedWords(planned.refusals, sent);
      // The store's text moved under the tweaks: rebased on it, Save again writes what is shown.
      if (words.live) rebaseTweaks();
      setRefusal(words);
      return;
    }
    // Where each file opens, once saved: the first line the plan changes in it.
    const lines = new Map(planned.writes.map((write) => [write.file, Math.min(...write.edits.keys())]));
    setSaving(true);
    setRefusal(undefined);
    const slow = setTimeout(() => say("Saving…"), SAY_SAVING_MS);
    // While it runs, and until the store holds what it wrote, the frame's swaps aren't placed again from
    // text its own Save may have written: its answer rebases them by the text, and the view would place
    // them again from the old text the store still holds.
    const ended = startSaving(save.frame);
    let answer: SaveAnswer | null;
    try {
      answer = await post(sent, save.token);
    } catch (error) {
      ended();
      throw error;
    } finally {
      clearTimeout(slow);
      setSaving(false);
    }
    if (answer?.outcome === "saved") take(answer.files, { records: sent, before });
    else if (answer?.outcome === "moved") take(answer.files);
    else if (answer?.outcome === "partial") take(answer.written);
    void Promise.resolve(refreshing.current).finally(ended);
    const refused = refusalOf(answer, sent, save.workbench);
    if (answer?.outcome === "not-savable") console.warn("Save: the workbench's server won't write a tweak the page tags savable", answer.file ?? "");
    if (refused === null && answer?.outcome === "saved") {
      const files = answer.files.map(({ file }) => file);
      const names = named(files);
      const design = [...new Set(answer.designMd.map(({ token }) => token))];
      tell({ saved: { count: sent.length, files: files.map((file, at) => ({ name: names[at] as string, at: { file, line: lines.get(file) ?? 1 } })), design } });
      if (standing.current) dismiss(true);
      return;
    }
    if (refused === null) return;
    if (standing.current) setRefusal(refused);
    // Closed while it saved: the outcome is said in the status line.
    else tell({ words: refused.words });
  };

  const nothing = savable.length === 0;
  const count = savable.length + copied.length;
  const name = savable.length === count ? `Save ${plural(count, "tweak")}…` : `Save ${savable.length} of ${plural(count, "tweak")}…`;
  const reason = nothing && copied.length > 0 ? nothingWords(copied.map(({ reason }) => reason)) : undefined;
  const describedBy = reason ? reasonId : nothing && status ? statusId : undefined;

  const button = (
    <button
      ref={trigger}
      type="button"
      className="wb-tweak-action wb-tweak-save"
      aria-label={nothing ? "Save…" : name}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? popoverId : undefined}
      aria-disabled={nothing ? true : undefined}
      aria-describedby={describedBy}
      onClick={() => {
        if (nothing) return;
        if (open) dismiss(true);
        else {
          listed.current = true;
          setStatus(undefined);
          setOpen(true);
        }
      }}
    >
      Save…
    </button>
  );

  const confirmDisabled = saving || refusal?.live === false || nothing;
  const others = save.workbench === "@loupe/ui" ? "@loupe/patterns" : "@loupe/ui";
  const oneEdit = oneEditWords(savable);
  const writes = plan.writes.length > 0 ? plan.writes.map(({ file }) => file) : [...new Set(savable.flatMap((record) => (record.file ? [record.file] : [])))];
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    dismiss(true);
  };

  const shownPopover = open && (
    <div ref={popover} id={popoverId} role="dialog" aria-labelledby={titleId} aria-busy={saving ? true : undefined} className="wb-save" onKeyDown={onKeyDown}>
      <p role="alert" className="wb-save-alert">
        {refusal && (
          <>
            {refusal.words}
            {refusal.copy && (
              <>
                {" "}
                <button type="button" className="wb-tweak-action" onClick={copyAll}>
                  Copy changes
                </button>
              </>
            )}
          </>
        )}
      </p>
      <p id={titleId} className="wb-save-title">
        Save {plural(savable.length, "tweak")}
      </p>
      <ul className="wb-save-lines">
        {savable.map((record, at) => (
          // Two tweaks may read alike (two parts of one name swapped to one token): the place keeps them apart.
          <li key={at}>{headerLine(record, context)}</li>
        ))}
      </ul>
      {writes.length > 0 && (
        <p className="wb-save-files">
          To{" "}
          {writes.map((file, at) => (
            <span key={file}>
              {separator(at, writes.length)}
              <span className="wb-save-file">{shown(file)}</span>
            </span>
          ))}
        </p>
      )}
      {oneEdit.map((words) => (
        <p key={words} className="wb-save-note">
          {words}
        </p>
      ))}
      {writes.includes(UI_TOKENS) && <p className="wb-save-note">Also reloads the {others} workbench if it's open; its unsaved tweaks there are lost.</p>}
      {copied.length > 0 && <p className="wb-save-note">Stays to copy: {copied.map(({ record, reason }) => `${headerLine(record, context)} (${reason})`).join("; ")}</p>}
      <div className="wb-save-buttons">
        <button ref={confirm} type="button" className="wb-tweak-action wb-save-confirm" aria-disabled={confirmDisabled ? true : undefined} onClick={() => void press()}>
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" className="wb-tweak-action" onClick={() => dismiss(true)}>
          Cancel
        </button>
      </div>
    </div>
  );

  const said = status?.status;
  const statusLine = (
    <>
      {reason && (
        <p id={reasonId} className="wb-save-reason">
          {reason}
        </p>
      )}
      <p id={statusId} role="status" className="wb-save-status">
        {said && "words" in said && said.words}
        {said && "saved" in said && (
          <>
            Saved {plural(said.saved.count, "tweak")} to{" "}
            {said.saved.files.map(({ name: file, at }, index) => (
              <span key={at.file}>
                {separator(index, said.saved.files.length)}
                <button type="button" className="wb-save-open" onClick={() => save.open(at)} aria-label={`Open ${file}`}>
                  {file}
                </button>
              </span>
            ))}
            .
            {designWords(said.saved.design)}
          </>
        )}
      </p>
    </>
  );

  return {
    button,
    popover: shownPopover,
    status: statusLine,
    // The list stays open while the popover stands, or says what a Save did, though no tweak is left.
    holdsList: said !== undefined || open,
    keptReason: (record) => reasonOf(record) ?? (record.kind === "token-value" && unplaced.has(nameOf(record)) ? UNPLACED : null),
    // The list closing: the popover goes, focus left where the list put it, and the status line with it.
    close: () => {
      listed.current = false;
      dismiss(false);
      setStatus(undefined);
    },
  };
}

/** A tweak's "copy only" tag, read in its row's name: why it stays to copy; none for a tweak a Save writes. */
export function CopyOnlyTag({ reason }: { reason: KeptReason | null }) {
  if (reason === null) return null;
  return (
    <span className="wb-tweak-only">
      copy only<span className="wb-tweak-why">: {reason}</span>
    </span>
  );
}
