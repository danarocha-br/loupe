import { Example } from "@loupe/ui/workbench";
import { LauncherPill } from "../../src/launcher/launcher.js";
import { PILL_IN_STAGE, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** The stage `PILL_IN_STAGE` places the pill in: a 320px window. */
const STAGE_WIDTH = 320;

/** The pill in its stage, a press said. */
function Pill({ place }: { place: (typeof PILL_IN_STAGE)[keyof typeof PILL_IN_STAGE] }) {
  return (
    <div className="wb-stage">
      <LauncherPill {...place} words={{ label: WORDS.launcher.label, title: WORDS.launcher.title("⌘."), keys: WORDS.launcher.keys }} onClick={() => say("open")} />
    </div>
  );
}

/**
 * LauncherPill's examples: the collapsed Toolbar, in a stage that stands in for the window. Its
 * drag and docking are the view's. Each frame is the stage's 320, the width its samples are placed in.
 */
export const LAUNCHER_EXAMPLES = [
  <Example key="docked" title="Docked" note="On the left side, parked: the neck has let go." width={STAGE_WIDTH}>
    <Pill place={PILL_IN_STAGE.docked} />
    <Said />
  </Example>,
  <Example key="near-a-side" title="Near a side" note="Held 4px off the left side: the neck fills in." width={STAGE_WIDTH}>
    <Pill place={PILL_IN_STAGE.neck} />
    <Said />
  </Example>,
  <Example key="free" title="Free" note="Away from every side. Point at it." width={STAGE_WIDTH}>
    <Pill place={PILL_IN_STAGE.free} />
    <Said />
  </Example>,
];
