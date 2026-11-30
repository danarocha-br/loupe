import { Swatch, type SwatchLook } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/** Each look beside the words a legend gives it. */
const LOOKS: [SwatchLook, string][] = [
  ["fill", "Shows now"],
  ["dashed", "Appears on interaction"],
  ["outline", "App’s value"],
  ["half", "On some"],
];

/**
 * Swatch in each look, under two hues. A component's hue is the Toolbar's (`[data-hue]` in
 * `@loupe/patterns`); this workbench stands two of `@loupe/ui`'s colours in for it (frame.css).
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
