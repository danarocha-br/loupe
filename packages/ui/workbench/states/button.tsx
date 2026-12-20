import { Button, type ButtonVariant, variantAttributes, Tooltip } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";
import { Glyph } from "../shell/frame.js";

/** The words each variant has in the Toolbar. */
const WORDS: Record<ButtonVariant, string> = {
  primary: "Copy with these details",
  secondary: "Cancel",
  soft: "Discard",
  select: "Widen to All on page · 7",
  tool: "Hide panel",
};

const VARIANTS: ButtonVariant[] = ["primary", "secondary", "soft", "select", "tool"];

/** The size a variant takes unless one is passed: the primitive's own, read from `variantAttributes`. */
const sizeOf = (variant: ButtonVariant | undefined) => variantAttributes({ variant })["data-size"] as "md" | "lg";

type PlaygroundProps = { variant: ButtonVariant; size: "md" | "lg"; iconOnly: boolean; disabled: boolean };

/** A Button whose variant, size, icon and disabled state the reader presses. Each default is Button's own, so the code line is what a caller writes. */
export const BUTTON_PLAYGROUND = playground<PlaygroundProps>({
  name: "Button",
  controls: [
    { prop: "variant", values: VARIANTS, default: "soft" },
    { prop: "size", values: ["md", "lg"], default: ({ variant }) => sizeOf(variant) },
    { prop: "iconOnly", values: [false, true], default: false },
    { prop: "disabled", values: [false, true], default: false },
  ],
  render: ({ variant, size, iconOnly, disabled }) => {
    const button = (
      <Button variant={variant} size={size} iconOnly={iconOnly} disabled={disabled}>
        <Glyph />
        {iconOnly ? <span className="sr-only">{WORDS[variant]}</span> : WORDS[variant]}
      </Button>
    );
    // A glyph alone shows its words in a Tooltip, on hover and on keyboard focus.
    return iconOnly ? <Tooltip words={WORDS[variant]}>{button}</Tooltip> : button;
  },
  children: ({ variant, iconOnly }) => (iconOnly ? `<Icon /><span className="sr-only">${WORDS[variant]}</span>` : `<Icon />${WORDS[variant]}`),
});

/**
 * Button's examples, one prop each, every variant's words its value. They draw only the variants, sizes and shapes
 * the Toolbar uses, each at least once; the Playground draws the rest.
 */
export const BUTTON_EXAMPLES = [
  <Example key="variants" title="Variants" note="The default variant is `soft`. One per job: `primary` for the main action, `secondary` for a way out, `soft` for a quiet one, `select` for a change to the selection, `tool` for a bare glyph.">
    <Variants>
      <Variant>
        <Button variant="primary">Primary</Button>
      </Variant>
      <Variant>
        <Button variant="secondary">Secondary</Button>
      </Variant>
      <Variant>
        <Button variant="soft">Soft</Button>
      </Variant>
      <Variant>
        <Button variant="select">Select</Button>
      </Variant>
      <Variant>
        <Button variant="tool" iconOnly title="Tool">
          <Glyph />
          <span className="sr-only">Tool</span>
        </Button>
      </Variant>
    </Variants>
  </Example>,
  <Example key="sizes" title="Sizes" note="The default size is `md`, and `lg` for primary and secondary. `md` is 28px, with `md` corners and Control words; `lg` is 36px, with `lg` corners and Body Strong words. Only primary is used at both: `lg` for the main action, `md` for a held record's Keep.">
    <Variants>
      <Variant>
        <Button variant="primary" size="md">
          Medium
        </Button>
      </Variant>
      <Variant>
        <Button variant="primary">Large</Button>
      </Variant>
    </Variants>
  </Example>,
  <Example key="icon-only" title="Icon only" note="Not by default. `iconOnly` makes it square at its height; the corners follow the size. The three in use: a tool, the header's Back and the copy button. Name it with an `sr-only` span, and wrap it in a `Tooltip` with the same words, so they show on hover and on keyboard focus.">
    <Variants>
      <Variant>
        <Tooltip words="Tool">
          <Button variant="tool" iconOnly>
            <Glyph />
            <span className="sr-only">Tool</span>
          </Button>
        </Tooltip>
      </Variant>
      <Variant>
        <Tooltip words="Secondary">
          <Button variant="secondary" iconOnly>
            <Glyph />
            <span className="sr-only">Secondary</span>
          </Button>
        </Tooltip>
      </Variant>
      <Variant>
        <Tooltip words="Primary">
          <Button variant="primary" iconOnly>
            <Glyph />
            <span className="sr-only">Primary</span>
          </Button>
        </Tooltip>
      </Variant>
    </Variants>
  </Example>,
  <Example key="with-an-icon" title="With an icon" note="An icon goes before the words, as a child: the button spaces them, in every variant.">
    <Variants>
      <Variant>
        <Button variant="primary">
          <Glyph />
          Primary
        </Button>
      </Variant>
      <Variant>
        <Button variant="secondary">
          <Glyph />
          Secondary
        </Button>
      </Variant>
      <Variant>
        <Button variant="soft">
          <Glyph />
          Soft
        </Button>
      </Variant>
      <Variant>
        <Button variant="select">
          <Glyph />
          Select
        </Button>
      </Variant>
      <Variant>
        <Button variant="tool">
          <Glyph />
          Tool
        </Button>
      </Variant>
    </Variants>
  </Example>,
  <Example key="wrap" title="Wrap" note="Not by default. `wrap` lets long words wrap inside a narrow slot: it grows from its height, its first line where a one-line button's is, its icon on that line. Used where a label can be long: Widen or Narrow naming a scope, and a prop's way back.">
    <Variants>
      <Variant>
        <div style={{ display: "flex", width: 180, maxWidth: "100%" }}>
          <Button variant="select" wrap>
            <Glyph />
            Narrow to the call site at src/app/settings/page.tsx:42
          </Button>
        </div>
      </Variant>
      <Variant>
        <div style={{ display: "flex", width: 180, maxWidth: "100%" }}>
          <Button variant="tool" wrap>
            <Glyph />
            Reset to "a value long enough to wrap"
          </Button>
        </div>
      </Variant>
    </Variants>
  </Example>,
  <Example key="disabled" title="Disabled" note="Not by default. `disabled` draws every variant at 45%, natively disabled and out of the tab order. With `focusableWhenDisabled` it keeps the same look but stays a tab stop, marked `aria-disabled`, so focus stays on a button that disables itself while its work runs.">
    <Variants>
      <Variant>
        <Button variant="primary" disabled>
          Primary
        </Button>
      </Variant>
      <Variant>
        <Button variant="secondary" disabled>
          Secondary
        </Button>
      </Variant>
      <Variant>
        <Button variant="soft" disabled>
          Soft
        </Button>
      </Variant>
      <Variant>
        <Button variant="select" disabled>
          Select
        </Button>
      </Variant>
      <Variant>
        <Button variant="tool" iconOnly disabled title="Tool">
          <Glyph />
          <span className="sr-only">Tool</span>
        </Button>
      </Variant>
      <Variant>
        <Button variant="tool" disabled focusableWhenDisabled>
          <Glyph />
          Clear
        </Button>
      </Variant>
      <Variant>
        <Button variant="secondary" disabled focusableWhenDisabled>
          Try again
        </Button>
      </Variant>
    </Variants>
  </Example>,
];
