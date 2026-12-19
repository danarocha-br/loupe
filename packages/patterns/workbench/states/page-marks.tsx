import { Example } from "@loupe/ui/workbench";
import { ChangeOutline, PageOutline, PickSize, PickTag } from "../../src/index.js";
import { CHANGE_OUTLINE, HOVER_OUTLINE, OUTLINES, PICK_OUTLINE, PICK_SIZE, PICK_TAG } from "../../src/samples.js";

/** The page's marks' examples, in a stage that stands in for the app's page. */
export const PAGE_MARKS_EXAMPLES = [
  <Example key="selection" title="Selection" note="Solid with corner marks and tagged with its name and size, two it reaches dashed with corners, one left out (dotted).">
    <div className="wb-stage wb-stage-page">
      {OUTLINES.map(({ key, ...outline }) => (
        <PageOutline key={key} {...outline} box={{ ...outline.box, left: 180 }} />
      ))}
    </div>
  </Example>,
  <Example key="picking" title="Picking and changes" note="Picking, with its tag and its size, and a row pointed at, both a thin line; a change's outline, in ink; the selection's tag below and ending at its end.">
    <div className="wb-stage wb-stage-page">
      <PageOutline {...PICK_OUTLINE} box={{ ...PICK_OUTLINE.box, top: 44 }} />
      <PageOutline {...HOVER_OUTLINE} box={{ ...HOVER_OUTLINE.box, left: 110, top: 150 }} />
      <PickTag {...PICK_TAG} place={{ top: 20, left: 24 }} />
      <PickSize {...PICK_SIZE} place={{ top: 86, left: 40 }} />
      <ChangeOutline {...CHANGE_OUTLINE} box={{ ...CHANGE_OUTLINE.box, top: 120 }} quiet={false} />
      <PageOutline kind="ring" box={{ top: 6, left: 200, width: 38, height: 38 }} quiet={false} tag={{ name: "Button", size: "32 × 32", below: true, end: false }} />
      <PageOutline kind="ring" box={{ top: 190, left: 290, width: 38, height: 38 }} quiet={false} tag={{ name: "Button", size: "32 × 32", below: false, end: true }} />
    </div>
  </Example>,
];
