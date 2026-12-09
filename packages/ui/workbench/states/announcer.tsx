import { type ReactNode, useState } from "react";
import { type Announce, Button, useAnnounce } from "../../src/index.js";
import { Example, Variant, Variants } from "../shell/doc.js";

// The notes under a control are for the eye: the control says its own state (checked,
// pressed), and nothing in a frame is a live region of its own. What a screen reader is
// told goes through the surface's announcer, tried here.

/**
 * The surface's `announce`, handed to what it draws, with a note under it of how often it was
 * said and how, for a reader without a screen reader.
 */
function WithAnnounce({ children }: { children(announce: Announce): ReactNode }) {
  const announce = useAnnounce();
  const [said, setSaid] = useState<{ times: number; politeness: string }>();
  const say: Announce = (text, options) => {
    announce(text, options);
    setSaid((now) => ({ times: (now?.times ?? 0) + 1, politeness: options?.politeness ?? "polite" }));
  };
  return (
    <div className="wb-row">
      {children(say)}
      <p className="wb-note">{said ? `Said ${said.times === 1 ? "once" : `${said.times} times`}, ${said.politeness}` : "Not said yet"}</p>
    </div>
  );
}

/** The Announcer's example: each politeness, a button that speaks, since the Announcer draws nothing. */
export const ANNOUNCER_EXAMPLES = [
  <Example
    key="politeness"
    title="Politeness"
    note="The default is `polite`: it waits until the screen reader has finished, for a result or a change of state. `assertive` interrupts, only when what the person asked for failed and they have to do something else. Pressed twice, the same words are read twice."
  >
    <Variants>
      <Variant label="announce(copied)">
        <WithAnnounce>{(announce) => <Button onClick={() => announce("Copied “Calmer rows”. Paste it into your coding agent.")}>Announce a copy</Button>}</WithAnnounce>
      </Variant>
      <Variant label="announce(reset)">
        <WithAnnounce>{(announce) => <Button onClick={() => announce("Reset 2 Overrides")}>Announce a reset</Button>}</WithAnnounce>
      </Variant>
      <Variant label={'announce(refused, { politeness: "assertive" })'}>
        <WithAnnounce>
          {(announce) => (
            <Button onClick={() => announce("Couldn’t reach the clipboard. Select the command and copy it.", { politeness: "assertive" })}>Announce a refusal</Button>
          )}
        </WithAnnounce>
      </Variant>
    </Variants>
  </Example>,
];
