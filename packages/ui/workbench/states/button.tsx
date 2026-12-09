import { Button, type ButtonLook, lookAttributes, Tooltip } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";
import { Glyph } from "../shell/frame.js";

/** The words each look has in the Toolbar. */
const WORDS: Record<ButtonLook, string> = {
  primary: "Copy with these details",
  secondary: "Cancel",
  soft: "Discard",
  select: "Widen to All on page · 7",
  tool: "Hide panel",
};

const LOOKS: ButtonLook[] = ["primary", "secondary", "soft", "select", "tool"];

/** The size a look takes unless one is passed: the primitive's own, read from `lookAttributes`. */
const sizeOf = (look: ButtonLook | undefined) => lookAttributes({ look })["data-size"] as "md" | "lg";

type PlaygroundProps = { look: ButtonLook; size: "md" | "lg"; round: boolean; iconOnly: boolean; disabled: boolean };

/** A Button whose look, size, corners, icon and disabled state the reader presses. Each default is Button's own, so the code line is what a caller writes. */
export const BUTTON_PLAYGROUND = playground<PlaygroundProps>({
  name: "Button",
  controls: [
    { prop: "look", values: LOOKS, default: "soft" },
    { prop: "size", values: ["md", "lg"], default: ({ look }) => sizeOf(look) },
    { prop: "iconOnly", values: [false, true], default: false },
    { prop: "round", values: [false, true], default: false },
    { prop: "disabled", values: [false, true], default: false },
  ],
  render: ({ look, size, round, iconOnly, disabled }) => {
    const button = (
      <Button look={look} size={size} round={round} iconOnly={iconOnly} disabled={disabled}>
        <Glyph />
        {iconOnly ? <span className="sr-only">{WORDS[look]}</span> : WORDS[look]}
      </Button>
    );
    // A glyph alone shows its words in a Tooltip, on hover and on keyboard focus.
    return iconOnly ? <Tooltip words={WORDS[look]}>{button}</Tooltip> : button;
  },
  children: ({ look, iconOnly }) => (iconOnly ? `<Icon /><span className="sr-only">${WORDS[look]}</span>` : `<Icon />${WORDS[look]}`),
});

/** Button's examples, one prop each, every variant's words its value. */
export const BUTTON_EXAMPLES = [
  <Example key="looks" title="Looks" note="The default look is `soft`. One per job: `primary` for the main action, `secondary` for a way out, `soft` for a quiet one, `select` for a change to the selection, `tool` for a bare glyph.">
    <Variants>
      <Variant label={'look="primary"'}>
        <Button look="primary">Primary</Button>
      </Variant>
      <Variant label={'look="secondary"'}>
        <Button look="secondary">Secondary</Button>
      </Variant>
      <Variant label={'look="soft"'}>
        <Button>Soft</Button>
      </Variant>
      <Variant label={'look="select"'}>
        <Button look="select">Select</Button>
      </Variant>
      <Variant label={'look="tool"'}>
        <Button look="tool" iconOnly title="Tool">
          <Glyph />
          <span className="sr-only">Tool</span>
        </Button>
      </Variant>
    </Variants>
  </Example>,
  <Example key="sizes" title="Sizes" note="The default size is `md`, and `lg` for primary and secondary. `md` is 28px, with `md` corners and Control words; `lg` is 36px, with `lg` corners and Body Strong words.">
    <Variants>
      <Variant label={'size="md"'}>
        <Button size="md">Medium</Button>
      </Variant>
      <Variant label={'size="lg"'}>
        <Button size="lg">Large</Button>
      </Variant>
    </Variants>
  </Example>,
  <Example key="round" title="Round" note="Not round by default: the corners follow the size. `round` gives full corners at any width: Undo, the round copy button, a switch row's Reset.">
    <Variants>
      <Variant label="round={false}">
        <Button size="lg">Corners</Button>
      </Variant>
      <Variant label="round">
        <Button round size="lg">
          Round
        </Button>
      </Variant>
    </Variants>
  </Example>,
  <Example key="icon-only" title="Icon only" note="Not by default. `iconOnly` makes it square at its height; it doesn't imply round, so pass `round` too for a circle. Name it with an `sr-only` span, and wrap it in a `Tooltip` with the same words, so they show on hover and on keyboard focus.">
    <Variants>
      <Variant label={'iconOnly size="md"'}>
        <Tooltip words="Medium">
          <Button iconOnly>
            <Glyph />
            <span className="sr-only">Medium</span>
          </Button>
        </Tooltip>
      </Variant>
      <Variant label={'iconOnly size="lg"'}>
        <Tooltip words="Large">
          <Button iconOnly size="lg">
            <Glyph />
            <span className="sr-only">Large</span>
          </Button>
        </Tooltip>
      </Variant>
      <Variant label={'iconOnly round size="lg"'}>
        <Tooltip words="Round">
          <Button iconOnly round size="lg">
            <Glyph />
            <span className="sr-only">Round</span>
          </Button>
        </Tooltip>
      </Variant>
    </Variants>
  </Example>,
  <Example key="with-an-icon" title="With an icon" note="An icon goes before the words, as a child: the button spaces them, in every look.">
    <Variants>
      <Variant label={'look="primary"'}>
        <Button look="primary">
          <Glyph />
          Primary
        </Button>
      </Variant>
      <Variant label={'look="secondary"'}>
        <Button look="secondary">
          <Glyph />
          Secondary
        </Button>
      </Variant>
      <Variant label={'look="soft"'}>
        <Button>
          <Glyph />
          Soft
        </Button>
      </Variant>
      <Variant label={'look="select"'}>
        <Button look="select">
          <Glyph />
          Select
        </Button>
      </Variant>
    </Variants>
  </Example>,
  <Example key="disabled" title="Disabled" note="Not by default. `disabled` draws every look at 45%, natively disabled and out of the tab order. With `focusableWhenDisabled` it keeps the same look but stays a tab stop, marked `aria-disabled`, so focus stays on a button that disables itself while its work runs.">
    <Variants>
      <Variant label={'look="primary" disabled'}>
        <Button look="primary" disabled>
          Primary
        </Button>
      </Variant>
      <Variant label={'look="secondary" disabled'}>
        <Button look="secondary" disabled>
          Secondary
        </Button>
      </Variant>
      <Variant label={'look="soft" disabled'}>
        <Button disabled>Soft</Button>
      </Variant>
      <Variant label={'look="select" disabled'}>
        <Button look="select" disabled>
          Select
        </Button>
      </Variant>
      <Variant label={'look="tool" disabled'}>
        <Button look="tool" iconOnly disabled title="Tool">
          <Glyph />
          <span className="sr-only">Tool</span>
        </Button>
      </Variant>
      <Variant label={'look="tool" disabled focusableWhenDisabled'}>
        <Button look="tool" disabled focusableWhenDisabled>
          <Glyph />
          Clear
        </Button>
      </Variant>
      <Variant label={'look="secondary" disabled focusableWhenDisabled'}>
        <Button look="secondary" disabled focusableWhenDisabled>
          Try again
        </Button>
      </Variant>
    </Variants>
  </Example>,
];
