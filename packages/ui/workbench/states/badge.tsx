import { Badge } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** Badge numbered with one and two digits, and disabled: one frame each, beside the words a row would give it. */
export function BadgeStates() {
  return (
    <States>
      {[1, 2, 12].map((n) => (
        <Frame key={n} title={`Numbered ${n} (an image named “Change ${n}”)`}>
          <span className="wb-mark">
            <Badge n={n} label={`Change ${n}`} title={`Change ${n} in the Proposal`} /> Button variant
          </span>
        </Frame>
      ))}
      <Frame title="Disabled: what it numbers isn’t on the page now">
        <span className="wb-mark">
          <Badge n={3} label="Change 3" disabled /> Not mounted
        </span>
      </Frame>
    </States>
  );
}
