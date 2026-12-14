import { Example } from "@loupe/ui/workbench";
import { ChangeList } from "../../src/index.js";
import { CHANGES, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** ChangeList's examples. */
export const CHANGE_LIST_EXAMPLES = [
  <Example key="two-changes" title="Two changes" note="The last one's Instance isn't mounted.">
    <ChangeList changes={CHANGES} words={WORDS.list} onSelect={(id) => say(`select ${id}`)} onHover={() => {}} />
    <Said />
  </Example>,
];
