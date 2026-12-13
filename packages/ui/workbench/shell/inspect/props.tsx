// The Part panel's Props section (the inspect plan's tickets 10, points 1 and 4, 11, point 1, and
// 13, point 4; 12's T4; the workbench-props spec's decisions 2, 5, 6, 7 and 8), above the token
// groups, whenever a part is pinned.
//
// Every part's component shows its props read-only (`prop-rows.ts`): from its package's props file,
// each prop's name and its value, "default" beside one that is the component's own, or alone where
// that isn't known. The props the component was given come first, since they are what makes it this
// one; one of a few options shows them all in a row, its own filled (`variant`: primary, secondary,
// soft). The props left at their default fold under "N more", with those that can't change, each
// with its reason, and what each reason means said once below them; where none was given, the
// defaults stand unfolded. Without a props file, the props it was given alone. A child slot, an
// attribute's part or a UI SDK part has none of its own.
//
// With Tweak on, a prop that can change has a real field named by it, where it stood: a checkbox
// for one on or off, the same row of options to press, a radio each (a select, where they are many),
// a text field for words (a word prop, or its words between the tags, `children`, where they are
// words: elements between them stay read-only). On any frame, the pinned part's component changes
// there, that instance alone, through React (`tweaks/overrides.ts`): kept as another part is
// pinned, or none, and in the tweak list, let go on its Reset, on Reset all, as the view closes, or
// once it is no longer drawn. In the view opened from the page's Playground frame, the frame's own
// component's props are its Playground's instead (`tweaks/playground.ts`), shared with the page's
// Playground, so a prop changed here shows there once the view closes; its other props change
// through React as any instance's do.
//
// A changed prop is a tweak, marked as a token's is: its dot, its value bold, "was md", Reset and
// its copy, the instance's JSX with it changed under the frame it came from. A prop is never saved:
// the list tags it "copy only". With the switch off, the props tweaked show above the rest: their
// value, "was", their copy.
//
// Page DOM, in the page's own colours.

import { Fragment, type ReactNode, useId, useRef, useState } from "react";
import type { ComponentMeta } from "../../props-file.js";
import { isSwitch, type PlaygroundSpec, type Props, type Value, valueWords } from "../doc.js";
import { copyOne } from "./copy/index.js";
import { liveComponent, ownComponentName, type Part, type Rendered } from "./parts.js";
import { type PropRow, propRows, REASON_WORDS } from "./prop-rows.js";
import type { Sources } from "./sources.js";
import { Changed, copyAndSay, type Tweaking } from "./tweak.js";
import { type PropTweakEntry, propTweakOf } from "./tweaks/state.js";

/** What Tweak mode needs of the Playground its view was opened from. */
export type PlaygroundTweaking = {
  spec: PlaygroundSpec<Props>;
  /** Every prop's value as drawn now. */
  props: Props;
  /** Each prop's default, with the props before it; none for a required prop. */
  fallbacks: ReadonlyMap<string, Value | undefined>;
  /** Whether the part pinned is the frame's own component, whose props are the spec's. */
  own: boolean;
  /** Changes a prop to `to`, a tweak from what it is now. */
  set(prop: string, to: Value): void;
};

/** What changes the props of the pinned part's component on the boards, that instance alone (the workbench-props spec's P3). */
export type InstanceTweaking = {
  /** Why its props can't change here, in words: React's renderer out of reach. None where they can. */
  problem?: string;
  /** The tweaks of the pinned part's component, by prop. */
  tweaks: readonly PropTweakEntry[];
  /**
   * Changes a prop of the pinned part's component (`rendered`, as React drew it) to `to`, a tweak
   * from `from`, what it is now as its row says it (`null`: its default, not known).
   */
  set(rendered: Rendered, prop: string, from: Value | null, to: Value): void;
  /** Takes a prop's tweak away: the instance draws it as it was written. */
  reset(prop: string): void;
};

/** A prop's field: a switch, one of its values, or words. */
type Field = { kind: "choice"; values: readonly Value[] } | { kind: "text" };

