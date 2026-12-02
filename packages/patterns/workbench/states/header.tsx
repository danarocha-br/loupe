import { Card } from "@loupe/ui";
import { Frame, States } from "@loupe/ui/workbench";
import { useState } from "react";
import { type HeaderView, Identity, PanelHeader, type PanelHeaderProps, type SelectMode, StatusStrip } from "../../src/index.js";
import { GONE, HEADER_INSTANCE, HEADER_INSTANCE_LONG, HEADER_PAGE, HEADER_PAGE_LONG, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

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

/** PanelHeader and its StatusStrip: the page's capsule and an Instance's, the tools checked and armed, Hide marks, Float panel, the strip's words. */
export function HeaderStates() {
  const { say, Said } = useSaid();
  const [mode, setMode] = useState<SelectMode>("one");
  const [armed, setArmed] = useState(false);
  const [marksHidden, setMarksHidden] = useState(false);
  const [floating, setFloating] = useState(false);
  // What the strip says, as panel-view's `stripParts` picks it: picking first, then the marks hidden.
  const strip = armed ? WORDS.header.strip.pick[mode] : marksHidden ? WORDS.header.strip.marksHidden : null;
  return (
    <States>
      <Frame title="PanelHeader and StatusStrip: pick a tool, press it again to arm it, hide the marks, float the panel">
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
        <StatusStrip parts={strip} />
      </Frame>
      <Frame title="The page's capsule: Loupe's mark, the page, its route; Select one checked">
        <Still view={HEADER_PAGE} />
      </Frame>
      <Frame title="An Instance: Back, its component's capsule in its hue">
        <Still view={HEADER_INSTANCE} />
      </Frame>
      <Frame title="Gone: the same header over Not on the page now, the capsule keeping its hue">
        <Still view={HEADER_INSTANCE} />
        <Card look="divided">
          <Identity identity={GONE} words={WORDS.inspector} />
        </Card>
      </Frame>
      <Frame title="Select multiple checked">
        <Still view={HEADER_PAGE} mode="many" />
      </Frame>
      <Frame title="Select one armed, picking on the page, with the strip">
        <Still view={HEADER_PAGE} armed />
        <StatusStrip parts={WORDS.header.strip.pick.one} />
      </Frame>
      <Frame title="Hide marks on, with the strip">
        <Still view={HEADER_INSTANCE} mode="many" marksHidden />
        <StatusStrip parts={WORDS.header.strip.marksHidden} />
      </Frame>
      <Frame title="Float panel pressed: the panel floats over the page">
        <Still view={HEADER_PAGE} dock={{ floating: true }} />
      </Frame>
      <Frame title="A long page at 288, in a window too narrow to dock, so no Float panel: the route cut short first, then the name" width={288}>
        <Still view={HEADER_PAGE_LONG} dock={null} />
      </Frame>
      <Frame title="A long component at 344, cut short, its full name in the tooltip">
        <Still view={HEADER_INSTANCE_LONG} />
      </Frame>
      <Frame title="The strip with a key: a dialog of the app's under the panel">
        <Still view={HEADER_INSTANCE} mode="many" />
        <StatusStrip parts={WORDS.header.strip.covered} />
      </Frame>
      <Said />
    </States>
  );
}
