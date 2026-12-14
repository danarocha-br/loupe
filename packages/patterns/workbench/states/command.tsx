import { Example } from "@loupe/ui/workbench";
import { CommandLine } from "../../src/index.js";
import { COMMAND, SECRET_LINE, WORDS } from "../../src/samples.js";
import { Said, say, sayCopy } from "./said.js";

/** A copy the clipboard refuses. */
const refused = () => {
  say("copy refused");
  return Promise.reject(new Error("refused"));
};

/** CommandLine's examples. */
export const COMMAND_EXAMPLES = [
  <Example key="with-a-prompt" title="With a prompt" note="A command, its prompt before it.">
    <CommandLine text={COMMAND} words={WORDS.command} onCopy={sayCopy} />
    <Said />
  </Example>,
  <Example key="without-a-prompt" title="Without a prompt" note="A line that copies part of what it shows.">
    <CommandLine text={SECRET_LINE.text} copy={SECRET_LINE.copy} prompt={false} words={WORDS.command} onCopy={sayCopy} />
    <Said />
  </Example>,
  <Example key="copy-refused" title="Copy refused" note="The clipboard refuses the copy. Press Copy to see it.">
    <CommandLine text={COMMAND} words={WORDS.command} onCopy={refused} />
    <Said />
  </Example>,
];