/** One prop with a field under Tweak: what it is now, its default, its tweak, and what changes it. */
type EditRow = {
  prop: string;
  field: Field;
  /** Its value as drawn now; none where it is its default, not known. */
  value: Value | undefined;
  fallback: Value | undefined;
  tweak: PropTweakEntry | undefined;
  /** Whether the component was given it: it comes first, where one left at its default folds. Never moved by its own tweak, so a field stays where it is pressed. */
  given: boolean;
  set(to: Value): void;
  reset(): void;
};

/** A value in words, among a choice's values or as words. */
const wordsOf = (value: Value | null | undefined, field: Field) => (value === null || value === undefined ? "default" : field.kind === "choice" ? valueWords(value, field.values) : String(value));

/**
 * A text field: what is typed is applied at once, its tweak made or changed as it goes. Leaving it,
 * it reads the value again.
 */
function TextField({ prop, value, onValue }: { prop: string; value: Value | undefined; onValue(to: string): void }) {
  const [draft, setDraft] = useState<string>();
  return (
    <input
      type="text"
      className="wb-part-props-text"
      aria-label={prop}
      spellCheck={false}
      autoComplete="off"
      value={draft ?? (value === undefined ? "" : String(value))}
      onChange={(event) => {
        setDraft(event.target.value);
        onValue(event.target.value);
      }}
      onBlur={() => setDraft(undefined)}
    />
  );
}

/** The most options drawn as a row of choices: more are a select's. */
const MOST_CHOICES = 6;

/** Whether a prop's values are drawn as a row of choices. */
const asChoices = (values: readonly Value[]) => !isSwitch(values) && values.length <= MOST_CHOICES;

/**
 * A prop's options in a row, the one it is filled: to press, a radio each, with `onValue`; else to
 * read, the value and what else it could be said in words.
 */
