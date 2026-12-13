import { Card } from "@loupe/ui";
import { Frame, States } from "@loupe/ui/workbench";
import { Legend } from "../../src/index.js";
import { WORDS } from "../../src/samples.js";

/** Legend: what the Inspector's marks mean, on one Instance with the app's value ringed and without, and across several. */
export function LegendStates() {
  return (
    <States>
      <Frame title="Legend: a chip on the card rings the app's value">
        <Card variant="divided">
          <Legend words={WORDS.inspector} marks={{ several: false, some: false, app: true, default: true }} />
        </Card>
      </Frame>
      <Frame title="Legend: none does">
        <Card variant="divided">
          <Legend words={WORDS.inspector} marks={{ several: false, some: false, app: false, default: true }} />
        </Card>
      </Frame>
      <Frame title="Legend: across several Instances, a value only some hold">
        <Card variant="divided">
          <Legend words={WORDS.inspector} marks={{ several: true, some: true, app: true, default: true }} />
        </Card>
      </Frame>
    </States>
  );
}
