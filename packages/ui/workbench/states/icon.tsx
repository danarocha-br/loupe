import type { ComponentType, ReactNode } from "react";
import * as system from "../../src/index.js";
import { ChevronIcon, type ChevronDirection, type IconProps, type IconSize, ResetIcon } from "../../src/index.js";
import { Example, playground, Variant, Variants } from "../shell/doc.js";

/** Every glyph, by its name: `ResetIcon`, `ChevronIcon`. */
const GLYPHS: [string, ComponentType<IconProps>][] = Object.entries(system)
  .filter(([name]) => /Icon$/.test(name))
  .map(([name, icon]): [string, ComponentType<IconProps>] => [name, icon as ComponentType<IconProps>])
  .sort(([a], [b]) => a.localeCompare(b));

const STEPS: IconSize[] = [12, 14, 16, 18];
const DIRECTIONS: ChevronDirection[] = ["right", "down", "left", "up"];

/** A glyph's tile in the catalogue: the glyph as drawn, over its name. */
function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <figure className="wb-icon">
      <span className="wb-icon-glyph" style={{ gap: 6 }}>
        {children}
      </span>
      <figcaption>{name}</figcaption>
    </figure>
  );
}

type PlaygroundProps = { size: IconSize; direction: ChevronDirection };

/** A ChevronIcon, the one glyph with a prop beyond its step, whose step and direction the reader presses. Each default is its own, so the code line is what a caller writes. */
export const ICON_PLAYGROUND = playground<PlaygroundProps>({
  name: "ChevronIcon",
  controls: [
    { prop: "size", values: STEPS, default: 16 },
    { prop: "direction", values: DIRECTIONS, default: "right" },
  ],
  render: ({ size, direction }) => <ChevronIcon size={size} direction={direction} />,
  children: () => "",
});

/** Icon's examples: every glyph at its four steps, then each prop, and the colour a glyph takes. */
export const ICON_EXAMPLES = [
  <Example key="every-glyph" title="Every glyph" width={720} note="Every glyph the Toolbar draws, by its name, at each of the four steps: 12, 14, 16 and 18, in the ink it sits in.">
    <div className="wb-icons">
      {GLYPHS.map(([name, Glyph]) => (
        <Specimen key={name} name={name}>
          {STEPS.map((size) => (
            <Glyph key={size} size={size} />
          ))}
        </Specimen>
      ))}
    </div>
  </Example>,
  <Example key="sizes" title="Sizes" note="The default size is 16. Four steps, written in `size()`, so at a 20px text size they draw 15, 17.5, 20 and 22.5, the stroke still 1.5.">
    <Variants>
      <Variant label="size={12}">
        <ResetIcon size={12} />
      </Variant>
      <Variant label="size={14}">
        <ResetIcon size={14} />
      </Variant>
      <Variant label="size={16}">
        <ResetIcon />
      </Variant>
      <Variant label="size={18}">
        <ResetIcon size={18} />
      </Variant>
    </Variants>
  </Example>,
  <Example key="directions" title="Directions" note="The default direction is `right`. ChevronIcon alone turns: its `svg` carries `data-chevron`, so a Fold can turn it as it opens.">
    <Variants>
      <Variant label={'direction="right"'}>
        <ChevronIcon size={14} />
      </Variant>
      <Variant label={'direction="down"'}>
        <ChevronIcon size={14} direction="down" />
      </Variant>
      <Variant label={'direction="left"'}>
        <ChevronIcon size={14} direction="left" />
      </Variant>
      <Variant label={'direction="up"'}>
        <ChevronIcon size={14} direction="up" />
      </Variant>
    </Variants>
  </Example>,
  <Example key="colour" title="Colour" width={720} note="No colour of its own: each glyph draws in `currentColor`, the colour of the button, row or line it sits in. Here in muted, at 18.">
    <div className="wb-icons wb-muted">
      {GLYPHS.slice(0, 8).map(([name, Glyph]) => (
        <Specimen key={name} name={name}>
          <Glyph size={18} />
        </Specimen>
      ))}
    </div>
  </Example>,
];
