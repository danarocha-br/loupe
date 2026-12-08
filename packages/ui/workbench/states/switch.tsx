import { useState } from "react";
import { Switch } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

/** A Switch the reader turns, starting as the Playground's `checked` says: drawn again when that changes. */
function TurnableSwitch({ checked: initial, disabled }: { checked: boolean; disabled: boolean }) {
  const [checked, setChecked] = useState(initial);
  return <Switch label="open" checked={checked} disabled={disabled} onCheckedChange={setChecked} />;
}

/** A Switch the reader turns, on and off, enabled or not. */
export const SWITCH_PLAYGROUND = playground<{ checked: boolean; disabled: boolean }>({
  name: "Switch",
  controls: [
    { prop: "checked", values: [false, true], default: false, required: true },
    { prop: "disabled", values: [false, true], default: false },
  ],
  render: ({ checked, disabled }) => <TurnableSwitch key={String(checked)} checked={checked} disabled={disabled} />,
  children: () => "",
});

/** Switch's examples: off and on, and both disabled. */
export const SWITCH_EXAMPLES = [
  <Example key="checked" title="Checked" note="The caller keeps `checked`: nothing turns until it passes the new value, so the switch shows what the app shows. On, the track turns `chosen` and the thumb slides to the end.">
    <Variants>
      <Variant label="checked={false}">
        <Switch label="off" checked={false} onCheckedChange={() => {}} />
      </Variant>
      <Variant label="checked">
        <Switch label="on" checked onCheckedChange={() => {}} />
      </Variant>
    </Variants>
  </Example>,
  <Example key="disabled" title="Disabled" note="Not by default. `disabled` draws it at 45%, off or on.">
    <Variants>
      <Variant label="disabled checked={false}">
        <Switch label="disabled, off" checked={false} disabled onCheckedChange={() => {}} />
      </Variant>
      <Variant label="disabled checked">
        <Switch label="disabled, on" checked disabled onCheckedChange={() => {}} />
      </Variant>
    </Variants>
  </Example>,
];
