import { Card } from "@loupe/ui";
import { Example } from "@loupe/ui/workbench";
import { Identity, NoGroup } from "../../src/index.js";
import { IDENTITY, NO_GROUP, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** An Instance with nothing around it: no change numbers, tags, chips or Inside. */
const UNREACHED = { ...IDENTITY, keys: [], tags: [], chips: [], crumbs: [] };

/** NoGroup's examples. */
export const NO_GROUP_EXAMPLES = [
  <Example key="no-call-site" title="No call site" note="Select multiple on an Instance with no call site, under its Identity, as the Inspector draws it.">
    <Card variant="divided">
      <Identity identity={UNREACHED} words={WORDS.inspector}>
        <NoGroup noGroup={NO_GROUP} onScope={(scope) => say(`scope ${scope}`)} />
      </Identity>
    </Card>
    <Said />
  </Example>,
];
