import { Card } from "@loupe/ui";
import { Example } from "@loupe/ui/workbench";
import { Legend } from "../../src/index.js";
import { WORDS } from "../../src/samples.js";

/** Legend's examples: what the Inspector's marks mean, its three readings one under the other. */
export const LEGEND_EXAMPLES = [
  <Example key="marks" title="Marks" note="On one Instance with a chip that rings the app's value, then with none; last, across several Instances, where only some hold a value.">
    <Card variant="divided">
      <Legend words={WORDS.inspector} marks={{ several: false, some: false, app: true, default: true }} />
    </Card>
    <Card variant="divided">
      <Legend words={WORDS.inspector} marks={{ several: false, some: false, app: false, default: true }} />
    </Card>
    <Card variant="divided">
      <Legend words={WORDS.inspector} marks={{ several: true, some: true, app: true, default: true }} />
    </Card>
  </Example>,
];
