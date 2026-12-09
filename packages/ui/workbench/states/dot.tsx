import { Dot, type DotTone } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

const TONES: DotTone[] = ["error", "changed", "idle", "off", "dashed", "current", "current-ring"];

/** A Dot whose tone and size the reader presses. An idle ring takes no `small`, so it is drawn at its 10px whatever is pressed. */
export const DOT_PLAYGROUND = playground<{ tone: Exclude<DotTone, "idle">; small: boolean }>({
  name: "Dot",
  controls: [
    // No `idle`: an idle ring takes no `small`, so the code line could write what the type refuses. Tones shows it.
    { prop: "tone", values: TONES.filter((tone) => tone !== "idle"), default: "error", required: true },
    { prop: "small", values: [false, true], default: false },
  ],
  render: ({ tone, small }) => <Dot tone={tone} small={small} />,
  children: () => "",
});

/**
 * Dot's examples, each beside the words that say what it marks. `current` and `current-ring`
 * draw in the colour a caller sets, so they sit in two hues, as a pattern's `[data-hue]` row
 * colours them (frame.css).
 */
export const DOT_EXAMPLES = [
  <Example key="tones" title="Tones" note="No default: `tone` is required. `error` for a failure, `changed` for a change or a warning about one, `off` for off, `dashed` for there but out of reach, `idle` for held aside, a 10px ring. The words beside it say it; the dot repeats it in colour.">
    <Variants>
      <Variant label={'tone="error"'}>
        <span className="wb-mark">
          <Dot tone="error" /> Product layer missing
        </span>
      </Variant>
      <Variant label={'tone="changed"'}>
        <span className="wb-mark">
          <Dot tone="changed" /> Not generated yet
        </span>
      </Variant>
      <Variant label={'tone="off"'}>
        <span className="wb-mark">
          <Dot tone="off" /> App decides
        </span>
      </Variant>
      <Variant label={'tone="dashed"'}>
        <span className="wb-mark">
          <Dot tone="dashed" /> On the server
        </span>
      </Variant>
      <Variant label={'tone="idle"'}>
        <span className="wb-mark">
          <Dot tone="idle" /> Held for review
        </span>
      </Variant>
    </Variants>
  </Example>,
  <Example key="small" title="Small" note="Not by default: a dot is 8px. `small` draws it at 6px, as a flag's row and the scope's meter do. An `idle` ring is always 10px and takes no `small`.">
    <Variants>
      <Variant label={'tone="changed" small'}>
        <span className="wb-mark">
          <Dot tone="changed" small /> Previewing on
        </span>
      </Variant>
      <Variant label={'tone="off" small'}>
        <span className="wb-mark">
          <Dot tone="off" small /> App decides
        </span>
      </Variant>
      <Variant label={'tone="dashed" small'}>
        <span className="wb-mark">
          <Dot tone="dashed" small /> On the server
        </span>
      </Variant>
      <Variant label={'tone="error" small'}>
        <span className="wb-mark">
          <Dot tone="error" small /> 6px
        </span>
      </Variant>
    </Variants>
  </Example>,
  <Example key="current-colour" title="Current colour" note="`current` fills the dot and `current-ring` rings it in the colour the caller sets on it or its parent: a component's hue in a call site's card and the scope's meter. Here in two hues.">
    <Variants>
      <Variant label={'tone="current"'}>
        <span className="wb-mark wb-line" data-hue="0">
          <Dot tone="current" /> Reached
        </span>
      </Variant>
      <Variant label={'tone="current-ring"'}>
        <span className="wb-mark wb-line" data-hue="0">
          <Dot tone="current-ring" /> An Instance
        </span>
      </Variant>
      <Variant label={'tone="current" small'}>
        <span className="wb-mark wb-line" data-hue="1">
          <Dot tone="current" small /> Reached
        </span>
      </Variant>
      <Variant label={'tone="current-ring" small'}>
        <span className="wb-mark wb-line" data-hue="1">
          <Dot tone="current-ring" small /> Left out
        </span>
      </Variant>
    </Variants>
  </Example>,
];
