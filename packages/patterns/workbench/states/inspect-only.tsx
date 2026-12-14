import { Card } from "@loupe/ui";
import { Example } from "@loupe/ui/workbench";
import { InspectOnly, PropRow } from "../../src/index.js";
import { INSPECT_ONLY, INSPECT_ONLY_SHARED, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** A prop nothing can change, as the Inspector lists it. */
const pairRow = (item: (typeof INSPECT_ONLY.rows)[number]) => (
  <PropRow
    key={item.name}
    item={item}
    variant="pair"
    words={WORDS.inspector}
    onSet={(write, value) => say(`set ${write.prop} to ${JSON.stringify(value)}`)}
    onText={(write, text) => say(`typed ${JSON.stringify(text)} in ${write.prop}`)}
    onReset={(write) => say(`reset ${write.prop}`)}
    onSelect={(id) => say(`select ${id}`)}
    onHover={() => {}}
  />
);

/** InspectOnly's examples: the props nothing can change, folded, and open on the one reason they share. */
export const INSPECT_ONLY_EXAMPLES = [
  <Example key="folded" title="Folded" note="Each prop keeps its own reason. Open the row to read them.">
    <Card variant="divided">
      <InspectOnly inspect={INSPECT_ONLY} row={pairRow} />
    </Card>
    <Said />
  </Example>,
  <Example key="one-shared-reason" title="One shared reason" note="Open, with the one reason every prop shares.">
    <Card variant="divided">
      <InspectOnly inspect={INSPECT_ONLY_SHARED} row={pairRow} />
    </Card>
    <Said />
  </Example>,
];
