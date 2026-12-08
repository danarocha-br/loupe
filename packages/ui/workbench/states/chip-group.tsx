import { type ReactNode, useState } from "react";
import { Chip, ChipGroup, lookAttributes } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";
import { Glyph } from "../shell/frame.js";

const noop = () => {};

/** Keeps a group's value as a caller would, starting at `initial`, and hands it to its children: the Code tab shows the group as its caller writes it. */
function KeptValue({ initial, children }: { initial: string | null; children(value: string | null, setValue: (value: string) => void): ReactNode }) {
  const [value, setValue] = useState(initial);
  return children(value, setValue);
}

/** What a chip's marks mean, said by its `description`, since a mark is only seen. */
function describe({ appValue, isDefault, mixed }: ChipMarks): string | undefined {
  const said = [appValue && "the app’s value", isDefault && "the design system’s default", mixed && "on some"].filter(Boolean);
  return said.length > 0 ? said.join("; ") : undefined;
}

type ChipMarks = { appValue: boolean; isDefault: boolean; mixed: boolean };

/** A Chip whose marks the reader presses, beside a plain one, so choosing either shows it chosen and not. Each default is Chip's own, so the code line is what a caller writes. */
export const CHIP_GROUP_PLAYGROUND = playground<ChipMarks>({
  name: "Chip",
  controls: [
    { prop: "appValue", values: [false, true], default: false },
    { prop: "isDefault", values: [false, true], default: false },
    { prop: "mixed", values: [false, true], default: false },
  ],
  render: (marks) => (
    <KeptValue initial="solid">
      {(value, setValue) => (
        <ChipGroup label="variant" value={value} onChoose={setValue}>
          <Chip value="solid">solid</Chip>
          <Chip value="ghost" {...marks} description={describe(marks)}>
            ghost
          </Chip>
        </ChipGroup>
      )}
    </KeptValue>
  ),
  children: () => "ghost",
});

/** ChipGroup's examples, one prop each: its value, its looks, and each mark a chip draws. */
export const CHIP_GROUP_EXAMPLES = [
  <Example key="value" title="Value" note="The group is controlled: a chip is checked once the caller passes its `value`, and `null` checks none, for a value decided elsewhere (a flag while the app decides). Arrows move focus and choose nothing; Space or Enter chooses.">
    <Variants>
      <Variant label={'value="md"'}>
        <KeptValue initial="md">
          {(value, setValue) => (
            <ChipGroup label="size" value={value} onChoose={setValue}>
              <Chip value="sm">sm</Chip>
              <Chip value="md">md</Chip>
              <Chip value="lg">lg</Chip>
            </ChipGroup>
          )}
        </KeptValue>
      </Variant>
      <Variant label="value={null}">
        <KeptValue initial={null}>
          {(value, setValue) => (
            <ChipGroup label="plan" value={value} onChoose={setValue}>
              <Chip value="free">Free</Chip>
              <Chip value="pro">Pro</Chip>
              <Chip value="team">Team</Chip>
            </ChipGroup>
          )}
        </KeptValue>
      </Variant>
    </Variants>
  </Example>,
  <Example key="looks" title="Looks" note="The default look is `chips`, a prop's options. `bare` leaves the look to the caller, who draws each chip: the select tools here, in Button's `tool` look.">
    <Variants>
      <Variant label={'look="chips"'}>
        <ChipGroup label="tone" value="neutral" onChoose={noop}>
          <Chip value="neutral">neutral</Chip>
          <Chip value="danger">danger</Chip>
        </ChipGroup>
      </Variant>
      <Variant label={'look="bare"'}>
        <ChipGroup look="bare" label="mode" value="one" onChoose={noop}>
          <Chip value="one" {...lookAttributes({ look: "tool", round: true, iconOnly: true })} title="Select one">
            <Glyph />
            <span className="sr-only">Select one</span>
          </Chip>
          <Chip value="many" {...lookAttributes({ look: "tool", round: true, iconOnly: true })} title="Select many">
            <Glyph />
            <span className="sr-only">Select many</span>
          </Chip>
        </ChipGroup>
      </Variant>
    </Variants>
  </Example>,
  <Example key="app-value" title="App value" note="Not by default. `appValue` rings the app's own value dashed under an Override, beside the one that shows now; chosen wins. The chip draws no word of its own, so its `description` says it.">
    <Variants>
      <Variant label="appValue">
        <ChipGroup label="variant" value="ghost" onChoose={noop}>
          <Chip value="solid" appValue description="the app’s value">
            solid
          </Chip>
          <Chip value="ghost">ghost</Chip>
          <Chip value="link">link</Chip>
        </ChipGroup>
      </Variant>
    </Variants>
  </Example>,
  <Example key="default" title="Default" note="Not by default. `isDefault` puts a dot after the design system's default, plain or chosen.">
    <Variants>
      <Variant label="isDefault">
        <ChipGroup label="variant" value="ghost" onChoose={noop}>
          <Chip value="solid">solid</Chip>
          <Chip value="ghost">ghost</Chip>
          <Chip value="link" isDefault description="the design system’s default">
            link
          </Chip>
        </ChipGroup>
      </Variant>
      <Variant label={'isDefault, value="link"'}>
        <ChipGroup label="variant" value="link" onChoose={noop}>
          <Chip value="solid">solid</Chip>
          <Chip value="ghost">ghost</Chip>
          <Chip value="link" isDefault description="the design system’s default">
            link
          </Chip>
        </ChipGroup>
      </Variant>
    </Variants>
  </Example>,
  <Example key="mixed" title="Mixed" note="Not by default. `mixed` is a value some Instances hold and others don't, on some: the `mixed` fill in its ring, alone or with a count.">
    <Variants>
      <Variant label="mixed">
        <ChipGroup label="tone" value="neutral" onChoose={noop}>
          <Chip value="neutral">neutral</Chip>
          <Chip value="danger" mixed description="on some">
            danger
          </Chip>
          <Chip value="success" mixed count={2} description="on some">
            success
          </Chip>
        </ChipGroup>
      </Variant>
    </Variants>
  </Example>,
  <Example key="count" title="Count" note="None by default. `count` comes after everything else, in Mono Small: the Instances showing this value at a scope, plain or chosen.">
    <Variants>
      <Variant label="count={n}">
        <ChipGroup label="size" value="md" onChoose={noop}>
          <Chip value="sm" count={1}>
            sm
          </Chip>
          <Chip value="md" count={3}>
            md
          </Chip>
          <Chip value="lg" count={0}>
            lg
          </Chip>
        </ChipGroup>
      </Variant>
    </Variants>
  </Example>,
  <Example key="wrapping" title="Wrapping" width={288} note="A chip never narrows past its longest word, so a long value breaks between words, in its chip, every mark on it.">
    <ChipGroup label="label" value={null} onChoose={noop}>
      <Chip value="long" appValue isDefault count={2} description="the app’s value; the design system’s default">
        a much longer value that wraps inside its chip
      </Chip>
    </ChipGroup>
  </Example>,
];
