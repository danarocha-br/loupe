import { type ButtonVariant, variantAttributes, Toggle, Tooltip } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";
import { Glyph } from "../shell/frame.js";

const VARIANTS: ButtonVariant[] = ["primary", "secondary", "soft", "select", "tool"];

/** The size a variant takes unless one is passed: the primitive's own, read from `variantAttributes`. */
const sizeOf = (variant: ButtonVariant | undefined) => variantAttributes({ variant })["data-size"] as "md" | "lg";

type PlaygroundProps = { pressed: boolean; variant: ButtonVariant; size: "md" | "lg"; iconOnly: boolean; tone: false | "changed"; marksPressed: boolean; disabled: boolean };

/** A Toggle whose variants, tone and marks the reader presses, and presses itself. Each default is Toggle's own, so the code line is what a caller writes. */
export const TOGGLE_PLAYGROUND = playground<PlaygroundProps>({
  name: "Toggle",
  controls: [
    { prop: "pressed", values: [false, true], default: true, required: true },
    { prop: "variant", values: VARIANTS, default: "soft" },
    { prop: "size", values: ["md", "lg"], default: ({ variant }) => sizeOf(variant) },
    { prop: "iconOnly", values: [false, true], default: false },
    { prop: "tone", values: [false, "changed"], default: false },
    { prop: "marksPressed", values: [true, false], default: true },
    { prop: "disabled", values: [false, true], default: false },
  ],
  // Pressed on the stage, it writes `pressed` as the inspector does, so both stay one.
  render: ({ pressed, variant, size, iconOnly, tone, marksPressed, disabled }, set) => {
    const toggle = (
      <Toggle
        pressed={pressed}
        onPressedChange={(next) => set("pressed", next)}
        variant={variant}
        size={size}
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

/** Toggle's examples: pressed and not, the changed tone, wrapping words, and one whose pressed shows elsewhere. */
export const TOGGLE_EXAMPLES = [
  <Example key="pressed" title="Pressed" note="The caller keeps `pressed`: nothing changes until it passes the new value. Pressed draws `chosen` over any variant, with no ring, and the pointer over it changes nothing (Hide marks).">
    <Variants>
      <Variant>
        <Tooltip words="Pressed">
          <Toggle variant="tool" iconOnly pressed onPressedChange={() => {}}>
            <Glyph />
            <span className="sr-only">Pressed</span>
          </Toggle>
        </Tooltip>
      </Variant>
      <Variant>
        <Tooltip words="Not pressed">
          <Toggle variant="tool" iconOnly pressed={false} onPressedChange={() => {}}>
            <Glyph />
            <span className="sr-only">Not pressed</span>
          </Toggle>
        </Tooltip>
      </Variant>
      <Variant>
        <Toggle pressed onPressedChange={() => {}}>
          Pressed
        </Toggle>
      </Variant>
      <Variant>
        <Toggle pressed={false} onPressedChange={() => {}}>
          Not pressed
        </Toggle>
      </Variant>
    </Variants>
  </Example>,
  <Example key="tone" title="Tone" note={'No tone by default: pressed draws `chosen`. `tone="changed"` is for a toggle that holds a change (Hold open): nothing at rest, and pressed, the changed wash with a lock before its words.'}>
    <Variants>
      <Variant>
        <Toggle tone="changed" pressed={false} onPressedChange={() => {}}>
          Hold open
        </Toggle>
      </Variant>
      <Variant>
        <Toggle tone="changed" pressed onPressedChange={() => {}}>
          Hold open
        </Toggle>
      </Variant>
    </Variants>
  </Example>,
  <Example key="wrap" title="Wrap" note="Not by default. `wrap` is Button's: long words wrap inside a narrow slot, the toggle grows from its height, its first line where a one-line toggle's is. Used where a label can be long: a scope's chip, an Instance's name.">
    <Variants>
      <Variant>
        <div style={{ display: "flex", width: 180, maxWidth: "100%" }}>
          <Toggle wrap pressed onPressedChange={() => {}}>
            MemberRowMenu at src/app/settings/members/row.tsx:118
          </Toggle>
        </div>
      </Variant>
      <Variant>
        <div style={{ display: "flex", width: 180, maxWidth: "100%" }}>
          <Toggle wrap pressed={false} onPressedChange={() => {}}>
            MemberRowMenu at src/app/settings/members/row.tsx:118
          </Toggle>
        </div>
      </Variant>
    </Variants>
  </Example>,
  <Example key="marks-pressed" title="Marks pressed" note="Marked by default. `marksPressed={false}` draws nothing on the button when pressed, in either tone, for a press that shows elsewhere: the theme toggle, whose whole panel turning dark says it.">
    <Variants>
      <Variant>
        <Tooltip words="Dark theme">
          <Toggle variant="tool" size="lg" iconOnly marksPressed={false} pressed onPressedChange={() => {}}>
            <Glyph />
            <span className="sr-only">Dark theme</span>
          </Toggle>
        </Tooltip>
      </Variant>
      <Variant>
        <Tooltip words="Dark theme">
          <Toggle variant="tool" size="lg" iconOnly marksPressed={false} pressed={false} onPressedChange={() => {}}>
            <Glyph />
            <span className="sr-only">Dark theme</span>
          </Toggle>
        </Tooltip>
      </Variant>
      <Variant>
        <Toggle tone="changed" marksPressed={false} pressed onPressedChange={() => {}}>
          Hold open
        </Toggle>
      </Variant>
    </Variants>
  </Example>,
];
