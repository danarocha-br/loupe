// The Part panel's Props section (the inspect plan's tickets 10, points 1 and 4, 11, point 1, and
// 13, point 4; 12's T4; the workbench-props spec's decisions 2 and 5), above the token groups,
// whenever a part is pinned.
//
// Every part's component shows its props read-only (`prop-rows.ts`): from its package's props file,
// each prop's name, its value, bold where it was given one that isn't its default, "(default)"
// where it is the component's own, "default" where that isn't known, and every value it can take,
// `md · lg`. The props it can change come first; the rest fold under "N more", each with its
// reason, and what each reason means said once below them. Without a props file, the props it was
// given alone. A child slot, an attribute's part or a UI SDK part has none of its own.
//
// In the view opened from the page's Playground frame, with Tweak on, the frame's own component
// (the part its Playground's component draws) has its props from the Playground's spec, editable:
// each a real field named by its prop, a checkbox for one that is on or off, a select for the rest.
// A changed prop is a tweak, marked as a token's is: its dot, its value bold, "was md", Reset and
// its copy, which is the Playground's code line. Its other props, those its Playground passes but
// doesn't press, show read-only below. The view and the page's Playground share their props
// (`tweaks/playground.ts`), so a prop changed here shows there once the view closes. Open, checked
// and disabled are props like any other. With the switch off, the props tweaked show above the
// rest: their value, "was", their copy.
//
// Page DOM, in the page's own colours.

import { Fragment, useId } from "react";
import type { ComponentMeta } from "../../props-file.js";
import { CopyGlyph } from "../code.js";
import { type PlaygroundSpec, type Props, type Value, valueWords } from "../doc.js";
import { copyOne } from "./copy/index.js";
import { liveComponent, ownComponentName, type Part, type Rendered } from "./parts.js";
import { type PropRow, propRows, REASON_WORDS } from "./prop-rows.js";
import type { Sources } from "./sources.js";
import { copyAndSay, type Tweaking } from "./tweak.js";
import { propTweakOf } from "./tweaks/state.js";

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

/** Whether a prop is on or off: its values `false` and `true` alone. */
const isSwitch = (values: readonly Value[]) => values.length === 2 && values.includes(false) && values.includes(true);

