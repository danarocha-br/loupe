import { Frame, States } from "@loupe/ui/workbench";
import { LauncherPill } from "../../src/launcher/launcher.js";
import { PILL_IN_STAGE, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/** The stage `PILL_IN_STAGE` places the pill in: a 320px window. */
const STAGE_WIDTH = 320;

/**
 * LauncherPill, the collapsed Toolbar, in a stage that stands in for the window: docked and
 * parked, held near a side as the neck fills in, and free. Its drag and docking are the view's.
 * Each frame is the stage's 320, the width its samples are placed in.
 */
export function LauncherStates() {
  const { say, Said } = useSaid();
  const words = { label: WORDS.launcher.label, title: WORDS.launcher.title("⌘."), keys: WORDS.launcher.keys };
  const open = () => say("open");
  return (
    <States>
      <Frame title="Docked on the left side, parked: the neck has let go" width={STAGE_WIDTH}>
        <div className="wb-stage">
          <LauncherPill {...PILL_IN_STAGE.docked} words={words} onClick={open} />
        </div>
      </Frame>
      <Frame title="Held 4px off the left side: the neck fills in" width={STAGE_WIDTH}>
        <div className="wb-stage">
          <LauncherPill {...PILL_IN_STAGE.neck} words={words} onClick={open} />
        </div>
      </Frame>
      <Frame title="Free, away from every side; point at it" width={STAGE_WIDTH}>
        <div className="wb-stage">
          <LauncherPill {...PILL_IN_STAGE.free} words={words} onClick={open} />
        </div>
      </Frame>
      <Said />
    </States>
  );
}
