// Tweak mode in the Part panel (the inspect plan's tickets 10, 11 and 13; 12's T1, T2 and T5): the
// panel made editable behind a Tweak switch in its head, off as the view opens, so nothing changes
// by accident while measuring. On, a row whose token has a theme-free value (space, radius, height,
// opacity, a type role's size, line height and weight, a duration's ms; a curve, typed as CSS writes
// it, T5) gets a field for it, and says which other parts the token also changes; pointed at or
// focused, the field outlines them on the boards. A colour or a shadow is edited per column, Light
// or Dark, each board drawing its own (12's T2): as swatches, its ramp's steps or its theme's
// lifts, each a radio named for its step, the chosen one checked.
//
// A row the panel reads as one token, or as a literal, can also swap it for another token of its family,
// for the pinned part alone (12's T3): a select of the family's tokens, by the row's property.
//
// A tweaked value shows wherever it is drawn: its row's dot and bold value, "was 10" and Reset by
// its field, "Tweaked" on each board, a dot in the parts tree. The panel's head reads "3 tweaks",
// which lists every tweak with the part it was made on (choosing one picks that part), with "Copy
// changes", "Copy as JSON" and Reset all. A row copies its own change. What is copied is the copy
// engine's (`copy/`): a plain-words header, then `tokens.ts` diffs that `git apply` takes. Copying
// never clears a tweak; Reset does.
//
// Page DOM, in the page's own colours: every control a real button or field with its name.

import { type CSSProperties, useId, useState } from "react";
import type { Theme } from "../../../src/surface/index.js";
import { CopyGlyph } from "../code.js";
import { type CopyContext, copyChanges, copyJSON, copyOne, headerLine } from "./copy/index.js";
import type { TweakRecord } from "./copy/record.js";
import type { Row } from "./rows.js";
import { type Editable, editableOf, editKey, isCurve, movedKey, type NumberEditable, shownNumber, shownValue, type TweakValue } from "./tweaks/editable.js";
import type { InstanceTweaking, PlaygroundTweaking } from "./props.js";
import { CopyOnlyTag, type SaveTweaking, useSave } from "./save.js";
import { tokenValues } from "./store.js";
import { isTokenTweak, type SwapTweakEntry, type TokenTweak, type Tweak } from "./tweaks/state.js";
import { swapWords, tokenCss, tokenOfCss } from "./tweaks/swaps.js";
import { type Step, stepWords, type ThemedEditable, themedOf } from "./tweaks/themed.js";

/** A token whose field is pointed at or focused, and, for a colour or a shadow, its theme. */
export type ActiveToken = { token: string; theme?: Theme };

/** What the Part panel needs to be editable: the switch, the frame's tweaks, and what changes them. */
export type Tweaking = {
  /** Whether the switch is on: the rows have their fields. */
  on: boolean;
  onSwitch(on: boolean): void;
  /** The frame's tweaks, in the order made. */
  tweaks: readonly Tweak[];
  /** How many other parts each token of the pinned part changes, by `movedKey`; a token not counted yet is missing. */
  users: ReadonlyMap<string, number>;
  /** Changes a value to `to`. */
  set(edit: Editable, to: TweakValue): void;
  /** Changes a colour's or a shadow's value, in its theme, to `step`. */
  setStep(edit: ThemedEditable, step: Step): void;
  /** Resets one value, by its key. */
  reset(key: string): void;
  resetAll(): void;
  /** Picks the part a tweak was made on. */
  choose(tweak: Tweak): void;
  /**
   * The token whose field is pointed at or focused, whose parts the boards outline; for a colour or
   * a shadow, its theme too, whose board alone outlines them; none.
   */
  onActive(active: ActiveToken | undefined): void;
  /** What the copies read: the files, the frame's title, and its Playground where it has one. */
  context: CopyContext;
  /** The Playground the view was opened from, if it was (T4): the Props section changes its props. */
  playground?: PlaygroundTweaking;
  /** What changes the pinned part's component's props, that instance alone, where a part is pinned (P3). */
  instance?: InstanceTweaking;
  /** The pinned part's token swaps (T3), where its rows can swap. */
  swaps?: SwapTweaking;
  /** What a Save writes through (the Save map's S4): none where the page has no server to save through. */
  save?: SaveTweaking;
};

