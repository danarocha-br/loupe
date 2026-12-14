import { Example } from "@loupe/ui/workbench";
import { HeldForReview } from "../../src/index.js";
import { HELD, HELD_META, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** HeldForReview's examples: records that apply to nothing on this page. */
export const HELD_FOR_REVIEW_EXAMPLES = [
  <Example key="two-records" title="Two records" note="One held for changed code, to keep or discard, and one that matches two Instances, to discard.">
    <HeldForReview items={HELD} meta={HELD_META} words={WORDS.list} onKeep={(target) => say(`keep ${JSON.stringify(target)}`)} onDiscard={(target) => say(`discard ${JSON.stringify(target)}`)} />
    <Said />
  </Example>,
];
