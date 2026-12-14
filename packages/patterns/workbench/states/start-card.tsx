import { Example } from "@loupe/ui/workbench";
import { useState } from "react";
import { type SelectMode, StartCard } from "../../src/index.js";
import { WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** A StartCard that keeps what is pressed, as the list does. */
function Picking() {
  const [mode, setMode] = useState<SelectMode>("one");
  const [armed, setArmed] = useState(false);
  return (
    <StartCard
      words={WORDS.list}
      mode={mode}
      armed={armed}
      onTool={(next) => {
        setArmed(next === mode ? !armed : true);
        setMode(next);
        say(`tool ${next}`);
      }}
    />
  );
}

/** StartCard's examples: the list's start, the two tiles alone. */
export const START_CARD_EXAMPLES = [
  <Example key="mode-checked" title="Mode checked" note="The list's start, its mode checked. Press a tile again to arm it.">
    <Picking />
    <Said />
  </Example>,
  <Example key="armed" title="Armed" note="As when Select multiple is picking.">
    <StartCard words={WORDS.list} mode="many" armed onTool={(next) => say(`tool ${next}`)} />
    <Said />
  </Example>,
];
