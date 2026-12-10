// Tweak mode in the Part panel (the inspect plan's tickets 10, 11 and 13; 12's T1): the panel made
// editable behind a Tweak switch in its head, off as the view opens, so nothing changes by accident
// while measuring. On, a row whose token has a theme-free value (space, radius, height, opacity, a
// type role's size, line height and weight) gets a field for it, and says which other parts the
// token also changes; pointed at or focused, the field outlines them on the boards.
//
// A tweaked value shows wherever it is drawn: its row's dot and bold value, "was 10" and Reset by
// its field, "Tweaked" on each board, a dot in the parts tree. The panel's head reads "3 tweaks",
// which lists every tweak with the part it was made on (choosing one picks that part), with "Copy
// changes", "Copy as JSON" and Reset all. A row copies its own change. What is copied is the copy
// engine's (`copy/`): a plain-words header, then `tokens.ts` diffs that `git apply` takes. Copying
// never clears a tweak; Reset does.
//
// Page DOM, in the page's own colours: every control a real button or field with its name.

import { useId, useState } from "react";
import { CopyGlyph } from "../code.js";
import { type CopyContext, copyChanges, copyJSON, copyOne, headerLine } from "./copy/index.js";
import type { TweakRecord } from "./copy/record.js";
import type { Row } from "./rows.js";
import { type Editable, editableOf, editKey, isCurve, type NumberEditable, shownNumber, shownValue, type TweakValue } from "./tweaks/editable.js";
import type { PlaygroundTweaking } from "./props.js";
import { isTokenTweak, type TokenTweak, type Tweak } from "./tweaks/state.js";

