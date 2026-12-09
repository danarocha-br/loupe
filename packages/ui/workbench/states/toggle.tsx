import { type ButtonLook, lookAttributes, Toggle, Tooltip } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";
import { Glyph } from "../shell/frame.js";

const LOOKS: ButtonLook[] = ["primary", "secondary", "soft", "select", "tool"];

/** The size a look takes unless one is passed: the primitive's own, read from `lookAttributes`. */
const sizeOf = (look: ButtonLook | undefined) => lookAttributes({ look })["data-size"] as "md" | "lg";

type PlaygroundProps = { pressed: boolean; look: ButtonLook; size: "md" | "lg"; round: boolean; iconOnly: boolean; tone: false | "changed"; marksPressed: boolean; disabled: boolean };

/** A Toggle whose looks, tone and marks the reader presses, and presses itself. Each default is Toggle's own, so the code line is what a caller writes. */
export const TOGGLE_PLAYGROUND = playground<PlaygroundProps>({
  name: "Toggle",
  controls: [
    { prop: "pressed", values: [false, true], default: true, required: true },
    { prop: "look", values: LOOKS, default: "soft" },
    { prop: "size", values: ["md", "lg"], default: ({ look }) => sizeOf(look) },
    { prop: "iconOnly", values: [false, true], default: false },
    { prop: "round", values: [false, true], default: false },
    { prop: "tone", values: [false, "changed"], default: false },
    { prop: "marksPressed", values: [true, false], default: true },
    { prop: "disabled", values: [false, true], default: false },
  ],
  // Pressed on the stage, it writes `pressed` as the inspector does, so both stay one.
  render: ({ pressed, look, size, round, iconOnly, tone, marksPressed, disabled }, set) => {
    const toggle = (
      <Toggle
        pressed={pressed}
        onPressedChange={(next) => set("pressed", next)}
        look={look}
        size={size}
        round={round}
        iconOnly={iconOnly}
        tone={tone || undefined}
        marksPressed={marksPressed}
        disabled={disabled}
      >
        {iconOnly && <Glyph />}
        {iconOnly ? <span className="sr-only">Hide marks</span> : "Hold open"}
      </Toggle>
    );
    // A glyph alone shows its words in a Tooltip, on hover and on keyboard focus.
    return iconOnly ? <Tooltip words="Hide marks">{toggle}</Tooltip> : toggle;
  },
  children: ({ iconOnly }) => (iconOnly ? `<Icon /><span className="sr-only">Hide marks</span>` : "Hold open"),
});

/** Toggle's examples: pressed and not, the changed tone, and one whose pressed shows elsewhere. */
export const TOGGLE_EXAMPLES = [
  <Example key="pressed" title="Pressed" note="The caller keeps `pressed`: nothing changes until it passes the new value. Pressed draws `chosen` over any look, with no ring, and the pointer over it changes nothing (Hide marks).">
    <Variants>
      <Variant label={'look="tool" iconOnly pressed'}>
        <Tooltip words="Pressed">
          <Toggle look="tool" iconOnly pressed onPressedChange={() => {}}>
            <Glyph />
            <span className="sr-only">Pressed</span>
          </Toggle>
        </Tooltip>
      </Variant>
      <Variant label={'look="tool" iconOnly pressed={false}'}>
        <Tooltip words="Not pressed">
          <Toggle look="tool" iconOnly pressed={false} onPressedChange={() => {}}>
            <Glyph />
            <span className="sr-only">Not pressed</span>
          </Toggle>
        </Tooltip>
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
        <Tooltip words="Dark theme">
          <Toggle look="tool" size="lg" iconOnly marksPressed={false} pressed onPressedChange={() => {}}>
            <Glyph />
            <span className="sr-only">Dark theme</span>
          </Toggle>
        </Tooltip>
      </Variant>
      <Variant label="marksPressed={false} pressed={false}">
        <Tooltip words="Dark theme">
          <Toggle look="tool" size="lg" iconOnly marksPressed={false} pressed={false} onPressedChange={() => {}}>
            <Glyph />
            <span className="sr-only">Dark theme</span>
          </Toggle>
        </Tooltip>
      </Variant>
      <Variant label={'tone="changed" marksPressed={false} pressed'}>
        <Toggle tone="changed" marksPressed={false} pressed onPressedChange={() => {}}>
          Hold open
        </Toggle>
      </Variant>
    </Variants>
  </Example>,
];
