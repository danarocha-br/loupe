import { useState } from "react";
import { Chip, ChipGroup, lookAttributes } from "../../src/index.js";
import { Frame, Glyph, States } from "../shell/frame.js";

const SIZES = ["sm", "md", "lg"];
const noop = () => {};

/** ChipGroup's states: a chosen value, each mark on its own (static: one frame each), nothing chosen. */
export function ChipGroupStates() {
  const [size, setSize] = useState<string | null>("md");
  const [flag, setFlag] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string>("—");
  return (
    <States>
      <Frame title="Chosen, arrows move, Space or Enter chooses">
        <ChipGroup
          label="size"
          value={size}
          onChoose={(next) => {
            setSize(next);
            setChosen(next);
          }}
        >
          {SIZES.map((value) => (
            <Chip key={value} value={value}>
              {value}
            </Chip>
          ))}
        </ChipGroup>
        <p className="wb-note">Last chosen: {chosen}</p>
      </Frame>
      <Frame title="appValue: the app's value, ringed dashed beside the one that shows now">
        <ChipGroup label="variant" value="ghost" onChoose={noop}>
          <Chip value="solid" appValue description="the app’s value">
            solid
          </Chip>
          <Chip value="ghost">ghost</Chip>
          <Chip value="link">link</Chip>
        </ChipGroup>
      </Frame>
      <Frame title="isDefault: the design system's default, plain">
        <ChipGroup label="variant" value="ghost" onChoose={noop}>
          <Chip value="solid">solid</Chip>
          <Chip value="ghost">ghost</Chip>
          <Chip value="link" isDefault description="the design system’s default">
            link
          </Chip>
        </ChipGroup>
      </Frame>
      <Frame title="isDefault: on the chosen chip">
        <ChipGroup label="variant" value="link" onChoose={noop}>
          <Chip value="solid">solid</Chip>
          <Chip value="ghost">ghost</Chip>
          <Chip value="link" isDefault description="the design system’s default">
            link
          </Chip>
        </ChipGroup>
      </Frame>
      <Frame title="mixed: on some Instances, alone and with a count">
        <ChipGroup label="tone" value="neutral" onChoose={noop}>
          <Chip value="neutral">neutral</Chip>
          <Chip value="danger" mixed description="on some">
            danger
          </Chip>
          <Chip value="success" mixed count={2} description="on some">
            success
          </Chip>
        </ChipGroup>
      </Frame>
      <Frame title="count: plain and on the chosen chip">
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
      </Frame>
      <Frame title="A long value wraps in its chip, every mark on it">
        <ChipGroup label="label" value={null} onChoose={noop}>
          <Chip value="long" appValue isDefault count={2} description="the app’s value; the design system’s default">
            a much longer value that wraps inside its chip
          </Chip>
        </ChipGroup>
      </Frame>
      <Frame title="bare: the caller draws the chip (Button's tool look here)">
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
      </Frame>
      <Frame title="Nothing chosen until one is (the app decides)">
        <ChipGroup label="plan" value={flag} onChoose={setFlag}>
          <Chip value="free">Free</Chip>
          <Chip value="pro">Pro</Chip>
          <Chip value="team">Team</Chip>
        </ChipGroup>
      </Frame>
    </States>
  );
}
