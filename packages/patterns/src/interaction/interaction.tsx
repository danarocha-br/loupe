// AppearsOnInteraction (ADR 0003, DESIGN.md "On this page"): the components seen on this page
// that have no Instance mounted now, such as a menu's items or a dialog's parts. A row each:
// its name, and how to get it on screen to inspect it.
//
// It draws `panelView()`'s component names and `ListWords`, and builds none. See interaction.md.

import type { ListWords } from "../view.js";
import { Card, CardHead, Row, Swatch } from "@loupe/ui";
import { Meta } from "../marks/marks.js";

export type AppearsOnInteractionProps = {
  components: readonly string[];
  words: Pick<ListWords, "interaction">;
};

export function AppearsOnInteraction({ components, words }: AppearsOnInteractionProps) {
  if (components.length === 0) return null;
  return (
    <Card variant="list" data-interaction="">
      <CardHead>
        <h2>{words.interaction.title}</h2>
        <Meta>{words.interaction.meta}</Meta>
      </CardHead>
      <ul role="list" data-interaction-list="" aria-label={words.interaction.title}>
        {components.map((component) => (
          <Row key={component} as="li" variant="item" glyph={<Swatch variant="dashed" data-interaction-swatch="" />}>
            {component}
            <span data-interaction-seen="">{words.interaction.seen}</span>
          </Row>
        ))}
      </ul>
    </Card>
  );
}
