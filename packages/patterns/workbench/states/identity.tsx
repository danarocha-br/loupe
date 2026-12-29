import { Button, Card } from "@loupe/ui";
import { Example } from "@loupe/ui/workbench";
import { Identity } from "../../src/index.js";
import { GONE, IDENTITY, IDENTITY_LONG, NOT_GENERATED, TO_READ_PROPS, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** An Instance with nothing around it: no change numbers, tags, chips or Inside. */
const UNREACHED = { ...IDENTITY, keys: [], tags: [], chips: [], crumbs: [] };

/** Identity's examples, a state each: the Inspector's head as it usually stands, then with long names, nothing reaching it, not generated yet, and gone. */
export const IDENTITY_EXAMPLES = [
  <Example key="default" title="Default" note="Where it is written, its change numbers, its tags and chips, and what it is inside.">
    <Card variant="divided">
      <Identity identity={IDENTITY} words={WORDS.inspector} onCrumb={(id) => say(`select ${id}`)} />
    </Card>
    <Said />
  </Example>,
  <Example key="long-names" title="Long names" note="At 288: a long headline, its change numbers wrapping with it, and Inside's elbows stretching with the names that wrap." width={288}>
    <Card variant="divided">
      <Identity identity={IDENTITY_LONG} words={WORDS.inspector} onCrumb={(id) => say(`select ${id}`)} />
    </Card>
    <Said />
  </Example>,
  <Example key="nothing-reaches-it" title="Nothing reaches it" note="No change numbers, tags, chips or Inside: where it is written and the headline.">
    <Card variant="divided">
      <Identity identity={UNREACHED} words={WORDS.inspector} />
    </Card>
  </Example>,
  <Example key="not-generated" title="Not generated yet" note="The verdict says so, over the command that generates it.">
    <Card variant="divided">
      <Identity identity={{ ...UNREACHED, status: NOT_GENERATED, notGenerated: { tag: NOT_GENERATED, command: "npx loupe generate", toReadProps: TO_READ_PROPS } }} words={WORDS.inspector} />
    </Card>
  </Example>,
  <Example key="not-on-the-page" title="Not on the page" note="The Instance is gone: what was held for it, and its reset.">
    <Card variant="divided">
      <Identity identity={GONE} words={WORDS.inspector} actions={<Button onClick={() => say("reset this Instance")}>Reset this Instance</Button>} />
    </Card>
    <Said />
  </Example>,
];
