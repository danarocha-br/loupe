// Every frame's token tweaks rebased on the `tokens.ts` text as it is now (the Save map's ticket 03,
// point 4): after a Save, a 409's text on disk, or another tab's Save. A tweak is from the value the
// file held as it was made; where the file holds another now, that is what it is from ("was 14"), and
// it stays a tweak to its own value; one whose value the file now holds is no tweak, the file holds it,
// so a saved tweak clears this way too. A prop and a swap are left as they are (a swap's rebase is the
// Save map's S5).
//
// Never shipped, nothing from Loupe.

import type { Files } from "../copy/record.js";
import { editToken, isThemed, PATTERNS_TOKENS, UI_TOKENS } from "../copy/tokens-source.js";
import { fileText } from "../store.js";
import { sameValue, type TweakValue } from "./editable.js";
import { isTokenTweak, mapTweaks } from "./state.js";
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
