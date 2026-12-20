import { Example } from "@loupe/ui/workbench";
import { useState } from "react";
import { ChangeList, type GroupItem, GroupRow, OnThisPage, PageMap, StartCard } from "../../src/index.js";
import { CHANGES, LIST_BOXES, LIST_GROUPS, LIST_SUMMARY, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/**
 * The sheet's middle at its top (`.wb-middle-top`), as the list draws it: the start's tiles, the
 * page map in the list's flow under them, the card, then the changes. `lit` is the component
 * pointed at as it opens.
 */
function List({ lit: first = null }: { lit?: string | null }) {
  const [lit, setLit] = useState<string | null>(first);
  const point = (group: GroupItem | null) => setLit(group?.component ?? null);
  return (
    <div className="wb-middle-top">
      <StartCard words={WORDS.list} mode="one" armed={false} onTool={(tool) => say(`tool ${tool}`)} />
      <PageMap groups={LIST_GROUPS} boxes={LIST_BOXES} lit={lit} words={WORDS.list} onPoint={point} onSelect={(id) => say(`select ${id}`)} />
      <OnThisPage words={WORDS.list} summary={LIST_SUMMARY}>
        {LIST_GROUPS.map((group) => (
          <GroupRow
            key={group.component}
            group={group}
            lit={lit === group.component}
            words={WORDS.inspector}
            onPoint={point}
            onSite={(site) => say(`select ${site.label}`)}
            onInstance={(id) => say(`select ${id}`)}
            onHover={() => {}}
          />
        ))}
      </OnThisPage>
      <ChangeList changes={CHANGES} words={WORDS.list} onSelect={(id) => say(`select ${id}`)} onHover={() => {}} />
    </div>
  );
}

/** What OnThisPage's card on the front page draws: its card alone, since each example draws the whole list, which starts with the start card. */
export function OnThisPagePreview() {
  return (
    <OnThisPage words={WORDS.list} summary={LIST_SUMMARY}>
      {LIST_GROUPS.map((group) => (
        <GroupRow key={group.component} group={group} lit={false} words={WORDS.inspector} onPoint={() => {}} onSite={() => {}} onInstance={() => {}} onHover={() => {}} />
      ))}
    </OnThisPage>
  );
}

/** OnThisPage's examples, under the page map, which is always shown in the list's flow. */
export const ON_THIS_PAGE_EXAMPLES = [
  <Example key="nothing-pointed-at" title="Nothing pointed at" note="Point at a row to light its blocks on the map, or at a block to light its row.">
    <List />
    <Said />
  </Example>,
  <Example key="a-row-pointed-at" title="A row pointed at" note="Its blocks are lit on the map.">
    <List lit={LIST_GROUPS[0]?.component ?? null} />
    <Said />
  </Example>,
];
