import { useState } from "react";
import { Switch } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** One switch the frame keeps, starting in the state the frame names: a click, Space or Enter turns it, unless it is disabled. */
function Kept({ initial, label, disabled }: { initial: boolean; label: string; disabled?: boolean }) {
  const [checked, setChecked] = useState(initial);
  return (
    <label className="wb-switch-row">
      <span>{label}</span>
      <Switch label={label} checked={checked} disabled={disabled} onCheckedChange={setChecked} />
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
        <Kept initial={false} label="disabled, off" disabled />
      </Frame>
      <Frame title="Disabled, on">
        <Kept initial label="disabled, on" disabled />
      </Frame>
    </States>
  );
}