/** A prop's field: a checkbox for one on or off, else a select of its values, the default marked. Named by the prop. */
function PropField({ prop, values, value, fallback, onValue }: { prop: string; values: readonly Value[]; value: Value; fallback: Value | undefined; onValue(to: Value): void }) {
  if (isSwitch(values)) {
    return <input type="checkbox" className="wb-part-props-check" aria-label={prop} checked={value === true} onChange={(event) => onValue(event.target.checked)} />;
  }
  // A value outside the spec's (a prop the component pressed itself) shows as it is, chosen by nothing.
  const chosen = values.indexOf(value);
  return (
    <select className="wb-part-props-select" aria-label={prop} value={String(chosen)} onChange={(event) => onValue(values[Number(event.target.value)] as Value)}>
      {chosen < 0 && (
        <option value="-1" disabled>
          {valueWords(value, values)}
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

/** The Playground's props for the frame's own component: fields with the switch on, the tweaked ones' words with it off. */
function OwnProps({ playground, tweaking, say }: { playground: PlaygroundTweaking; tweaking: Tweaking; say(words: string): void }) {
  const { spec, props, fallbacks } = playground;
  const rows = spec.controls.flatMap((control) => {
    const tweak = propTweakOf(tweaking.tweaks, control.prop);
    return tweaking.on || tweak ? [{ control, tweak }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <ul className="wb-part-props-list">
      {rows.map(({ control, tweak }) => {
        const { prop } = control;
        const values = control.values as readonly Value[];
        const value = props[prop] as Value;
        return (
          <li key={prop} className="wb-part-props-row" data-tweaked={tweak ? "" : undefined}>
            <span className="wb-part-props-name">
              {tweak && <span className="wb-tweak-dot" aria-hidden="true" />}
              <PropName name={prop} />
            </span>
            <span className="wb-part-props-value">
              {tweaking.on ? (
                <PropField prop={prop} values={values} value={value} fallback={fallbacks.get(prop)} onValue={(to) => playground.set(prop, to)} />
              ) : (
                <strong>{valueWords(value, values)}</strong>
              )}
              {tweak && <span className="wb-tweak-was">was {valueWords(tweak.record.from, values)}</span>}
              {tweak && tweaking.on && (
                <button
                  type="button"
                  className="wb-tweak-reset"
                  aria-label={`Reset ${prop}`}
                  onClick={(event) => {
                    // The button goes with the tweak: focus goes back to its field, on the component drawn anew if putting it back does so.
                    event.currentTarget.closest(".wb-part-props-row")?.querySelector<HTMLElement>("input, select")?.focus();
                    playground.set(prop, tweak.record.from);
                    say(`Reset ${prop} to ${valueWords(tweak.record.from, values)}`);
                  }}
                >
                  Reset
                </button>
              )}
              {tweak && (
                <button
                  type="button"
                  className="wb-part-copy"
                  aria-label={`Copy the change to ${prop}`}
                  title={`Copy the change to ${prop}`}
                  onClick={() => copyAndSay(copyOne(tweak.record, tweaking.context), `the change to ${prop}`, say)}
                >
                  <CopyGlyph size={14} stroke={1.5} />
                </button>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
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

/** A read-only row's value: bold where it was given one that isn't its default, "(default)" where it is the component's own, "default" where that isn't known. */
function RowValue({ row }: { row: PropRow }) {
  if (row.value === undefined) return row.origin === "unknown" && !row.reason ? <span className="wb-part-props-default">default</span> : null;
  return (
    <>
      {row.changed ? <strong className="wb-part-props-given">{row.value}</strong> : <span className="wb-part-props-given">{row.value}</span>}
      {row.origin === "default" && <span className="wb-part-props-default"> (default)</span>}
    </>
  );
}

/** One read-only row: its name, its value, and every value it can take, or why it can't change. */
function ReadRow({ row }: { row: PropRow }) {
  return (
    <div>
      <dt>
        <PropName name={row.name} />
      </dt>
      <dd>
        <span className="wb-part-props-value">
          <RowValue row={row} />
        </span>
        {row.options && row.options.length > 0 && <span className="wb-part-props-options">{row.options.map((option) => valueWords(option, row.options ?? [])).join(" · ")}</span>}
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

/**
 * A part's props, read-only: those it can change, then the rest folded under "N more", with what
 * each of their reasons means. With `skip`, all but those (the props a Playground presses, which
 * its fields show).
 */
function ReadProps({ part, whose, skip }: { part: Part; whose: Whose | undefined; skip?: ReadonlySet<string> }) {
  const all = propRows(whose?.meta, whose?.rendered, part.element);
  const shown = (rows: readonly PropRow[]) => rows.filter((row) => !skip?.has(row.name));
  const editable = shown(all.editable);
  const inspectOnly = shown(all.inspectOnly);
  if (editable.length === 0 && inspectOnly.length === 0) return skip ? null : <p className="wb-part-props-none">No props it shows</p>;
  return (
    <>
      {editable.length > 0 && (
        <dl className="wb-part-props-read">
          {editable.map((row) => (
            <ReadRow key={row.name} row={row} />
          ))}
        </dl>
      )}
      {inspectOnly.length > 0 && (
        <details className="wb-part-props-more">
          <summary>{editable.length > 0 ? `${inspectOnly.length} more` : `${inspectOnly.length} inspect only`}</summary>
          <dl className="wb-part-props-read">
            {inspectOnly.map((row) => (
              <ReadRow key={row.name} row={row} />
            ))}
          </dl>
          <dl className="wb-part-props-reasons">
            {[...new Set(inspectOnly.flatMap((row) => (row.reason ? [row.reason] : [])))].map((reason) => (
              <div key={reason}>
                <dt>{reason.toLowerCase()}</dt>
                <dd>{REASON_WORDS[reason] ?? reason}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  );
}

/**
 * The pinned part's Props section, whenever a part is pinned: its component's props, read-only;
 * in a view opened from the Playground, with Tweak on, the Playground's, editable, for the frame's
 * own component, and with it off, the props tweaked above the rest.
 */
export function PropsSection({ part, tweaking, sources, say }: { part: Part; tweaking: Tweaking; sources?: Sources; say(words: string): void }) {
  const headingId = useId();
  const playground = tweaking.playground;
  const own = playground?.own ? playground : undefined;
  const pressed = own && new Set(own.spec.controls.map((control) => control.prop));
  const editing = own && tweaking.on;
  const tweaked = own?.spec.controls.filter((control) => propTweakOf(tweaking.tweaks, control.prop)).map((control) => control.prop);
  // A Playground's own component is the spec's (a Button a Tooltip wraps); any other part, its own.
  const whose = componentOf(part, sources, own?.spec.name);
  const named = own ? own.spec.name : whose?.rendered.name;
  return (
    <section className="wb-part-props" aria-labelledby={headingId}>
      <h4 id={headingId} className="wb-part-props-title">
        Props
        {named && <code className="wb-part-props-of">{`<${named}>`}</code>}
        {!editing && <span className="wb-part-props-of">read-only</span>}
      </h4>
      {own && <OwnProps playground={own} tweaking={tweaking} say={say} />}
      <ReadProps part={part} whose={whose} skip={editing ? pressed : tweaked?.length ? new Set(tweaked) : undefined} />
    </section>
  );
}