function Choices({ prop, values, value, fallback, onValue }: { prop: string; values: readonly Value[]; value: Value | undefined; fallback: Value | undefined; onValue?(to: Value): void }) {
  const group = useId();
  const known = value !== undefined && values.includes(value);
  const words = (option: Value) => valueWords(option, values);
  // A value outside the options (a prop the component pressed itself), or a default not known, is said as it is, and none is filled.
  const outside = !known && <span className="wb-part-props-default">{value === undefined ? "default" : words(value)}</span>;
  if (!onValue) {
    return (
      <span className="wb-part-props-choices">
        {outside || <span className="sr-only wb-part-props-given">{words(value as Value)}</span>}
        <span className="sr-only">{`${known && value === fallback ? ", the default" : ""}, one of ${values.map(words).join(", ")}`}</span>
        {values.map((option) => (
          <span key={String(option)} className="wb-part-props-choice" data-chosen={option === value ? "" : undefined} aria-hidden="true">
            {words(option)}
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="wb-part-props-choices" role="radiogroup" aria-label={prop}>
      {outside}
      {values.map((option) => (
        <label key={String(option)} className="wb-part-props-choice" data-chosen={option === value ? "" : undefined} title={option === fallback ? "The default" : undefined}>
          <input type="radio" name={group} aria-label={words(option)} checked={option === value} onChange={() => onValue(option)} />
          <span aria-hidden="true">{words(option)}</span>
        </label>
      ))}
    </span>
  );
}

/** Focuses a prop's field by its name, in `within`: its box, its option, or its words, its fold opened where it is in one. The option is the one it has, or `option`'s, about to be. */
export function focusProp(within: Element, prop: string, option?: string): void {
  const field = [...within.querySelectorAll<HTMLElement>("[aria-label]")].find((each) => each.getAttribute("aria-label") === prop);
  if (!field) return;
  const fold = field.closest("details");
  if (fold) fold.open = true;
  if (field.getAttribute("role") !== "radiogroup") return field.focus();
  const radios = [...field.querySelectorAll<HTMLInputElement>("input")];
  (radios.find((each) => each.getAttribute("aria-label") === option) ?? radios.find((each) => each.checked) ?? radios[0])?.focus();
}

/** A prop's field: a checkbox for one on or off, a row of choices for a few options, else a select of them, the default marked. Named by the prop. */
function PropField({ prop, values, value, fallback, onValue }: { prop: string; values: readonly Value[]; value: Value | undefined; fallback: Value | undefined; onValue(to: Value): void }) {
  if (isSwitch(values)) {
    return <input type="checkbox" className="wb-part-props-check" aria-label={prop} checked={value === true} onChange={(event) => onValue(event.target.checked)} />;
  }
  if (asChoices(values)) return <Choices prop={prop} values={values} value={value} fallback={fallback} onValue={onValue} />;
  // A value outside the spec's (a prop the component pressed itself), or a default not known, shows as it is, chosen by nothing.
  const chosen = value === undefined ? -1 : values.indexOf(value);
  return (
    <select className="wb-part-props-select" aria-label={prop} value={String(chosen)} onChange={(event) => onValue(values[Number(event.target.value)] as Value)}>
      {chosen < 0 && (
        <option value="-1" disabled>
          {value === undefined ? "default" : valueWords(value, values)}
        </option>
      )}
      {values.map((option, at) => (
        <option key={String(option)} value={String(at)}>
          {valueWords(option, values)}
          {option === fallback ? " (default)" : ""}
        </option>
      ))}
    </select>
  );
}

/** Props with fields: with the switch on, a field each, then "was md", Reset and their copy on a line of their own once tweaked; off, the tweaked ones' words and copy alone. */
function EditList({ rows, tweaking, say }: { rows: readonly EditRow[]; tweaking: Tweaking; say(words: string): void }) {
  if (rows.length === 0) return null;
  return (
    <ul className="wb-part-props-list">
      {rows.map((row) => {
        const { prop, field, value, tweak } = row;
        return (
          <li key={prop} className="wb-part-props-row" data-tweaked={tweak ? "" : undefined}>
            <span className="wb-part-props-name">
              {tweak && <span className="wb-tweak-dot" aria-hidden="true" />}
              <PropName name={prop} />
            </span>
            <span className="wb-part-props-value">
              {!tweaking.on ? (
                <strong>{wordsOf(value, field)}</strong>
              ) : field.kind === "text" ? (
                <TextField prop={prop} value={value} onValue={row.set} />
              ) : (
                <PropField prop={prop} values={field.values} value={value} fallback={row.fallback} onValue={row.set} />
              )}
            </span>
            {tweak && (
              <span className="wb-tweak-note">
                <Changed
                  name={prop}
                  was={wordsOf(tweak.record.from, field)}
                  copy={() => copyAndSay(copyOne(tweak.record, tweaking.context), `the change to ${prop}`, say)}
                  reset={
                    tweaking.on
                      ? (button) => {
                          // The button goes with the tweak: focus goes back to its field, on the component drawn anew if putting it back does so.
                          const item = button.closest(".wb-part-props-row");
                          if (item) focusProp(item, prop, wordsOf(tweak.record.from, field));
                          row.reset();
                          say(`Reset ${prop} to ${wordsOf(tweak.record.from, field)}`);
                        }
                      : undefined
                  }
                />
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The Playground's props for the frame's own component, as fields: its spec's controls. */
function playgroundRows(playground: PlaygroundTweaking, tweaking: Tweaking): EditRow[] {
  return playground.spec.controls.map((control) => {
    const { prop } = control;
    const tweak = propTweakOf(tweaking.tweaks, prop);
    return {
      prop,
      field: { kind: "choice", values: control.values as readonly Value[] },
      value: playground.props[prop] as Value,
      fallback: playground.fallbacks.get(prop),
      tweak,
      // What the Playground is for: its own controls never fold.
      given: true,
      set: (to) => playground.set(prop, to),
      reset: () => {
        if (tweak) playground.set(prop, tweak.record.from as Value);
      },
    };
  });
}

/** Whether a row can have a field: one of its options, or words where its value is words or none (never elements). */
function fieldOf(row: PropRow): Field | undefined {
  if (row.edit === "options" && row.options && row.options.length > 0) return { kind: "choice", values: row.options };
  if (row.edit === "text" && !row.opaque && (row.raw === undefined || typeof row.raw === "string")) return { kind: "text" };
  return undefined;
}

/** An instance's props that can change, as fields, from its rows; its tweaks' values over what React drew. `ungiven` holds the tweaked ones it wasn't given. */
function instanceRows(rows: readonly PropRow[], rendered: Rendered, instance: InstanceTweaking, ungiven: Set<string>): EditRow[] {
  return rows.flatMap((row) => {
    const field = fieldOf(row);
    if (!field) return [];
    const tweak = instance.tweaks.find((one) => one.record.target === row.name);
    const value = tweak ? tweak.record.to : row.raw;
    const given = tweak?.record.written ? Object.hasOwn(tweak.record.written, row.name) : row.origin === "passed" && !ungiven.has(row.name);
    // Put back, a prop is still drawn as its tweak had it until React draws it again: until then it
    // is no more given than it was, so its row stays where it is, focus in it.
    if (tweak && !given) ungiven.add(row.name);
    else if (!tweak && row.origin !== "passed") ungiven.delete(row.name);
    return [
      {
        prop: row.name,
        field,
        value,
        fallback: row.origin === "default" ? row.raw : undefined,
        tweak,
        given,
        set: (to: Value) => instance.set(rendered, row.name, tweak ? tweak.record.from : (row.raw ?? null), to),
        reset: () => instance.reset(row.name),
      },
    ];
  });
}

/**
 * A prop's name, breakable only where a word of it begins (`focusable·When·Disabled`), so a narrow
 * column wraps it between words, never inside one: a capital after a small letter or a digit, so
 * an acronym stays whole (`inner·HTML`).
 */
export function PropName({ name }: { name: string }) {
  const words = name.split(/(?<=[a-z0-9])(?=[A-Z])/);
  return (
    <>
      {words.map((word, index) => (
        <Fragment key={index}>
          {index > 0 && <wbr />}
          {word}
        </Fragment>
      ))}
    </>
  );
}

/** A read-only row's value, "default" beside one that is the component's own, or alone where it isn't known. */
function RowValue({ row }: { row: PropRow }) {
  if (row.value === undefined) return row.origin === "unknown" && !row.reason ? <span className="wb-part-props-default">default</span> : null;
  return (
    <>
      <span className="wb-part-props-given">{row.value}</span>
      {row.origin === "default" && <span className="wb-part-props-default"> default</span>}
    </>
  );
}

/** One read-only row: its name, then its value, among its options where they are a few; or why it can't change. */
function ReadRow({ row }: { row: PropRow }) {
  const { options } = row;
  return (
    <div>
      <dt>
        <PropName name={row.name} />
      </dt>
      <dd>
        {options && options.length > 1 && asChoices(options) ? (
          <Choices prop={row.name} values={options} value={row.raw} fallback={row.origin === "default" ? row.raw : undefined} />
        ) : (
          <span className="wb-part-props-value">
            <RowValue row={row} />
          </span>
        )}
        {row.reason && <span className="wb-part-props-reason">{row.reason.toLowerCase()}</span>}
      </dd>
    </div>
  );
}

/** A part's component, as React drew it, with its props file's entry. */
type Whose = { rendered: Rendered; meta: ComponentMeta | undefined };

/** Whose props a part shows: the component named `name` (the Playground's), else the one the part is its own part of. None for a child slot, an attribute's part, a UI SDK part. */
function componentOf(part: Part, sources: Sources | undefined, name?: string): Whose | undefined {
  const named = name ?? ownComponentName(part);
  const rendered = named !== undefined ? liveComponent(part.element, named) : undefined;
  return rendered && { rendered, meta: sources?.props?.(rendered.file, rendered.name) };
}

/** Read-only rows, a name and its value each; nothing for none. */
const ReadList = ({ rows }: { rows: readonly PropRow[] }) =>
  rows.length > 0 && (
    <dl className="wb-part-props-read">
      {rows.map((row) => (
        <ReadRow key={row.name} row={row} />
      ))}
    </dl>
  );

/** What folds under the props given: those left at their default, `children`, then those that can't change, each with its reason, and what each reason means. Opened where one in it is tweaked, so a change is never hidden. */
function Fold({ words, tweaked, inspectOnly, children }: { words: string; tweaked: boolean; inspectOnly: readonly PropRow[]; children?: ReactNode }) {
  const [open, setOpen] = useState(tweaked);
  const [was, setWas] = useState(tweaked);
  if (was !== tweaked) {
    setWas(tweaked);
    if (tweaked) setOpen(true);
  }
  return (
    <details className="wb-part-props-more" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {words}
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 4.5 6 7.5l3-3" />
        </svg>
      </summary>
      {children}
      <ReadList rows={inspectOnly} />
      {inspectOnly.length > 0 && (
        <dl className="wb-part-props-reasons">
          {[...new Set(inspectOnly.flatMap((row) => (row.reason ? [row.reason] : [])))].map((reason) => (
            <div key={reason}>
              <dt>{reason.toLowerCase()}</dt>
              <dd>{REASON_WORDS[reason] ?? reason}</dd>
            </div>
          ))}
        </dl>
      )}
    </details>
  );
}

/**
 * The pinned part's Props section, whenever a part is pinned: its component's props, those it was
 * given first, the rest folded; with Tweak on, a field for each that can change, the Playground's
 * for a Playground's own component; with it off, the props tweaked above the rest.
 */
export function PropsSection({ part, tweaking, sources, say }: { part: Part; tweaking: Tweaking; sources?: Sources; say(words: string): void }) {
  const headingId = useId();
  const { on, playground } = tweaking;
  const own = playground?.own ? playground : undefined;
  // A Playground's own component is the spec's (a Button a Tooltip wraps); any other part, its own.
  const whose = componentOf(part, sources, own?.spec.name);
  const named = own ? own.spec.name : whose?.rendered.name;
  const all = propRows(whose?.meta, whose?.rendered, part.element);
  const instance = whose && tweaking.instance;
  const usable = instance && !instance.problem ? instance : undefined;
  const fromPlayground = own ? playgroundRows(own, tweaking) : [];
  const pressed = new Set(fromPlayground.map((row) => row.prop));
  const ungiven = useRef<{ element: Element; props: Set<string> }>(undefined);
  if (ungiven.current?.element !== part.element) ungiven.current = { element: part.element, props: new Set() };
  const fromInstance = usable && whose ? instanceRows(all.editable, whose.rendered, usable, ungiven.current.props).filter((row) => !pressed.has(row.prop)) : [];
  // With the switch on, a prop with a field shows there alone; off, a tweaked one does.
  const edits = [...fromPlayground, ...fromInstance].filter((row) => on || row.tweak);
  const fielded = new Set(edits.map((row) => row.prop));
  const read = all.editable.filter((row) => !fielded.has(row.name));
  const inspectOnly = all.inspectOnly.filter((row) => !fielded.has(row.name));
  // Those it was given first. Where it was given none, its defaults are all there is to say: none folds.
  const first = (row: EditRow | PropRow) => ("prop" in row ? row.given || !on : row.origin === "passed");
  const none = ![...edits, ...read].some(first);
  const leads = (row: EditRow | PropRow) => none || first(row);
  const folded = { edits: edits.filter((row) => !leads(row)), read: read.filter((row) => !leads(row)) };
  const count = folded.edits.length + folded.read.length + inspectOnly.length;
  return (
    <section className="wb-part-props" aria-labelledby={headingId}>
      <h4 id={headingId} className="wb-part-title">
        Props
        {named && <code className="wb-part-props-of">{`<${named}>`}</code>}
        {!(on && edits.length > 0) && <span className="wb-part-props-of">read-only</span>}
      </h4>
      {on && instance?.problem && <p className="wb-part-props-none">{`Props can't change here: ${instance.problem}.`}</p>}
      <EditList rows={edits.filter(leads)} tweaking={tweaking} say={say} />
      <ReadList rows={read.filter(leads)} />
      {edits.length + read.length + inspectOnly.length === 0 && <p className="wb-part-props-none">No props it shows</p>}
      {count > 0 && (
        <Fold words={edits.length + read.length > 0 ? `${count} more` : `${count} inspect only`} tweaked={folded.edits.some((row) => row.tweak)} inspectOnly={inspectOnly}>
          <EditList rows={folded.edits} tweaking={tweaking} say={say} />
          <ReadList rows={folded.read} />
        </Fold>
      )}
    </section>
  );
}
