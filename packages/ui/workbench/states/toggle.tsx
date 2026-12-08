import { useState } from "react";
import { type ButtonLook, Toggle, type ToggleProps } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";
import { Glyph } from "../shell/frame.js";

const LOOKS: ButtonLook[] = ["primary", "secondary", "soft", "select", "tool"];

type PlaygroundProps = { pressed: boolean; look: ButtonLook; size: "md" | "lg"; round: boolean; iconOnly: boolean; tone: false | "changed"; marksPressed: boolean; disabled: boolean };

/** A Toggle the reader presses, starting as the Playground's `pressed` says: drawn again when that changes. */
function PressableToggle({ pressed: initial, children, ...props }: Omit<ToggleProps, "onPressedChange">) {
  const [pressed, setPressed] = useState(initial);
  return (
    <Toggle {...props} pressed={pressed} onPressedChange={setPressed}>
      {children}
    </Toggle>
  );
}

/** A Toggle whose looks, tone and marks the reader presses, and presses itself. Each default is Toggle's own, so the code line is what a caller writes. */
export const TOGGLE_PLAYGROUND = playground<PlaygroundProps>({
  name: "Toggle",
  controls: [
    { prop: "pressed", values: [false, true], default: true, required: true },
    { prop: "look", values: LOOKS, default: "soft" },
    { prop: "size", values: ["md", "lg"], default: ({ look }) => (look === "primary" || look === "secondary" ? "lg" : "md") },
    { prop: "iconOnly", values: [false, true], default: false },
    { prop: "round", values: [false, true], default: false },
    { prop: "tone", values: [false, "changed"], default: false },
    { prop: "marksPressed", values: [true, false], default: true },
    { prop: "disabled", values: [false, true], default: false },
  ],
  render: ({ pressed, look, size, round, iconOnly, tone, marksPressed, disabled }) => (
    <PressableToggle
      key={String(pressed)}
      pressed={pressed}
      look={look}
      size={size}
      round={round}
      iconOnly={iconOnly}
      tone={tone || undefined}
      marksPressed={marksPressed}
      disabled={disabled}
      title={iconOnly ? "Hide marks" : undefined}
    >
      {iconOnly && <Glyph />}
      {iconOnly ? <span className="sr-only">Hide marks</span> : "Hold open"}
    </PressableToggle>
  ),
  children: ({ iconOnly }) => (iconOnly ? `<Icon /><span className="sr-only">Hide marks</span>` : "Hold open"),
});

/** Toggle's examples: pressed and not, the changed tone, and one whose pressed shows elsewhere. */
export const TOGGLE_EXAMPLES = [
  <Example key="pressed" title="Pressed" note="The caller keeps `pressed`: nothing changes until it passes the new value. Pressed draws `chosen` over any look, with no ring, and the pointer over it changes nothing (Hide marks).">
    <Variants>
      <Variant label={'look="tool" iconOnly pressed'}>
        <Toggle look="tool" iconOnly pressed onPressedChange={() => {}} title="Pressed">
          <Glyph />
          <span className="sr-only">Pressed</span>
        </Toggle>
      </Variant>
      <Variant label={'look="tool" iconOnly pressed={false}'}>
        <Toggle look="tool" iconOnly pressed={false} onPressedChange={() => {}} title="Not pressed">
          <Glyph />
          <span className="sr-only">Not pressed</span>
        </Toggle>
      </Variant>
      <Variant label="pressed">
        <Toggle pressed onPressedChange={() => {}}>
          Pressed
        </Toggle>
      </Variant>
      <Variant label="pressed={false}">
        <Toggle pressed={false} onPressedChange={() => {}}>
          Not pressed
        </Toggle>
      </Variant>
    </Variants>
  </Example>,
  <Example key="tone" title="Tone" note={'No tone by default: pressed draws `chosen`. `tone="changed"` is for a toggle that holds a change (Hold open): nothing at rest, and pressed, the changed wash with a lock before its words.'}>
    <Variants>
      <Variant label={'tone="changed" pressed={false}'}>
        <Toggle tone="changed" pressed={false} onPressedChange={() => {}}>
          Hold open
        </Toggle>
      </Variant>
      <Variant label={'tone="changed" pressed'}>
        <Toggle tone="changed" pressed onPressedChange={() => {}}>
          Hold open
        </Toggle>
      </Variant>
    </Variants>
  </Example>,
  <Example key="marks-pressed" title="Marks pressed" note="Marked by default. `marksPressed={false}` draws nothing on the button when pressed, in either tone, for a press that shows elsewhere: the theme toggle, whose whole panel turning dark says it.">
    <Variants>
      <Variant label="marksPressed={false} pressed">
        <Toggle look="tool" size="lg" iconOnly marksPressed={false} pressed onPressedChange={() => {}} title="Dark theme">
          <Glyph />
          <span className="sr-only">Dark theme</span>
        </Toggle>
      </Variant>
      <Variant label="marksPressed={false} pressed={false}">
        <Toggle look="tool" size="lg" iconOnly marksPressed={false} pressed={false} onPressedChange={() => {}} title="Dark theme">
          <Glyph />
          <span className="sr-only">Dark theme</span>
        </Toggle>
      </Variant>
      <Variant label={'tone="changed" marksPressed={false} pressed'}>
        <Toggle tone="changed" marksPressed={false} pressed onPressedChange={() => {}}>
          Hold open
        </Toggle>
      </Variant>
    </Variants>
  </Example>,
];
