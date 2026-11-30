import { Swatch, type SwatchLook } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** Each look beside its name: which legend entry takes which look is the legend's. */
const LOOKS: [SwatchLook, string][] = [
  ["fill", "Fill"],
  ["dashed", "Dashed"],
  ["outline", "Outline"],
  ["half", "Half"],
];

/**
 * Swatch in each look, under two hues, coloured as a caller colours it: `color: var(--hue)`.
 * The Toolbar's map hues are `@loupe/patterns`' (`[data-hue]`); this workbench stands two of
 * `@loupe/ui`'s colours in for them (frame.css).
 */
export function SwatchStates() {
  return (
    <States>
      {["0", "1"].map((hue) => (
        <Frame key={hue} title={`Fill, dashed, outline and half, in hue ${hue}`}>
          <div className="wb-line" data-hue={hue}>
            {LOOKS.map(([look, words]) => (
              <span key={look} className="wb-mark">
                <Swatch look={look} /> {words}
              </span>
            ))}
          </div>
        </Frame>
      ))}
    </States>
  );
}
