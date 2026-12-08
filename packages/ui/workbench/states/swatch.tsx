import { Swatch, type SwatchLook } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

const LOOKS: SwatchLook[] = ["fill", "dashed", "outline", "half"];

/** A Swatch whose look the reader presses, in the words' colour: a caller sets its own. */
export const SWATCH_PLAYGROUND = playground<{ look: SwatchLook }>({
  name: "Swatch",
  controls: [{ prop: "look", values: LOOKS, default: "fill" }],
  render: ({ look }) => <Swatch look={look} />,
  children: () => "",
});

/**
 * Swatch's examples, coloured as a caller colours it: `color: var(--hue)`. The Toolbar's map
 * hues are `@loupe/patterns`' (`[data-hue]`); this workbench stands two of `@loupe/ui`'s
 * colours in for them (frame.css).
 */
export const SWATCH_EXAMPLES = [
  <Example key="looks" title="Looks" note="The default look is `fill`. Which legend entry takes which look is the legend's: each keeps its own shape under forced colours, so the marks stay apart where colour can't tell them apart.">
    <Variants>
      <Variant label={'look="fill"'}>
        <span className="wb-mark wb-line" data-hue="0">
          <Swatch /> Fill
        </span>
      </Variant>
      <Variant label={'look="dashed"'}>
        <span className="wb-mark wb-line" data-hue="0">
          <Swatch look="dashed" /> Dashed
        </span>
      </Variant>
      <Variant label={'look="outline"'}>
        <span className="wb-mark wb-line" data-hue="0">
          <Swatch look="outline" /> Outline
        </span>
      </Variant>
      <Variant label={'look="half"'}>
        <span className="wb-mark wb-line" data-hue="0">
          <Swatch look="half" /> Half
        </span>
      </Variant>
    </Variants>
  </Example>,
  <Example key="hues" title="Hues" note="No colour of its own: it draws in `currentColor`, which the caller sets on it or a parent. A component's hue in a list row or the header's capsule; here the second hue.">
    <Variants>
      <Variant label={'look="fill"'}>
        <span className="wb-mark wb-line" data-hue="1">
          <Swatch /> Fill
        </span>
      </Variant>
      <Variant label={'look="dashed"'}>
        <span className="wb-mark wb-line" data-hue="1">
          <Swatch look="dashed" /> Dashed
        </span>
      </Variant>
      <Variant label={'look="outline"'}>
        <span className="wb-mark wb-line" data-hue="1">
          <Swatch look="outline" /> Outline
        </span>
      </Variant>
      <Variant label={'look="half"'}>
        <span className="wb-mark wb-line" data-hue="1">
          <Swatch look="half" /> Half
        </span>
      </Variant>
    </Variants>
  </Example>,
];
