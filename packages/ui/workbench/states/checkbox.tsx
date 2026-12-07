import { useState } from "react";
import { Checkbox, type CheckboxChecked } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** One checkbox the frame keeps, starting in the state the frame names: a click or Space ticks it. */
function Kept({ initial, children }: { initial: CheckboxChecked; children: string }) {
  const [checked, setChecked] = useState<CheckboxChecked>(initial);
  return (
    <Checkbox checked={checked} onCheckedChange={setChecked}>
      {children}
    </Checkbox>
  );
}

/** Checkbox's states, each drawn without a click: unchecked, checked, mixed, disabled off and on, and a label wrapping at 288. */
export function CheckboxStates() {
  return (
    <States>
      <Frame title="Unchecked: a click on the row or Space ticks it">
        <Kept initial={false}>Unchecked</Kept>
      </Frame>
      <Frame title="Checked">
        <Kept initial>Checked</Kept>
      </Frame>
      <Frame title="Mixed: some in, some out; a click ticks it">
        <Kept initial="mixed">Mixed</Kept>
      </Frame>
      <Frame title="Disabled, unchecked: only the box fades">
        <Checkbox checked={false} disabled onCheckedChange={() => {}}>
          Disabled, unchecked
        </Checkbox>
      </Frame>
      <Frame title="Disabled, checked">
        <Checkbox checked disabled onCheckedChange={() => {}}>
          Disabled, checked
        </Checkbox>
      </Frame>
      <Frame title="Its box at the end: the words fill the row up to it" width={288}>
        <Checkbox checked onCheckedChange={() => {}} boxAt="end">
          member-row-menu.tsx:37
        </Checkbox>
      </Frame>
      <Frame title="At 288: the words wrap, the box stays on the first line" width={288}>
        <Kept initial>A label long enough to wrap onto a second line beside its box, which stays with the first</Kept>
      </Frame>
    </States>
  );
}
