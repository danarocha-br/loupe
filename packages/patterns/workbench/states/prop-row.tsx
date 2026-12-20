import { Card } from "@loupe/ui";
import { Example } from "@loupe/ui/workbench";
import { Legend, PropRow } from "../../src/index.js";
import { GLYPH_ITEMS, ICON_AT_SCOPE, PROP_ITEMS, SIZE_AT_SCOPE, SWITCH_AT_SCOPE, SWITCH_CHANGED, TONE_AT_SCOPE, TYPE_INSPECT_ONLY, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** A row's callbacks, each said and not made. */
const CALLS = {
  onSet: (write: { prop: string }, value: unknown) => say(`set ${write.prop} to ${JSON.stringify(value)}`),
  onText: (write: { prop: string }, text: string) => say(`typed ${JSON.stringify(text)} in ${write.prop}`),
  onReset: (write: { prop: string }) => say(`reset ${write.prop}`),
  onSelect: (id: string) => say(`select ${id}`),
  onHover: () => {},
};

/** PropRow's examples: a row per prop as the Inspector draws them, every other glyph, a changed switch, and a scope's rows with a pair in Inspect only. */
export const PROP_ROW_EXAMPLES = [
  <Example key="rows" title="Rows" note="A variant overridden, a size, text, a switch and a held state, then the Legend.">
    <Card variant="divided">
      {PROP_ITEMS.map((item) => (
        <PropRow key={item.name} item={item} words={WORDS.inspector} {...CALLS} />
      ))}
      <Legend words={WORDS.inspector} marks={{ several: false, some: false, app: true, default: true }} />
    </Card>
    <Said />
  </Example>,
  <Example key="other-glyphs" title="Other glyphs" note="Colour, focus, a true/false prop, alignment, side, layer, code and anything else.">
    <Card variant="divided">
      {GLYPH_ITEMS.map((item) => (
        <PropRow key={item.name} item={item} words={WORDS.inspector} {...CALLS} />
      ))}
    </Card>
    <Said />
  </Example>,
  <Example key="changed" title="Changed" note="A true/false prop with a long name, what it was and Reset beside its switch; and at a scope that differs, its counts under the line.">
    <Card variant="divided">
      <PropRow item={SWITCH_CHANGED} words={WORDS.inspector} {...CALLS} />
      <PropRow item={SWITCH_AT_SCOPE} words={WORDS.inspector} {...CALLS} />
    </Card>
    <Said />
  </Example>,
  <Example key="at-a-scope" title="At a scope" note="Chips that count every member, and no counts line; values no chip offers, counted under the line from the name's edge; a value only some hold, changed and not; then a pair, as Inspect only lists it.">
    <Card variant="divided">
      <PropRow item={TONE_AT_SCOPE} words={WORDS.inspector} {...CALLS} />
      <PropRow item={ICON_AT_SCOPE} words={WORDS.inspector} {...CALLS} />
      <PropRow item={SIZE_AT_SCOPE} words={WORDS.inspector} {...CALLS} />
      <div className="wb-pairs">
        <PropRow item={TYPE_INSPECT_ONLY} variant="pair" words={WORDS.inspector} {...CALLS} />
      </div>
    </Card>
    <Said />
  </Example>,
];