/** What swaps a pinned part's rows' tokens (T3). */
export type SwapTweaking = {
  /** The swap a row of the pinned part has, if it has one. */
  of(row: Row): SwapTweakEntry | undefined;
  /** The tokens a row can be swapped to, in its family; undefined for a row that doesn't swap. */
  options(row: Row): readonly string[] | undefined;
  /** Swaps a row to a token, or back to what it was with undefined. */
  set(row: Row, token: string | undefined): void;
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
  tweaking.tweaks.map(({ record }) => (record.kind === "token-value" ? { ...record, alsoMoves: tweaking.users.get(movedKey(record.target, record.theme)) ?? record.alsoMoves } : record));

/**
 * The Tweak switch, and once anything is tweaked, "3 tweaks": pressed, the list of every tweak
 * with its part, each a button that picks it, a copy-only one tagged with why, then "Save…" (where
 * the page can save), "Copy changes", "Copy as JSON" and Reset all. After a Save the list stays open
 * with its status line, "No tweaks" where nothing is left; it goes as the list closes.
 */
export function TweakHead({ tweaking, say }: { tweaking: Tweaking; say(words: string): void }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const { tweaks, on } = tweaking;
  const count = plural(tweaks.length, "tweak");
  const copyAll = () => copyAndSay(copyChanges(recordsOf(tweaking), tweaking.context), count, say);
  const save = useSave({ save: tweaking.save, records: recordsOf(tweaking), context: tweaking.context, say, copyAll });
  // A Save that cleared every tweak leaves the list open, with what it said and Save.
  const shown = open && (tweaks.length > 0 || save?.holdsList === true);
  return (
    <div className="wb-tweak">
      <div className="wb-tweak-bar">
        <button type="button" role="switch" aria-checked={on} className="wb-tweak-switch" onClick={() => tweaking.onSwitch(!on)}>
          <span className="wb-tweak-track" aria-hidden="true" />
          Tweak
        </button>
        {(tweaks.length > 0 || shown) && (
          <button
            type="button"
            className="wb-tweak-count"
            aria-expanded={shown}
            aria-controls={listId}
            onClick={() => {
              if (shown) save?.close();
              setOpen(!shown);
            }}
          >
            {tweaks.length > 0 && <span className="wb-tweak-dot" aria-hidden="true" />}
            {tweaks.length > 0 ? count : "No tweaks"}
          </button>
        )}
      </div>
      {shown && (
        <div id={listId} className="wb-tweak-list">
          {tweaks.length > 0 && (
            <ul aria-label="Tweaks">
              {tweaks.map((tweak) => (
                <li key={tweak.key}>
                  <button type="button" className="wb-tweak-pick" onClick={() => tweaking.choose(tweak)}>
                    <span className="wb-tweak-line">{headerLine(tweak.record.kind === "prop" ? tweak.record : { ...tweak.record, alsoMoves: undefined }, tweaking.context)}</span>
                    <span className="wb-tweak-part">
                      {tweak.part.name}
                      {save && <CopyOnlyTag reason={save.keptReason(tweak.record)} />}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="wb-tweak-actions">
            {save?.button}
            {tweaks.length > 0 && (
              <>
                <button type="button" className="wb-tweak-action" onClick={copyAll}>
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
                    save?.close();
                    setOpen(false);
                    tweaking.resetAll();
                    say(`Reset ${count}`);
                  }}
                >
                  Reset all
                </button>
              </>
            )}
          </div>
          {save?.popover}
          {save?.status}
        </div>
      )}
    </div>
  );
}

/** A value a row can be tweaked by: a theme-free one (a number or a curve), or a colour's or a shadow's step in one theme. */
type Edit = { kind: "value"; edit: Editable } | { kind: "step"; edit: ThemedEditable };

/** The tokens a token cell names. */
const tokensIn = (cell: Row["token"] | undefined): string[] => (cell?.kind === "tokens" ? cell.segments.flatMap((segment) => segment.token ?? []) : []);

/**
 * The values a row's tokens can be tweaked by: one for each token, a type role's by the row's number
 * of it; then each colour or shadow in the light column, then in the dark one, as each board draws it.
 */
function editsOf(row: Row): Edit[] {
  const tokens = [...new Set([...tokensIn(row.token), ...tokensIn(row.darkToken)])];
  const values = tokens.flatMap((token) => editableOf(token, row.property) ?? []).map((edit): Edit => ({ kind: "value", edit }));
  const themed = (["light", "dark"] as const).flatMap((theme) =>
    [...new Set(tokensIn(theme === "dark" ? (row.darkToken ?? row.token) : row.token))].flatMap((token) => themedOf(token, theme) ?? []).map((edit): Edit => ({ kind: "step", edit })),
  );
  return [...values, ...themed];
}

/** An edit's tweak key: its token, and its type field or its theme. */
const keyOf = ({ kind, edit }: Edit): string => (kind === "value" ? editKey(edit.token, edit.field) : editKey(edit.token, undefined, edit.theme));

/** Whether any of a row's values is tweaked. */
export const rowTweaked = (row: Row, tweaks: readonly Tweak[], swaps?: SwapTweaking): boolean =>
  swaps?.of(row) !== undefined || editsOf(row).some((edit) => tweaks.some((tweak) => isTokenTweak(tweak) && tweak.key === keyOf(edit)));

/**
 * The values tweaked from more than one row of `rows` (a token two sides' padding draw), by their
 * key: their controls add the row's property to their names, so no two are named alike.
 */
export function sharedEdits(rows: readonly Row[]): ReadonlySet<string> {
  const keys = rows.flatMap((row) => editsOf(row).map(keyOf));
  return new Set(keys.filter((key, at) => keys.indexOf(key) !== at));
}

/** Whether `text` is a number a value's field applies: in its range. */
const applies = (edit: NumberEditable, text: string) => {
  const next = Number(text);
  return text.trim() !== "" && Number.isFinite(next) && next >= edit.min && (edit.max === undefined || next <= edit.max);
};

/**
 * A number's field: what is typed is applied as soon as it is a number in range, and marked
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

/**
 * A colour's or a shadow's steps, as a radio group named for its token and theme: each step a radio
 * named for it, drawn as its swatch on its theme's ground, the step it was marked, the chosen one
 * checked. Arrows move the choice, and each step chosen is drawn at once.
 */
function StepsField({ edit, name, value, onStep }: { edit: ThemedEditable; name: string; value: string; onStep(step: Step): void }) {
  const group = useId();
  const nameId = useId();
  const { COLOR } = tokenValues();
  const ground = { "--wb-tweak-ground": COLOR[edit.theme].well, "--wb-tweak-tile": COLOR[edit.theme].card } as CSSProperties;
  return (
    <span className="wb-tweak-steps" role="radiogroup" aria-labelledby={nameId} data-kind={edit.kind}>
      <span id={nameId} className="wb-tweak-name">
        {name}
      </span>
      <span className="wb-tweak-swatches" style={ground}>
        {edit.steps.map((step) => (
          <label key={step.source} className="wb-tweak-step" title={step.name} data-from={step.source === edit.from ? "" : undefined}>
            <input type="radio" className="wb-tweak-radio" name={group} aria-label={step.name} checked={step.source === value} onChange={() => onStep(step)} />
            <span className="wb-tweak-swatch" aria-hidden="true" style={edit.kind === "colour" ? { background: step.value } : { boxShadow: step.value }} />
          </label>
        ))}
      </span>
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
  const shown = edits.flatMap((each) => {
    const tweak = tweaks.find((one): one is TokenTweak => isTokenTweak(one) && one.key === keyOf(each));
    return on || tweak ? [{ each, tweak }] : [];
  });
  // The row's swap, where it has one, or where the switch is on and it can swap: its options read only then.
  const swapped = tweaking.swaps?.of(row);
  const options = on ? tweaking.swaps?.options(row) : undefined;
  const swap = tweaking.swaps && (swapped || options) ? <SwapEdit row={row} swaps={tweaking.swaps} tweak={swapped} options={options} tweaking={tweaking} say={say} /> : null;
  if (shown.length === 0 && !swap) return null;
  return (
    <div className="wb-tweak-edits">
      {shown.map(({ each, tweak }) => {
        const { edit } = each;
        const key = keyOf(each);
        const theme = each.kind === "step" ? each.edit.theme : undefined;
        const also = users.get(movedKey(edit.token, theme));
        const name = shared.has(key) ? `${edit.label}, ${row.property}` : edit.label;
        const was = tweak && (each.kind === "value" ? shownValue(tweak.record.from) : (tweak.record.names?.from ?? stepWords(each.edit, String(tweak.record.from))));
        return (
          // Pointed at or focused, the boards outline the other parts its token changes: a colour's
          // or a shadow's, its own theme's board alone.
          <div
            key={key}
            className="wb-tweak-edit"
            data-tweaked={tweak ? "" : undefined}
            data-token={edit.token}
            data-edit-theme={theme}
            onPointerEnter={() => tweaking.onActive({ token: edit.token, theme })}
            // Left, the token whose field is focused, if one is, is outlined again.
            onPointerLeave={() => {
              const focused = document.activeElement?.closest<HTMLElement>(".wb-tweak-edit")?.dataset;
              tweaking.onActive(focused?.token ? { token: focused.token, theme: focused.editTheme as Theme | undefined } : undefined);
            }}
            onFocus={() => tweaking.onActive({ token: edit.token, theme })}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) tweaking.onActive(undefined);
            }}
          >
            <span className="wb-tweak-value">
              {each.kind === "value" ? (
                on ? (
                  <ValueField edit={each.edit} name={name} value={tweak?.record.to ?? each.edit.from} onValue={(to) => tweaking.set(each.edit, to)} />
                ) : (
                  <>
                    <span className="wb-tweak-name">{name}</span> <strong>{shownValue(tweak?.record.to ?? each.edit.from)}</strong>
                  </>
                )
              ) : on ? (
                <StepsField edit={each.edit} name={name} value={String(tweak?.record.to ?? each.edit.from)} onStep={(step) => tweaking.setStep(each.edit, step)} />
              ) : (
                <>
                  <span className="wb-tweak-name">{name}</span> <strong>{stepWords(each.edit, String(tweak?.record.to ?? each.edit.from))}</strong>
                </>
              )}
              {tweak && <span className="wb-tweak-was">was {was}</span>}
              {tweak && on && (
                <button
                  type="button"
                  className="wb-tweak-reset"
                  aria-label={`Reset ${name}`}
                  onClick={(event) => {
                    // The button goes with the tweak: focus goes back to its field, or to the step it was.
                    event.currentTarget.closest(".wb-tweak-edit")?.querySelector<HTMLElement>(".wb-tweak-input, .wb-tweak-step[data-from] input")?.focus();
                    tweaking.reset(tweak.key);
                    say(`Reset ${name} to ${was}`);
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
      {swap}
    </div>
  );
}

/** The value of a swap's select that is no token: the literal the row drew before any swap. */
const UNSWAPPED = "";

/**
 * A row's token swap: with the switch on, a select of its family's tokens, named for the row's
 * property, "was space-lg" and Reset once swapped; off, a swap's words alone. A swapped row copies its
 * swap: a diff of its part's `.css` where the explain layer found the declaration, else a line.
 */
function SwapEdit({
  row,
  swaps,
  tweak,
  options,
  tweaking,
  say,
}: {
  row: Row;
  swaps: SwapTweaking;
  /** The row's swap, if it has one. */
  tweak: SwapTweakEntry | undefined;
  /** The tokens it can swap to, with the switch on; undefined with it off, or where it can't swap now. */
  options: readonly string[] | undefined;
  tweaking: Tweaking;
  say(words: string): void;
}) {
  const { on } = tweaking;
  const name = `${row.property} token`;
  const was = tweak && swapWords(tweak.record.from);
  // What the row drew before any swap: a literal's value, which no token option is, heads the list as "literal".
  const literal = tweak ? !tweak.record.from.startsWith("var(") : row.token.kind === "literal";
  const now = tweak?.record.to ?? (literal ? UNSWAPPED : row.token.kind === "tokens" ? (row.token.css ?? UNSWAPPED) : UNSWAPPED);
  return (
    <div className="wb-tweak-edit" data-tweaked={tweak ? "" : undefined} data-swap="">
      <span className="wb-tweak-value">
        {on && options && (
          <span className="wb-tweak-name" aria-hidden="true">
            Swap
          </span>
        )}
        {on && options ? (
          <select
            className="wb-tweak-select"
            aria-label={`Swap ${name}`}
            value={now}
            onChange={(event) => {
              const css = event.target.value;
              swaps.set(row, css === UNSWAPPED ? undefined : tokenOfCss(css));
            }}
          >
            {literal && <option value={UNSWAPPED}>literal{was ? `, ${was}` : ""}</option>}
            {options.map((token) => (
              <option key={token} value={tokenCss(token)}>
                {token}
              </option>
            ))}
          </select>
        ) : (
          <>
            <span className="wb-tweak-name">{name}</span> <strong>{tweak ? swapWords(tweak.record.to) : ""}</strong>
          </>
        )}
        {tweak && <span className="wb-tweak-was">was {was}</span>}
        {tweak && on && (
          <button
            type="button"
            className="wb-tweak-reset"
            aria-label={`Reset ${name}`}
            onClick={(event) => {
              // The button goes with the swap: focus goes back to its select.
              event.currentTarget.closest(".wb-tweak-edit")?.querySelector<HTMLElement>(".wb-tweak-select")?.focus();
              swaps.set(row, undefined);
              say(`Reset ${name} to ${was}`);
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
            onClick={() => copyAndSay(copyOne(tweak.record, tweaking.context), `the change to ${name}`, say)}
          >
            <CopyGlyph size={14} stroke={1.5} />
          </button>
        )}
      </span>
    </div>
  );
}
