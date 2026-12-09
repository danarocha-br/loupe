import { Checkbox, type CheckboxChecked } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

type PlaygroundProps = { checked: CheckboxChecked; boxAt: "start" | "end"; disabled: boolean };

/** A Checkbox the reader ticks, its box at either end, enabled or not. Each default is Checkbox's own, so the code line is what a caller writes. */
export const CHECKBOX_PLAYGROUND = playground<PlaygroundProps>({
  name: "Checkbox",
  controls: [
    { prop: "checked", values: [false, true, "mixed"], default: false, required: true },
    { prop: "boxAt", values: ["start", "end"], default: "start" },
    { prop: "disabled", values: [false, true], default: false },
  ],
  // Ticked on the stage, it writes `checked` as the inspector does, so both stay one.
  render: ({ checked, boxAt, disabled }, set) => (
    // As wide as a row of the list, so the words fill it up to a box at the end.
    <div style={{ width: 288, maxWidth: "100%" }}>
      <Checkbox checked={checked} boxAt={boxAt} disabled={disabled} onCheckedChange={(next) => set("checked", next)}>
        member-row-menu.tsx:37
      </Checkbox>
    </div>
  ),
  children: () => "member-row-menu.tsx:37",
});

/** Checkbox's examples: unticked, ticked and mixed, disabled, the box at the end, and words that wrap. */
export const CHECKBOX_EXAMPLES = [
  <Example key="checked" title="Checked" note="The caller keeps `checked`: nothing ticks until it passes the new value. A click on the row or Space asks for `true` from unticked or mixed, `false` from ticked; only the caller sets `mixed`, some in and some out.">
    <Variants>
      <Variant label="checked={false}">
        <Checkbox checked={false} onCheckedChange={() => {}}>
          Unchecked
        </Checkbox>
      </Variant>
      <Variant label="checked">
        <Checkbox checked onCheckedChange={() => {}}>
          Checked
        </Checkbox>
      </Variant>
      <Variant label={'checked="mixed"'}>
        <Checkbox checked="mixed" onCheckedChange={() => {}}>
          Mixed
        </Checkbox>
      </Variant>
    </Variants>
  </Example>,
  <Example key="disabled" title="Disabled" note="Not by default. `disabled` fades the box alone, out of the tab order; the words stay as they are.">
    <Variants>
      <Variant label="disabled checked={false}">
        <Checkbox checked={false} disabled onCheckedChange={() => {}}>
          Disabled, unchecked
        </Checkbox>
      </Variant>
      <Variant label="disabled checked">
        <Checkbox checked disabled onCheckedChange={() => {}}>
          Disabled, checked
        </Checkbox>
      </Variant>
    </Variants>
  </Example>,
  <Example key="box-at" title="Box at" width={288} note={'The box is at the start by default. `boxAt="end"` puts it at the row\'s end, the words filling the row up to it: a call site\'s box at All on page.'}>
    <Checkbox checked onCheckedChange={() => {}}>
      member-row-menu.tsx:37
    </Checkbox>
    <Checkbox checked onCheckedChange={() => {}} boxAt="end">
      member-row-menu.tsx:37
    </Checkbox>
  </Example>,
  <Example key="wrapping" title="Wrapping" width={288} note="The words wrap beside the box, and the box stays on their first line.">
    <Checkbox checked onCheckedChange={() => {}}>
      A label long enough to wrap onto a second line beside its box, which stays with the first
    </Checkbox>
  </Example>,
];
