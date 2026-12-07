import { Frame, States } from "@loupe/ui/workbench";
import { useState } from "react";
import { ChangeList, type GroupItem, GroupRow, OnThisPage, PageMap, StartCard } from "../../src/index.js";
import { CHANGES, LIST_BOXES, LIST_GROUPS, LIST_SUMMARY, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/**
 * OnThisPage in the sheet's middle at its top (`.wb-middle-top`), as the list draws it: the start's
 * tiles, the page map in the list's flow under them, the card, then the changes. `lit` is the
 * component pointed at as the frame opens; point at a row or a block to light the other.
 */
function List({ lit: first = null }: { lit?: string | null }) {
  const { say, Said } = useSaid();
  const [lit, setLit] = useState<string | null>(first);
  const point = (group: GroupItem | null) => setLit(group?.component ?? null);
  return (
    <>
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
      <Said />
    </>
  );
}

/** OnThisPage under the page map, which is always shown in the list's flow: nothing pointed at, then a row pointed at, its blocks lit. */
export function OnThisPageStates() {
  return (
    <States>
      <Frame title="OnThisPage: under the page map, nothing pointed at">
        <List />
      </Frame>
      <Frame title="OnThisPage: a row pointed at, its blocks lit on the map">
        <List lit={LIST_GROUPS[0]?.component ?? null} />
      </Frame>
    </States>
  );
}
