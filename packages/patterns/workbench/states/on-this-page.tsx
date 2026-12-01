import { Frame, States } from "@loupe/ui/workbench";
import { useLayoutEffect, useRef, useState } from "react";
import { type GroupItem, GroupRow, type MapPlace, OnThisPage, PageMap, StartCard } from "../../src/index.js";
import { LIST_BOXES, LIST_GROUPS, LIST_SUMMARY, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/**
 * OnThisPage in a stage that stands in for the sheet's middle (`.wb-stage-middle`, the anchor
 * the map takes its place from), under the start's tiles, as the list draws it. `map` is passed
 * as the view would decide it; `scrolled` scrolls the stage to its end first, so a row lies
 * under the top. Point at a row or a block to light the other.
 */
function Stage({ map, scrolled = false }: { map: MapPlace; scrolled?: boolean }) {
  const { say, Said } = useSaid();
  const [lit, setLit] = useState<string | null>(null);
  const point = (group: GroupItem | null) => setLit(group?.component ?? null);
  const middle = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (scrolled && middle.current) middle.current.scrollTop = middle.current.scrollHeight;
  }, [scrolled]);
  return (
    <>
      <div className="wb-stage wb-stage-list">
        <div className="wb-middle" ref={middle}>
          <StartCard words={WORDS.list} mode="one" armed={false} onTool={(tool) => say(`tool ${tool}`)} />
          <OnThisPage
            words={WORDS.list}
            summary={LIST_SUMMARY}
            map={map}
            pageMap={<PageMap groups={LIST_GROUPS} boxes={LIST_BOXES} lit={lit} words={WORDS.list} onPoint={point} onSelect={(id) => say(`select ${id}`)} />}
          >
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
        </div>
      </div>
      <Said />
    </>
  );
}

/** OnThisPage: the map hidden, as the list opens; over the middle's top while a row is pointed at; over its bottom when the row lies under the top. */
export function OnThisPageStates() {
  return (
    <States>
      <Frame title="OnThisPage: the map hidden, nothing pointed at">
        <Stage map="hidden" />
      </Frame>
      <Frame title="OnThisPage: the map over the top, a row pointed at">
        <Stage map="top" />
      </Frame>
      <Frame title="OnThisPage: the map over the bottom, scrolled, the row under the top">
        <Stage map="bottom" scrolled />
      </Frame>
    </States>
  );
}
