import { useState } from "react";
import { Switch } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** One switch the frame keeps, starting in the state the frame names: a click, Space or Enter turns it. */
function Kept({ initial, label }: { initial: boolean; label: string }) {
  const [checked, setChecked] = useState(initial);
  return (
    <label className="wb-switch-row">
      <span>{label}</span>
      <Switch label={label} checked={checked} onCheckedChange={setChecked} />
    </label>
  );
}

/** Switch's states, each drawn without a click: off, on, and disabled off and on. */
export function SwitchStates() {
  return (
    <States>
      <Frame title="Off: Space or Enter turns it; the thumb slides with its corners">
        <Kept initial={false} label="off" />
      </Frame>
      <Frame title="On">
        <Kept initial label="on" />
      </Frame>
      <Frame title="Disabled, off">
        <label className="wb-switch-row">
          <span>disabled, off</span>
          <Switch label="disabled, off" checked={false} disabled onCheckedChange={() => {}} />
        </label>
      </Frame>
      <Frame title="Disabled, on">
        <label className="wb-switch-row">
          <span>disabled, on</span>
          <Switch label="disabled, on" checked disabled onCheckedChange={() => {}} />
        </label>
      </Frame>
    </States>
  );
}
