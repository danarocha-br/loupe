import { type ReactNode, useState } from "react";
import { ChevronIcon, Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../../src/index.js";
import { Example, playground } from "../shell/doc.js";

/** Keeps an open state as a caller would, and hands it to its children: the Code tab shows the Collapsible as its caller writes it. */
function KeptOpen({ children }: { children(open: boolean, setOpen: (open: boolean) => void): ReactNode }) {
  const [open, setOpen] = useState(false);
  return children(open, setOpen);
}

/** A Collapsible the reader opens at first or not. Drawn again when `defaultOpen` changes, since it is read once. */
export const COLLAPSIBLE_PLAYGROUND = playground<{ defaultOpen: boolean }>({
  name: "Collapsible",
  controls: [{ prop: "defaultOpen", values: [false, true], default: false }],
  render: ({ defaultOpen }) => (
    <div style={{ width: 288, maxWidth: "100%" }}>
      <Collapsible key={String(defaultOpen)} defaultOpen={defaultOpen}>
        <CollapsibleTrigger className="wb-collapsible-row">
          <span>Inspect only · 3</span>
          <ChevronIcon size={14} />
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <p className="wb-collapsible-body">size · md, tone · neutral, open · false</p>
        </CollapsiblePanel>
      </Collapsible>
    </div>
  ),
  children: () => "<CollapsibleTrigger>Inspect only · 3<ChevronIcon size={14} /></CollapsibleTrigger><CollapsiblePanel>…</CollapsiblePanel>",
});

/** Collapsible's examples: closed, open at first with a fold inside, inline, and kept by its caller. */
export const COLLAPSIBLE_EXAMPLES = [
  <Example key="closed" title="Closed" width={288} note="Closed by default. Enter or Space opens it, and focus stays on the row. Closed, the panel is still in the page, so find in page opens it.">
    <Collapsible>
      <CollapsibleTrigger className="wb-collapsible-row">
        <span>Order details</span>
        <ChevronIcon size={14} />
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <p className="wb-collapsible-body">Still in the page while closed: find in page opens it.</p>
      </CollapsiblePanel>
    </Collapsible>
  </Example>,
  <Example key="open-at-first" title="Open at first" width={288} note="Not by default. `defaultOpen` opens it at first, when the Collapsible keeps its own state: the props an Instance shows but can't change, with the ones a library sets in a fold of their own.">
    <Collapsible defaultOpen>
      <CollapsibleTrigger className="wb-collapsible-row">
        <span>Inspect only · 3</span>
        <ChevronIcon size={14} />
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <div className="wb-collapsible-body">
          <Collapsible>
            <CollapsibleTrigger className="wb-collapsible-row wb-collapsible-small">
              <ChevronIcon size={14} />
              <span>1 set by the library</span>
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <p className="wb-collapsible-body">aria-expanded · false</p>
            </CollapsiblePanel>
          </Collapsible>
        </div>
      </CollapsiblePanel>
    </Collapsible>
  </Example>,
  <Example key="inline" title="Inline" width={288} note="Not by default: a trigger fills its row. `inline` sits it in a line of other words at its own width, as the scope's Instances do.">
    <Collapsible>
      <div className="wb-collapsible-line">
        <span>Reaches 4 of 4</span>
        <CollapsibleTrigger inline className="wb-collapsible-row">
          <span>4 Instances</span>
          <ChevronIcon size={14} />
        </CollapsibleTrigger>
      </div>
      <CollapsiblePanel>
        <p className="wb-collapsible-body">button.tsx:12, button.tsx:30, header.tsx:8, footer.tsx:21</p>
      </CollapsiblePanel>
    </Collapsible>
  </Example>,
  <Example key="kept-by-its-caller" title="Kept by its caller" width={288} note="The Collapsible keeps its own state unless given `open`. With `open` and `onOpenChange` its caller keeps it, and nothing opens until the caller passes the new `open`.">
    <KeptOpen>
      {(open, setOpen) => (
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger className="wb-collapsible-row">
            <span>Why flag previews are off</span>
            <ChevronIcon size={14} />
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <p className="wb-collapsible-body">{open ? "Opened by the caller’s state." : ""}</p>
          </CollapsiblePanel>
        </Collapsible>
      )}
    </KeptOpen>
  </Example>,
];
