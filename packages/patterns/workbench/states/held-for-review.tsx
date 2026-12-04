import { Frame, States } from "@loupe/ui/workbench";
import { HeldForReview } from "../../src/index.js";
import { HELD, HELD_META, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/** HeldForReview: records that apply to nothing on this page: one held for changed code, to keep or discard, and one that matches two Instances, to discard. */
export function HeldForReviewStates() {
  const { say, Said } = useSaid();
  return (
    <States>
      <Frame title="HeldForReview">
        <HeldForReview
          items={HELD}
          meta={HELD_META}
          words={WORDS.list}
          onKeep={(target) => say(`keep ${JSON.stringify(target)}`)}
          onDiscard={(target) => say(`discard ${JSON.stringify(target)}`)}
        />
      </Frame>
      <Said />
    </States>
  );
}
