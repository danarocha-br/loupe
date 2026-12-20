import { Example } from "@loupe/ui/workbench";
import { useState } from "react";
import { PageMap } from "../../src/index.js";
import { MAP_BOXES, MAP_GROUPS, PAGE_BOXES, PAGE_GROUPS, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** The sample with its card moved into the third Button, which it nearly fills. */
const NESTED_BOXES = new Map([...MAP_BOXES, ["btn-3", { left: 0, top: 40, width: 200, height: 150 }], ["card-1", { left: 12, top: 52, width: 176, height: 126 }]]);

/** A PageMap that lights what is pointed at. */
function Pointed() {
  const [lit, setLit] = useState<string | null>(null);
  return <PageMap groups={PAGE_GROUPS} boxes={PAGE_BOXES} lit={lit} words={WORDS.list} onPoint={(group) => setLit(group?.component ?? null)} onSelect={(id) => say(`select ${id}`)} />;
}

/** PageMap's examples: the page's Instances as blocks, unlit until pointed at. */
export const PAGE_MAP_EXAMPLES = [
  <Example key="point-to-light" title="Point to light" note="Point at a block to light its component in its hue; the rest stay unlit: small parts dark, what holds them soft.">
    <Pointed />
    <Said />
  </Example>,
  <Example key="one-lit" title="One lit" note="As when its row is pointed at. A block inside it lets its hue show.">
    <PageMap groups={MAP_GROUPS} boxes={NESTED_BOXES} lit={MAP_GROUPS[0]?.component ?? null} words={WORDS.list} onPoint={() => {}} onSelect={(id) => say(`select ${id}`)} />
    <Said />
  </Example>,
];
