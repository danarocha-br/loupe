// Legend (ADR 0003, DESIGN.md "Property rows"): what a chip's marks mean, said once, on a
// row of its own under the options: the filled square of what shows now (on all, across
// several Instances), the ringed one of a value only some of them hold, the dashed one of
// the app's value once an Override replaces it, and the dot of the design system's default.
// Hidden from assistive technology: each chip says its own marks in words.
//
// It draws `InspectorWords`' legend and builds none. See legend.md.

import { Swatch } from "@loupe/ui";
import type { InspectorWords, LegendMarks } from "../view.js";

export type LegendProps = {
  words: Pick<InspectorWords, "legend">;
  /** The marks the card's chips draw: the legend says those. */
  marks: LegendMarks;
};

export function Legend({ words, marks }: LegendProps) {
  return (
    <div data-legend="" aria-hidden="true">
      <span>
        <Swatch variant="fill" data-legend-mark="shown" />
        {marks.several ? words.legend.shownAll : words.legend.shown}
      </span>
      {marks.some && (
        <span>
          <Swatch variant="outline" data-legend-mark="some" />
          {words.legend.some}
        </span>
      )}
      {marks.app && (
        <span>
          <Swatch variant="dashed" data-legend-mark="app" />
          {words.legend.app}
        </span>
      )}
      {marks.default && (
        <span>
          <i data-legend-mark="default" />
          {words.legend.default}
        </span>
      )}
    </div>
  );
}
