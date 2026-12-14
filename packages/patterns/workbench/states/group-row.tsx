import { Example } from "@loupe/ui/workbench";
import { useState } from "react";
import { type GroupItem, GroupRow } from "../../src/index.js";
import { BUTTON_GROUP, MENU_ITEM_GROUP, NOT_GENERATED_GROUP, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** A group's row in the list card, its callbacks said. */
function Row({ group, lit, onPoint = () => {} }: { group: GroupItem; lit: boolean; onPoint?(group: GroupItem | null): void }) {
  return <GroupRow group={group} lit={lit} words={WORDS.inspector} onPoint={onPoint} onSite={(site) => say(`select ${site.label}`)} onInstance={(id) => say(`select ${id}`)} onHover={() => {}} />;
}

/** Two rows that light as they are pointed at. */
function Rows() {
  const [lit, setLit] = useState<string | null>(null);
  return (
    <ul className="wb-list wb-rows">
      {[BUTTON_GROUP, MENU_ITEM_GROUP].map((group) => (
        <Row key={group.component} group={group} lit={lit === group.component} onPoint={(pointed) => setLit(pointed?.component ?? null)} />
      ))}
    </ul>
  );
}

/** GroupRow's examples: a component's row, closed and opened to its call sites, lit, and its notes. */
export const GROUP_ROW_EXAMPLES = [
  <Example key="rows" title="Rows" note="A row per component. Point at one to light it, open one for its call sites.">
    <Rows />
    <Said />
  </Example>,
  <Example key="lit" title="Lit" note="As when its blocks on the page map are pointed at.">
    <ul className="wb-list wb-rows">
      <Row group={MENU_ITEM_GROUP} lit />
    </ul>
    <Said />
  </Example>,
  <Example key="notes" title="Notes" note="Never generated, its source changed since: the notes say both, the command in its tooltip.">
    <ul className="wb-list wb-rows">
      <Row group={NOT_GENERATED_GROUP} lit={false} />
    </ul>
    <Said />
  </Example>,
];
