import { Frame, States } from "@loupe/ui/workbench";
import { useState } from "react";
import { PageMap } from "../../src/index.js";
import { MAP_BOXES, MAP_GROUPS, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/** The sample with its third Button moved into the card, as a part sits in its wrapper. */
const NESTED_BOXES = new Map([...MAP_BOXES, ["btn-3", { left: 20, top: 110, width: 120, height: 60 }]]);

/** PageMap: the page's Instances as blocks, unlit until pointed at; point at one to light its component in its hue. */
export function PageMapStates() {
  const { say, Said } = useSaid();
  const [lit, setLit] = useState<string | null>(null);
  return (
    <States>
      <Frame title="PageMap: point at a block to light its component, the rest stay unlit">
        <PageMap groups={MAP_GROUPS} boxes={MAP_BOXES} lit={lit} words={WORDS.list} onPoint={(group) => setLit(group?.component ?? null)} onSelect={(id) => say(`select ${id}`)} />
      </Frame>
      <Frame title="PageMap: one component lit, as when its row is pointed at; a block inside it draws its ring alone">
        <PageMap groups={MAP_GROUPS} boxes={NESTED_BOXES} lit={MAP_GROUPS[1]?.component ?? null} words={WORDS.list} onPoint={() => {}} onSelect={(id) => say(`select ${id}`)} />
      </Frame>
      <Said />
    </States>
  );
}
