import { Kbd } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** Kbd in running text: one look for every key, Esc and Alt alike, in the strip's salmon as the Toolbar draws it. */
export function KbdStates() {
  return (
    <States>
      <Frame title="A key in running text">
        <p className="wb-status">
          Press <Kbd>Esc</Kbd> to close the menu
        </p>
        <p className="wb-status">
          Hold <Kbd>Alt</Kbd> to see under the panel
        </p>
      </Frame>
    </States>
  );
}
