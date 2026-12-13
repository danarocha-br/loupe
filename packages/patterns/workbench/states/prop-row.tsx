import { Card } from "@loupe/ui";
import { Frame, States } from "@loupe/ui/workbench";
import { Legend, PropRow } from "../../src/index.js";
import { GLYPH_ITEMS, PROP_ITEMS, SIZE_AT_SCOPE, SWITCH_AT_SCOPE, SWITCH_CHANGED, TONE_AT_SCOPE, TYPE_INSPECT_ONLY, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/** PropRow: a row per prop as the Inspector draws them, every other glyph, a changed switch, a scope's rows, and a pair in Inspect only. Each write is said, not made. */
export function PropRowStates() {
  const { say, Said } = useSaid();
  const calls = {
    onSet: (write: { prop: string }, value: unknown) => say(`set ${write.prop} to ${JSON.stringify(value)}`),
    onText: (write: { prop: string }, text: string) => say(`typed ${JSON.stringify(text)} in ${write.prop}`),
    onReset: (write: { prop: string }) => say(`reset ${write.prop}`),
    onSelect: (id: string) => say(`select ${id}`),
    onHover: () => {},
  };
  return (
    <States>
      <Frame title="PropRow: variant overridden, size, text, a switch and a held state, then the Legend">
        <Card variant="divided">
          {PROP_ITEMS.map((item) => (
            <PropRow key={item.name} item={item} words={WORDS.inspector} {...calls} />
          ))}
          <Legend words={WORDS.inspector} marks={{ several: false, some: false, app: true, default: true }} />
        </Card>
      </Frame>
      <Frame title="PropRow's other glyphs: colour, focus, a true/false prop, alignment, side, layer, code and anything else">
        <Card variant="divided">
          {GLYPH_ITEMS.map((item) => (
            <PropRow key={item.name} item={item} words={WORDS.inspector} {...calls} />
          ))}
        </Card>
      </Frame>
      <Frame title="PropRow changed: a true/false prop with a long name, what it was and Reset beside its switch; and at a scope that differs, its counts under the line">
        <Card variant="divided">
          <PropRow item={SWITCH_CHANGED} words={WORDS.inspector} {...calls} />
          <PropRow item={SWITCH_AT_SCOPE} words={WORDS.inspector} {...calls} />
        </Card>
      </Frame>
      <Frame title="PropRow at a scope: its counts per option, a value only some hold, changed and not; and a pair, as Inspect only lists it">
        <Card variant="divided">
          <PropRow item={TONE_AT_SCOPE} words={WORDS.inspector} {...calls} />
          <PropRow item={SIZE_AT_SCOPE} words={WORDS.inspector} {...calls} />
          <div className="wb-pairs">
            <PropRow item={TYPE_INSPECT_ONLY} variant="pair" words={WORDS.inspector} {...calls} />
          </div>
        </Card>
      </Frame>
      <Said />
    </States>
  );
}