/** What the Part panel needs to be editable: the switch, the frame's tweaks, and what changes them. */
export type Tweaking = {
  /** Whether the switch is on: the rows have their fields. */
  on: boolean;
  onSwitch(on: boolean): void;
  /** The frame's tweaks, in the order made. */
  tweaks: readonly Tweak[];
  /** How many other parts each token of the pinned part changes, by token; a token not counted yet is missing. */
  users: ReadonlyMap<string, number>;
  /** Changes a value to `to`. */
  set(edit: Editable, to: TweakValue): void;
  /** Resets one value, by its key. */
  reset(key: string): void;
  resetAll(): void;
  /** Picks the part a tweak was made on. */
  choose(tweak: Tweak): void;
  /** The token whose field is pointed at or focused, whose parts the boards outline; none. */
  onActive(token: string | undefined): void;
  /** What the copies read: the files, the frame's title, and its Playground where it has one. */
  context: CopyContext;
  /** The Playground the view was opened from, if it was (T4): the Props section changes its props. */
  playground?: PlaygroundTweaking;
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Copies `text` and says it did, in `words`, or that it couldn't. */
export function copyAndSay(text: string, words: string, say: (words: string) => void): void {
  const done = navigator.clipboard?.writeText(text);
  if (!done) {
    say(`Couldn't copy ${words}`);
    return;
  }
  done.then(
    () => say(`Copied ${words}`),
    () => say(`Couldn't copy ${words}`),
  );
}

/** The records as copied: each with how many parts it also moves, where counted. */
const recordsOf = (tweaking: Tweaking): TweakRecord[] =>
  tweaking.tweaks.map(({ record }) => (record.kind === "token-value" ? { ...record, alsoMoves: tweaking.users.get(record.target) ?? record.alsoMoves } : record));

/**
 * The Tweak switch, and once anything is tweaked, "3 tweaks": pressed, the list of every tweak
 * with its part, each a button that picks it, then "Copy changes", "Copy as JSON" and Reset all.
 */
export function TweakHead({ tweaking, say }: { tweaking: Tweaking; say(words: string): void }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const { tweaks, on } = tweaking;
  const count = plural(tweaks.length, "tweak");
  return (
    <div className="wb-tweak">
      <div className="wb-tweak-bar">
        <button type="button" role="switch" aria-checked={on} className="wb-tweak-switch" onClick={() => tweaking.onSwitch(!on)}>
          <span className="wb-tweak-track" aria-hidden="true" />
          Tweak
        </button>
        {tweaks.length > 0 && (
          <button type="button" className="wb-tweak-count" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
            <span className="wb-tweak-dot" aria-hidden="true" />
            {count}
          </button>
        )}
      </div>
      {open && tweaks.length > 0 && (
        <div id={listId} className="wb-tweak-list">
          <ul aria-label="Tweaks">
            {tweaks.map((tweak) => (
              <li key={tweak.key}>
                <button type="button" className="wb-tweak-pick" onClick={() => tweaking.choose(tweak)}>
                  <span className="wb-tweak-line">{headerLine(tweak.record.kind === "token-value" ? { ...tweak.record, alsoMoves: undefined } : tweak.record, tweaking.context)}</span>
                  <span className="wb-tweak-part">{tweak.part.name}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="wb-tweak-actions">
            <button type="button" className="wb-tweak-action" onClick={() => copyAndSay(copyChanges(recordsOf(tweaking), tweaking.context), count, say)}>
              Copy changes
            </button>
            <button type="button" className="wb-tweak-action" onClick={() => copyAndSay(copyJSON(recordsOf(tweaking), tweaking.context), `${count} as JSON`, say)}>
              Copy as JSON
            </button>
            <button
              type="button"
              className="wb-tweak-action"
              onClick={(event) => {
                // The list goes with the tweaks: focus goes to the switch.
                event.currentTarget.closest(".wb-tweak")?.querySelector<HTMLElement>(".wb-tweak-switch")?.focus();
                tweaking.resetAll();
                say(`Reset ${count}`);
              }}
            >
              Reset all
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The values a row's tokens can be tweaked by: one for each token, a type role's by the row's number of it. */
function editsOf(row: Row): Editable[] {
  const tokens = [row.token, row.darkToken].flatMap((cell) => (cell?.kind === "tokens" ? cell.segments.flatMap((segment) => segment.token ?? []) : []));
  const edits = [...new Set(tokens)].flatMap((token) => editableOf(token, row.property) ?? []);
  return edits;
}

/** Whether any of a row's values is tweaked. */
export const rowTweaked = (row: Row, tweaks: readonly Tweak[]): boolean => editsOf(row).some((edit) => tweaks.some((tweak) => isTokenTweak(tweak) && tweak.key === editKey(edit.token, edit.field)));

/**
 * The values tweaked from more than one row of `rows` (a token two sides' padding draw), by their
 * key: their controls add the row's property to their names, so no two are named alike.
 */
export function sharedEdits(rows: readonly Row[]): ReadonlySet<string> {
  const keys = rows.flatMap((row) => editsOf(row).map((edit) => editKey(edit.token, edit.field)));
  return new Set(keys.filter((key, at) => keys.indexOf(key) !== at));
}

/** Whether `text` is a number a value's field applies: in its range. */
const applies = (edit: NumberEditable, text: string) => {
  const next = Number(text);
  return text.trim() !== "" && Number.isFinite(next) && next >= edit.min && (edit.max === undefined || next <= edit.max);
};

/**
 * A value's field: what is typed is applied as soon as it is a number in range, and marked
 * invalid while it isn't; leaving it, it reads the value again.
 */
function NumberField({ edit, name, value, onValue }: { edit: NumberEditable; name: string; value: number; onValue(to: number): void }) {
  const [draft, setDraft] = useState<string>();
  return (
    <span className="wb-tweak-field">
      <input
        type="number"
        inputMode="decimal"
        className="wb-tweak-input"
        aria-label={name}
        aria-invalid={draft !== undefined && !applies(edit, draft) ? true : undefined}
        min={edit.min}
        max={edit.max}
        step={edit.step}
        value={draft ?? shownNumber(value)}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          if (applies(edit, text)) onValue(Number(text));
        }}
        onBlur={() => setDraft(undefined)}
      />
      {edit.unit && <span className="wb-tweak-unit">{edit.unit}</span>}
    </span>
  );
}

/**
 * A curve's field (T5): what is typed is applied as soon as CSS takes it as a curve, `ease-in`,
 * `cubic-bezier(0.3, 0, 0, 1)`, `steps(4)`, and marked invalid while it doesn't; leaving it, it
 * reads the value again.
 */
function CurveField({ name, value, onValue }: { name: string; value: string; onValue(to: string): void }) {
  const [draft, setDraft] = useState<string>();
  return (
    <span className="wb-tweak-field">
      <input
        type="text"
        className="wb-tweak-input"
        data-curve=""
        aria-label={name}
        aria-invalid={draft !== undefined && !isCurve(draft) ? true : undefined}
        spellCheck={false}
        autoComplete="off"
        value={draft ?? value}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          if (isCurve(text)) onValue(text.trim());
        }}
        onBlur={() => setDraft(undefined)}
      />
    </span>
  );
}

/** A value's field, by its kind: a number's, or a curve's. */
function ValueField({ edit, name, value, onValue }: { edit: Editable; name: string; value: TweakValue; onValue(to: TweakValue): void }) {
  if (edit.kind === "curve") return <CurveField name={name} value={String(value)} onValue={onValue} />;
  return <NumberField edit={edit} name={name} value={Number(value)} onValue={onValue} />;
}

/**
 * A row's values to tweak: with the switch on, a field each, "was 10" and Reset once tweaked, its
 * copy, and the other parts its token changes; off, a tweaked value's words and its copy alone.
 */
export function RowEdits({ row, shared, tweaking, say }: { row: Row; shared: ReadonlySet<string>; tweaking: Tweaking; say(words: string): void }) {
  const edits = editsOf(row);
  const { on, tweaks, users } = tweaking;
  const shown = edits.flatMap((edit) => {
    const tweak = tweaks.find((each): each is TokenTweak => isTokenTweak(each) && each.key === editKey(edit.token, edit.field));
    return on || tweak ? [{ edit, tweak }] : [];
  });
  if (shown.length === 0) return null;
  return (
    <div className="wb-tweak-edits">
      {shown.map(({ edit, tweak }) => {
        const also = users.get(edit.token);
        const value = tweak?.record.to ?? edit.from;
        const key = editKey(edit.token, edit.field);
        const name = shared.has(key) ? `${edit.label}, ${row.property}` : edit.label;
        return (
          // Pointed at or focused, the boards outline the other parts its token changes.
          <div
            key={key}
            className="wb-tweak-edit"
            data-tweaked={tweak ? "" : undefined}
            data-token={edit.token}
            onPointerEnter={() => tweaking.onActive(edit.token)}
            // Left, the token whose field is focused, if one is, is outlined again.
            onPointerLeave={() => tweaking.onActive(document.activeElement?.closest<HTMLElement>(".wb-tweak-edit")?.dataset.token)}
            onFocus={() => tweaking.onActive(edit.token)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) tweaking.onActive(undefined);
            }}
          >
            <span className="wb-tweak-value">
              {on ? (
                <ValueField edit={edit} name={name} value={value} onValue={(to) => tweaking.set(edit, to)} />
              ) : (
                <>
                  <span className="wb-tweak-name">{name}</span> <strong>{shownValue(value)}</strong>
                </>
              )}
              {tweak && <span className="wb-tweak-was">was {shownValue(tweak.record.from)}</span>}
              {tweak && on && (
                <button
                  type="button"
                  className="wb-tweak-reset"
                  aria-label={`Reset ${name}`}
                  onClick={(event) => {
                    // The button goes with the tweak: focus goes back to its field.
                    event.currentTarget.closest(".wb-tweak-edit")?.querySelector<HTMLElement>("input")?.focus();
                    tweaking.reset(tweak.key);
                    say(`Reset ${name} to ${shownValue(tweak.record.from)}`);
                  }}
                >
                  Reset
                </button>
              )}
              {tweak && (
                <button
                  type="button"
                  className="wb-part-copy"
                  aria-label={`Copy the change to ${name}`}
                  title={`Copy the change to ${name}`}
                  onClick={() => copyAndSay(copyOne({ ...tweak.record, alsoMoves: also ?? tweak.record.alsoMoves }, tweaking.context), `the change to ${name}`, say)}
                >
                  <CopyGlyph size={14} stroke={1.5} />
                </button>
              )}
            </span>
            {on && also !== undefined && also > 0 && <span className="wb-tweak-also">also changes {plural(also, "part")}</span>}
          </div>
        );
      })}
    </div>
  );
}
