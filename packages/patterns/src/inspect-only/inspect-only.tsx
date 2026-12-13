// InspectOnly (ADR 0003, DESIGN.md "Inspect only"): the props an Instance shows but can't
// change here, folded to one row at the Inspector card's foot; open when nothing else on it
// can change. Folded, the row names them; one cause for them all is said once, under the
// row, instead of a tag on every row. The props the library sets fold under the rest.
//
// It draws `panelView()`'s `InspectOnlyView` and builds no words. Each prop's row is the
// view's (`row`), as the Inspector's other rows are. See inspect-only.md.

import { type ReactNode, useState } from "react";
import type { InspectOnlyView, PropItem } from "../view.js";
import { ChevronIcon, Collapsible, CollapsiblePanel, CollapsibleTrigger, EyeIcon, Row, RowLine, RowName, RowValue } from "@loupe/ui";
import { Meta } from "../marks/marks.js";

export type InspectOnlyProps = {
  inspect: InspectOnlyView;
  /** A prop's row, as the view draws it: a PropRow `pair`. */
  row(item: PropItem): ReactNode;
};

export function InspectOnly({ inspect, row }: InspectOnlyProps) {
  const [open, setOpen] = useState(inspect.open);
  return (
    <div data-inspect-fold="">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger>
          <span data-inspect-fold-glyph="" aria-hidden="true">
            <EyeIcon size={18} />
          </span>
          <span data-inspect-fold-title="" data-testid="inspect-only">
            {inspect.title}
            {!open && inspect.names && (
              <>
                {/* The gap before the names is drawn; this is what a screen reader hears between the count and them. */}
                <span className="sr-only">, </span>
                <span data-inspect-fold-names="">{inspect.names}</span>
              </>
            )}
          </span>
          {inspect.meta ? <Meta>{inspect.meta}</Meta> : <span />}
          <ChevronIcon size={14} />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          {inspect.shared && (
            <p data-inspect-fold-why="">
              <Meta mono>{inspect.shared.reason}</Meta> {inspect.shared.title}
            </p>
          )}
          <div data-inspect-fold-rows="">{inspect.rows.length === 0 ? <div data-inspect-fold-empty="">{inspect.empty}</div> : inspect.rows.map(row)}</div>
          {inspect.injected && (
            <Collapsible data-inspect-fold-injected="">
              <CollapsibleTrigger>
                <ChevronIcon size={14} />
                {inspect.injected.summary}
              </CollapsibleTrigger>
              <CollapsiblePanel>
                {inspect.injected.rows.map((injected) => (
                  <Row variant="pair" key={injected.name}>
                    <RowLine>
                      <RowName>{injected.name}</RowName>
                      <RowValue>{injected.value}</RowValue>
                    </RowLine>
                  </Row>
                ))}
              </CollapsiblePanel>
            </Collapsible>
          )}
        </CollapsiblePanel>
      </Collapsible>
    </div>
  );
}
