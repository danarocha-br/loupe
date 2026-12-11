// Every frame's token tweaks rebased on the `tokens.ts` text as it is now (the Save map's ticket 03,
// point 4): after a Save, a 409's text on disk, or another tab's Save. A tweak is from the value the
// file held as it was made; where the file holds another now, that is what it is from ("was 14"), and
// it stays a tweak to its own value; one whose value the file now holds is no tweak, the file holds it,
// so a saved tweak clears this way too. A prop is left as it is.
//
// A swap (the Save map's S5) is rebased by the text only after its own tab's Save, whose writes replace
// lines and never shift one (`rebaseSavedSwaps`): a swap of a declaration Save wrote is from what Save
// wrote there, and one of the frame Save wrote it for is held on its boards until its stylesheet is
// drawn (`held.ts`). After any other change its frame places it again, from the boards (`focus.tsx`).
//
// Never shipped, nothing from Loupe.

import { lineAt } from "../copy/index.js";
import type { Files, TokenSwapTweak, TweakRecord } from "../copy/record.js";
import { editToken, isThemed, PATTERNS_TOKENS, UI_TOKENS } from "../copy/tokens-source.js";
import { fileText } from "../store.js";
import { sameValue, type TweakValue } from "./editable.js";
import { holdSwap } from "./held.js";
import { isSwapTweak, isTokenTweak, mapTweaks } from "./state.js";
import { boardSwapOf } from "./swaps.js";
import { themedOf } from "./themed.js";

/** The two `tokens.ts` as the shell's store has them now, where it has them. */
export function tokensFiles(): Files {
  const files: Record<string, string> = {};
  for (const file of [UI_TOKENS, PATTERNS_TOKENS]) {
    const text = fileText(file);
    if (text !== undefined) files[file] = text;
  }
  return files;
}

/** A value as the file writes it, in the kind the tweak's `from` is: a number for a scale's, else its source text. */
const asValue = (now: string, like: TweakValue): TweakValue => (typeof like === "number" && now.trim() !== "" && Number.isFinite(Number(now)) ? Number(now) : now);

/**
 * Rebases every frame's token tweaks on `files` (the store's two `tokens.ts` by default, a Save's
 * answer's text over them): each from the value its file holds now, and one whose value the file holds
 * taken away. A token the files don't place is left as it is.
 */
export function rebaseTweaks(files: Files = tokensFiles()): void {
  mapTweaks((tweak) => {
    if (!isTokenTweak(tweak)) return tweak;
    const { record } = tweak;
    // As the copy settles it: a theme only where the token has one.
    const placed = editToken(files, record.theme !== null && !isThemed(record.target) ? { ...record, theme: null } : record);
    const now = placed?.now;
    if (now === null || now === undefined || now === String(record.from)) return tweak;
    const from = asValue(now, record.from);
    if (sameValue(from, record.to) || now === String(record.to)) return undefined;
    // A shadow's names follow its value: the lift it is from now.
    const named = record.names && record.theme ? (themedOf(record.target, record.theme)?.steps.find((step) => step.source === now)?.name ?? now) : undefined;
    return { ...tweak, record: { ...record, from, ...(record.names ? { names: { from: named ?? now, to: record.names.to } } : {}) } };
  });
}

/**
 * Every frame's swaps rebased on what a Save of `frame`'s tweaks wrote: `saved`, the records it sent;
 * `before`, the files' text it planned from; `after`, the text it wrote. A Save only replaces lines, so a
 * swap keeps its line, and where Save rewrote it, and the swap's `written` was that line as it was:
 * - a swap of `frame` that Save wrote leaves the tweaks, held on its boards until its stylesheet is drawn;
 * - another swap of a declaration Save wrote is from what Save wrote there, and none where that is its
 *   own `to`;
 * - a swap of another declaration on the line keeps its value, and takes the line as written.
 * A swap whose `written` wasn't the line Save rewrote is left for its frame to place again.
 */
export function rebaseSavedSwaps(frame: string, saved: readonly TweakRecord[], before: Files, after: Files): void {
  const wrote = saved.filter((record): record is TokenSwapTweak => record.kind === "token-swap");
  mapTweaks((tweak, at) => {
    if (!isSwapTweak(tweak)) return tweak;
    const { record } = tweak;
    if (record.file === undefined || record.line === undefined) return tweak;
    const [was, text] = [before[record.file], after[record.file]];
    const old = was === undefined ? undefined : lineAt(was, record.line);
    const now = text === undefined ? undefined : lineAt(text, record.line);
    if (text === undefined || old === undefined || now === undefined || now === old || record.written !== old) return tweak;
    const same = wrote.find((each) => each.file === record.file && each.line === record.line && each.property === record.property);
    if (!same) return { ...tweak, record: { ...record, written: now } };
    if (same.to !== record.to) return { ...tweak, record: { ...record, from: same.to, written: now } };
    // Held before it leaves the tweaks, so no board draws the old rule between the two.
    if (at === frame) holdSwap(frame, boardSwapOf(tweak), record.file, text);
    return undefined;
  });
}
