import { Example } from "@loupe/ui/workbench";
import { AppearsOnInteraction } from "../../src/index.js";
import { INTERACTION, WORDS } from "../../src/samples.js";

/** AppearsOnInteraction's examples. */
export const INTERACTION_EXAMPLES = [
  <Example key="not-on-screen-yet" title="Not on screen yet" note="The components the page draws only once it is used.">
    <AppearsOnInteraction components={INTERACTION} words={WORDS.list} />
  </Example>,
];
