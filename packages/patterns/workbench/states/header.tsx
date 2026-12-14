import { Card } from "@loupe/ui";
import { Example } from "@loupe/ui/workbench";
import { useState } from "react";
import { type HeaderView, Identity, PanelHeader, type PanelHeaderProps, type SelectMode, StatusStrip } from "../../src/index.js";
import {
  GONE,
  HEADER_INSTANCE,
  HEADER_INSTANCE_LONG,
  HEADER_PAGE,
  HEADER_PAGE_LONG,
  STRIP_COVERED,
  STRIP_MARKS_HIDDEN,
  STRIP_PICK_MANY,
  STRIP_PICK_ONE,
  WORDS,
} from "../../src/samples.js";
import { Said, say } from "./said.js";

/** One header drawn as it stands, without a click: the workbench's recording sees the first render alone. */
function Still({ view, ...props }: { view: HeaderView } & Partial<Omit<PanelHeaderProps, "view" | "words">>) {
  return (
    <PanelHeader
      view={view}
      mode="one"
      armed={false}
      marksHidden={false}
      dock={{ floating: false }}
      words={WORDS.header}
      onTool={() => {}}
      onMarks={() => {}}
      onDock={() => {}}
      onBack={() => {}}
      onHide={() => {}}
      {...props}
    />
  );
}

/** A header whose tools do as they are pressed. */
function Live() {
  const [mode, setMode] = useState<SelectMode>("one");
  const [armed, setArmed] = useState(false);
  const [marksHidden, setMarksHidden] = useState(false);
  const [floating, setFloating] = useState(false);
  // What the strip says, as panel-view's `stripView` picks it: picking first, then the marks hidden.
  const strip = armed ? (mode === "one" ? STRIP_PICK_ONE : STRIP_PICK_MANY) : marksHidden ? STRIP_MARKS_HIDDEN : null;
  return (
    <>
      <PanelHeader
        view={HEADER_PAGE}
        mode={mode}
        armed={armed}
        marksHidden={marksHidden}
        dock={{ floating }}
        words={WORDS.header}
        onTool={(next) => {
          setArmed(next === mode ? !armed : true);
          setMode(next);
        }}
        onMarks={() => setMarksHidden(!marksHidden)}
        onDock={() => setFloating(!floating)}
        onBack={() => say("back")}
        onHide={() => say("hide")}
      />
      <StatusStrip view={strip} />
    </>
  );
}

/** PanelHeader's examples, with its StatusStrip: the page's capsule and an Instance's, the tools checked and armed, Hide marks, Float panel, the strip's words. */
export const HEADER_EXAMPLES = [
  <Example key="working" title="Working header" note="Pick a tool, press it again to arm it, hide the marks, float the panel.">
    <Live />
    <Said />
  </Example>,
  <Example key="page" title="Page" note="Loupe's mark, the page and its route, with Select one checked.">
    <Still view={HEADER_PAGE} />
  </Example>,
  <Example key="instance" title="Instance" note="Back, and its component's capsule in its hue.">
    <Still view={HEADER_INSTANCE} />
  </Example>,
  <Example key="gone" title="Gone" note="The same header over Not on the page now, the capsule keeping its hue.">
    <Still view={HEADER_INSTANCE} />
    <Card variant="divided">
      <Identity identity={GONE} words={WORDS.inspector} />
    </Card>
  </Example>,
  <Example key="select-multiple" title="Select multiple" note="Its tool checked.">
    <Still view={HEADER_PAGE} mode="many" />
  </Example>,
  <Example key="picking" title="Picking one" note="Select one armed: the strip's dot, its line, Esc cancels.">
    <Still view={HEADER_PAGE} armed />
    <StatusStrip view={STRIP_PICK_ONE} />
  </Example>,
  <Example key="picking-at-288" title="Picking many at 288" note="The strip's longer line wraps beside Esc cancels." width={288}>
    <Still view={HEADER_PAGE} mode="many" armed dock={null} />
    <StatusStrip view={STRIP_PICK_MANY} />
  </Example>,
  <Example key="marks-hidden" title="Marks hidden" note="The strip's struck eye, its line, and The selection stays under it.">
    <Still view={HEADER_INSTANCE} mode="many" marksHidden />
    <StatusStrip view={STRIP_MARKS_HIDDEN} />
  </Example>,
  <Example key="floating" title="Floating" note="Float panel pressed: the panel floats over the page.">
    <Still view={HEADER_PAGE} dock={{ floating: true }} />
  </Example>,
  <Example key="long-page" title="Long page at 288" note="In a window too narrow to dock, so no Float panel: the route is cut short first, then the name." width={288}>
    <Still view={HEADER_PAGE_LONG} dock={null} />
  </Example>,
  <Example key="long-component" title="Long component" note="Cut short, its full name in the tooltip.">
    <Still view={HEADER_INSTANCE_LONG} />
  </Example>,
  <Example key="dialog-under" title="Dialog under the panel" note="A dialog of the app's runs under it: the strip's windows, its line, hold Alt.">
    <Still view={HEADER_INSTANCE} mode="many" />
    <StatusStrip view={STRIP_COVERED} />
  </Example>,
];
