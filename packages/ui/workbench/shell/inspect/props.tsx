// The Props section of the Part panel in Tweak mode (the inspect plan's tickets 10, points 1 and 4,
// 11, point 1, and 13, point 4; 12's T4), above the token groups.
//
// In the view opened from the page's Playground frame, the frame's own component (the part its
// Playground's component draws) has its props from the Playground's spec, editable: each a real
// field named by its prop, a checkbox for one that is on or off, a select for the rest. A changed
// prop is a tweak, marked as a token's is: its dot, its value bold, "was md", Reset and its copy,
// which is the Playground's code line. Its other props, those its Playground passes but doesn't
// press, show read-only below. The view and the page's Playground share their props
// (`tweaks/playground.ts`), so a prop changed here shows there once the view closes. Open, checked
// and disabled are props like any other.
//
// Every other part, and every part in an example's view, shows the props its component was
// rendered with, read-only, from React's tree (`liveProps`): words, numbers, on and off.
//
// With the switch off, as a token's row, only the props tweaked show: their value, "was", their
// copy. Page DOM, in the page's own colours.

import { useId } from "react";
import { CopyGlyph } from "../code.js";
import type { PlaygroundSpec, Props, Value } from "../doc.js";
import { copyOne } from "./copy/index.js";
import { liveProps, type Part, type PartPath } from "./parts.js";
import { copyAndSay, type Tweaking } from "./tweak.js";
import { propKey, propTweakOf } from "./tweaks/state.js";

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

/**
 * The frame's own component among `parts`: the outermost part named by the Playground's component,
 * or built from it (a Button a Tooltip wraps). Where none is (a component that draws no one box of
 * its own, an AlertDialog's trigger and popup), the outermost part: what the Playground draws.
 */
export function ownPath(parts: readonly Part[], name: string): PartPath | undefined {
  const down = (level: readonly Part[], path: PartPath): PartPath | undefined => {
    for (const [index, part] of level.entries()) {
      const here = [...path, index];
      if (part.kind !== "UI SDK" && (part.name === name || part.builtFrom.some((maker) => maker.name === name))) return here;
      const inside = down(part.children, here);
      if (inside) return inside;
    }
    return undefined;
  };
  return down(parts, []) ?? (parts.length > 0 ? [0] : undefined);
}

/** A prop's value in words: `md`, `2`, `true`, or `none` for `false` among words (Toggle's `tone`). */
function valueWords(value: Value, values: readonly Value[]): string {
  return value === false && values.some((option) => typeof option === "string") ? "none" : String(value);
}

/** Whether a prop is on or off: its values `false` and `true` alone. */
const isSwitch = (values: readonly Value[]) => values.length === 2 && values.includes(false) && values.includes(true);

/** A prop's field: a checkbox for one on or off, else a select of its values, the default marked. Named by the prop. */
function PropField({ prop, values, value, fallback, onValue }: { prop: string; values: readonly Value[]; value: Value; fallback: Value | undefined; onValue(to: Value): void }) {
  if (isSwitch(values)) {
    return <input type="checkbox" className="wb-props-check" aria-label={prop} checked={value === true} onChange={(event) => onValue(event.target.checked)} />;
  }
  // A value outside the spec's (a prop the component pressed itself) shows as it is, chosen by nothing.
  const chosen = values.indexOf(value);
  return (
    <select className="wb-props-select" aria-label={prop} value={String(chosen)} onChange={(event) => onValue(values[Number(event.target.value)] as Value)}>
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
    <ul className="wb-props-list">
      {rows.map(({ control, tweak }) => {
        const { prop } = control;
        const values = control.values as readonly Value[];
        const value = props[prop] as Value;
        return (
          <li key={prop} className="wb-props-row" data-tweaked={tweak ? "" : undefined}>
            <span className="wb-props-name">
              {tweak && <span className="wb-tweak-dot" aria-hidden="true" />}
              {prop}
            </span>
            <span className="wb-props-value">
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
                    // The button goes with the tweak: focus goes back to its field.
                    event.currentTarget.closest(".wb-props-row")?.querySelector<HTMLElement>("input, select")?.focus();
                    tweaking.reset(propKey(prop));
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
 * A part's props, read from React's tree: read-only. With `playground`, the props of its component
 * that the Playground passes but doesn't press, and nothing where none is.
 */
function ReadProps({ part, playground }: { part: Part; playground?: PlaygroundSpec<Props> }) {
  const pressed = new Set(playground?.controls.map((control) => control.prop));
  const props = Object.entries(liveProps(part.element, playground?.name) ?? {}).filter(([prop]) => !pressed.has(prop));
  if (props.length === 0) return playground ? null : <p className="wb-props-none">No props it shows</p>;
  return (
    <dl className="wb-props-read">
      {props.map(([prop, value]) => (
        <div key={prop}>
          <dt>{prop}</dt>
          <dd>{String(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The pinned part's Props section: the Playground's, editable, for the frame's own component in a
 * view opened from the Playground; read-only from React's tree for every other part. Nothing with
 * the switch off, but the props tweaked.
 */
export function PropsSection({ part, tweaking, say }: { part: Part; tweaking: Tweaking; say(words: string): void }) {
  const headingId = useId();
  const playground = tweaking.playground;
  const own = playground?.own ? playground : undefined;
  if (!tweaking.on && !(own && own.spec.controls.some((control) => propTweakOf(tweaking.tweaks, control.prop)))) return null;
  return (
    <section className="wb-props" aria-labelledby={headingId}>
      <h4 id={headingId} className="wb-props-title">
        Props
        {own ? <code className="wb-props-of">{`<${own.spec.name}>`}</code> : <span className="wb-props-of">read-only</span>}
      </h4>
      {own ? <OwnProps playground={own} tweaking={tweaking} say={say} /> : <ReadProps part={part} />}
      {own && tweaking.on && <ReadProps part={part} playground={own.spec} />}
    </section>
  );
}
