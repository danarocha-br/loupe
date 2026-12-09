import { Badge } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

const NUMBERS = [1, 3, 12, 128];

/** The name a row gives a change's badge. */
const changeLabel = (n: number) => `Change ${n}`;

/** A Badge whose number, name and look the reader presses. Its name follows its number unless pressed. */
export const BADGE_PLAYGROUND = playground<{ n: number; label: string; disabled: boolean }>({
  name: "Badge",
  controls: [
    { prop: "n", values: NUMBERS, default: 1, required: true },
    { prop: "label", values: NUMBERS.map(changeLabel), default: ({ n }) => changeLabel(n ?? 1), required: true },
    { prop: "disabled", values: [false, true], default: false },
  ],
  render: ({ n, label, disabled }) => <Badge n={n} label={label} disabled={disabled} />,
  children: () => "",
});

/** Badge's examples, each beside the words a row would give it. */
export const BADGE_EXAMPLES = [
  <Example key="numbered" title="Numbered" note="No default: `n` and `label` are required together, the number and the name a screen reader reads, an image named “Change 1”. Two digits fit on the slab; `title` says more on hover.">
    <Variants>
      <Variant label={'n={1} label="Change 1"'}>
        <span className="wb-mark">
          <Badge n={1} label="Change 1" title="Change 1 in the Proposal" /> Button variant
        </span>
      </Variant>
      <Variant label={'n={2} label="Change 2"'}>
        <span className="wb-mark">
          <Badge n={2} label="Change 2" title="Change 2 in the Proposal" /> Button variant
        </span>
      </Variant>
      <Variant label={'n={12} label="Change 12"'}>
        <span className="wb-mark">
          <Badge n={12} label="Change 12" title="Change 12 in the Proposal" /> Button variant
        </span>
      </Variant>
    </Variants>
  </Example>,
  <Example key="disabled" title="Disabled" note="Not by default. `disabled` draws it hollow, for a number whose thing isn't on the page now: a look, not a state, so the words beside it say why.">
    <Variants>
      <Variant label="disabled">
        <span className="wb-mark">
          <Badge n={3} label="Change 3" disabled /> Not mounted
        </span>
      </Variant>
    </Variants>
  </Example>,
];
