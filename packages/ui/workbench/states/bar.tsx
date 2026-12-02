import { Bar, BarOk, Button, CheckIcon } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** Bar's states, each drawn without a click: the title alone, with a detail, with a round action, and with the `ok` badge as its lead. */
export function BarStates() {
  return (
    <States>
      <Frame title="Title alone">
        <Bar title="Reset 3 Overrides" />
      </Frame>
      <Frame title="With a detail: the title steps down to fit two lines in the 48">
        <Bar title="Copied “Button variant in MemberRowMenu”" detail="Paste it into your coding agent." />
      </Frame>
      <Frame title="With a round action: a tick lead (hidden from a screen reader) and Undo, which Tab reaches; the bar stays 48">
        <Bar
          lead={<CheckIcon size={16} />}
          title="Reset 3 Overrides"
          action={
            <Button round size="lg" onClick={() => {}}>
              Undo
            </Button>
          }
        />
      </Frame>
      <Frame title="The ok badge lead: something went right">
        <Bar lead={<BarOk />} title="Copied “Button variant in MemberRowMenu”" detail="Paste it into your coding agent." />
      </Frame>
    </States>
  );
}
