import { Card } from "@loupe/ui";
import { Example } from "@loupe/ui/workbench";
import { InstanceNote, Notice } from "../../src/index.js";
import { FORMAT_NOTICE, MISSING_NOTICE, NOT_GENERATED_NOTICE, NOTE, NOTE_SERVER, NOTE_SPREADS, OVERRIDES_OFF_NOTICE, STALE_NOTICE, WORDS } from "../../src/samples.js";
import { Said, say, sayCopy } from "./said.js";

/** A copy the clipboard refuses. */
const refused = () => {
  say("copy refused");
  return Promise.reject(new Error("refused"));
};

/** Notice's examples: amber and red, with rows and its command, and the InstanceNote, one per glyph. */
export const NOTICE_EXAMPLES = [
  <Example key="amber" title="Amber" note="With rows and the command. The second's copy is refused.">
    <Notice notice={STALE_NOTICE} words={WORDS.command} onCopy={sayCopy} />
    <Notice notice={NOT_GENERATED_NOTICE} words={WORDS.command} onCopy={refused} />
    <Said />
  </Example>,
  <Example key="red" title="Red" note="With a command and without.">
    <Notice notice={MISSING_NOTICE} words={WORDS.command} onCopy={sayCopy} />
    <Notice notice={FORMAT_NOTICE} words={WORDS.command} onCopy={sayCopy} />
    <Notice notice={OVERRIDES_OFF_NOTICE} words={WORDS.command} onCopy={sayCopy} />
    <Said />
  </Example>,
  <Example key="instance-note" title="Instance note" note="Why nothing on an Instance can change, in the Inspector's card: its own glyph, the server's, and the warning where a reason has none.">
    <Card variant="divided">
      <InstanceNote note={NOTE} />
    </Card>
    <Card variant="divided">
      <InstanceNote note={NOTE_SERVER} />
    </Card>
    <Card variant="divided">
      <InstanceNote note={NOTE_SPREADS} />
    </Card>
  </Example>,
];
