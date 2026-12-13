import { Swatch, type SwatchVariant } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

const VARIANTS: SwatchVariant[] = ["fill", "dashed", "outline", "half"];

/** A Swatch whose variant the reader presses, in the words' colour: a caller sets its own. */
export const SWATCH_PLAYGROUND = playground<{ variant: SwatchVariant }>({
  name: "Swatch",
  controls: [{ prop: "variant", values: VARIANTS, default: "fill" }],
  render: ({ variant }) => <Swatch variant={variant} />,
  children: () => "",
});

/**
 * Swatch's examples, coloured as a caller colours it: `color: var(--hue)`. The Toolbar's map
 * hues are `@loupe/patterns`' (`[data-hue]`); this workbench stands two of `@loupe/ui`'s
 * colours in for them (frame.css).
 */
export const SWATCH_EXAMPLES = [
  <Example key="variants" title="Variants" note="The default variant is `fill`. Which legend entry takes which variant is the legend's: each keeps its own shape under forced colours, so the marks stay apart where colour can't tell them apart.">
    <Variants>
      <Variant>
        <span className="wb-mark wb-line" data-hue="0">
          <Swatch variant="fill" /> Fill
        </span>
      </Variant>
      <Variant>
        <span className="wb-mark wb-line" data-hue="0">
          <Swatch variant="dashed" /> Dashed
        </span>
      </Variant>
      <Variant>
        <span className="wb-mark wb-line" data-hue="0">
          <Swatch variant="outline" /> Outline
        </span>
      </Variant>
      <Variant>
        <span className="wb-mark wb-line" data-hue="0">
          <Swatch variant="half" /> Half
        </span>
      </Variant>
    </Variants>
  </Example>,
  <Example key="hues" title="Hues" note="No colour of its own: it draws in `currentColor`, which the caller sets on it or a parent. A component's hue in a list row or the header's capsule; here the second hue.">
    <Variants>
      <Variant>
        <span className="wb-mark wb-line" data-hue="1">
          <Swatch /> Fill
        </span>
      </Variant>
      <Variant>
        <span className="wb-mark wb-line" data-hue="1">
          <Swatch variant="dashed" /> Dashed
        </span>
      </Variant>
      <Variant>
        <span className="wb-mark wb-line" data-hue="1">
          <Swatch variant="outline" /> Outline
        </span>
      </Variant>
      <Variant>
        <span className="wb-mark wb-line" data-hue="1">
          <Swatch variant="half" /> Half
        </span>
      </Variant>
    </Variants>
  </Example>,
];
