import { Example } from "@loupe/ui/workbench";
import { FlagsCard, type FlagsCardView } from "../../src/index.js";
import { FLAGS, FLAGS_CROWDED, FLAGS_GLYPHS, FLAGS_OFF, WORDS } from "../../src/samples.js";
import { Said, say, sayCopy } from "./said.js";

/** The card with its callbacks said. */
function Flags({ flags }: { flags: FlagsCardView }) {
  return (
    <FlagsCard
      flags={flags}
      busy={false}
      onPreview={(key, value) => say(`preview ${key} ${JSON.stringify(value)}`)}
      onClear={(key) => say(`clear ${key}`)}
      onClearAll={() => say("clear all")}
      words={WORDS.command}
      onCopy={sayCopy}
    />
  );
}

/** FlagsCard's examples, with its FlagRows. */
export const FLAGS_CARD_EXAMPLES = [
  <Example key="previewed-and-refused" title="Previewed and refused" note="One flag previewed, and a write refused.">
    <Flags flags={FLAGS} />
    <Said />
  </Example>,
  <Example key="glyphs" title="Glyphs the other way" note="An on-or-off flag previewed, a flag with options not.">
    <Flags flags={FLAGS_GLYPHS} />
    <Said />
  </Example>,
  <Example key="crowded" title="Crowded" note="What shows now under its options, words whole.">
    <Flags flags={FLAGS_CROWDED} />
    <Said />
  </Example>,
  <Example key="previews-off" title="Previews off" note="Folded to one line. Open it for why.">
    <Flags flags={FLAGS_OFF} />
    <Said />
  </Example>,
];
