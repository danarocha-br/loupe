import { type ReactNode, useState } from "react";
import { ChevronIcon, Fold, FoldPanel, FoldTrigger } from "../../src/index.js";
import { Example, playground } from "../shell/doc.js";

/** Keeps an open state as a caller would, and hands it to its children: the Code tab shows the Fold as its caller writes it. */
function KeptOpen({ children }: { children(open: boolean, setOpen: (open: boolean) => void): ReactNode }) {
  const [open, setOpen] = useState(false);
  return children(open, setOpen);
}

/** A Fold the reader opens at first or not. Drawn again when `defaultOpen` changes, since it is read once. */
export const FOLD_PLAYGROUND = playground<{ defaultOpen: boolean }>({
  name: "Fold",
  controls: [{ prop: "defaultOpen", values: [false, true], default: false }],
  render: ({ defaultOpen }) => (
    <div style={{ width: 288, maxWidth: "100%" }}>
      <Fold key={String(defaultOpen)} defaultOpen={defaultOpen}>
        <FoldTrigger className="wb-fold-row">
          <span>Inspect only · 3</span>
          <ChevronIcon size={14} />
        </FoldTrigger>
        <FoldPanel>
          <p className="wb-fold-body">size · md, tone · neutral, open · false</p>
        </FoldPanel>
      </Fold>
    </div>
  ),
  children: () => "<FoldTrigger>Inspect only · 3<ChevronIcon size={14} /></FoldTrigger><FoldPanel>…</FoldPanel>",
});

/** Fold's examples: closed, open at first with a fold inside, inline, and kept by its caller. */
export const FOLD_EXAMPLES = [
  <Example key="closed" title="Closed" width={288} note="Closed by default. Enter or Space opens it, and focus stays on the row. Closed, the panel is still in the page, so find in page opens it.">
    <Fold>
      <FoldTrigger className="wb-fold-row">
        <span>Order details</span>
        <ChevronIcon size={14} />
      </FoldTrigger>
      <FoldPanel>
        <p className="wb-fold-body">Still in the page while closed: find in page opens it.</p>
      </FoldPanel>
    </Fold>
  </Example>,
  <Example key="open-at-first" title="Open at first" width={288} note="Not by default. `defaultOpen` opens it at first, when the Fold keeps its own state: the props an Instance shows but can't change, with the ones a library sets in a fold of their own.">
    <Fold defaultOpen>
      <FoldTrigger className="wb-fold-row">
        <span>Inspect only · 3</span>
        <ChevronIcon size={14} />
      </FoldTrigger>
      <FoldPanel>
        <div className="wb-fold-body">
          <Fold>
            <FoldTrigger className="wb-fold-row wb-fold-small">
              <ChevronIcon size={14} />
              <span>1 set by the library</span>
            </FoldTrigger>
            <FoldPanel>
              <p className="wb-fold-body">aria-expanded · false</p>
            </FoldPanel>
          </Fold>
        </div>
      </FoldPanel>
    </Fold>
  </Example>,
  <Example key="inline" title="Inline" width={288} note="Not by default: a trigger fills its row. `inline` sits it in a line of other words at its own width, as the scope's Instances do.">
    <Fold>
      <div className="wb-fold-line">
        <span>Reaches 4 of 4</span>
        <FoldTrigger inline className="wb-fold-row">
          <span>4 Instances</span>
          <ChevronIcon size={14} />
        </FoldTrigger>
      </div>
      <FoldPanel>
        <p className="wb-fold-body">button.tsx:12, button.tsx:30, header.tsx:8, footer.tsx:21</p>
      </FoldPanel>
    </Fold>
  </Example>,
  <Example key="kept-by-its-caller" title="Kept by its caller" width={288} note="The Fold keeps its own state unless given `open`. With `open` and `onOpenChange` its caller keeps it, and nothing opens until the caller passes the new `open`.">
    <KeptOpen>
      {(open, setOpen) => (
        <Fold open={open} onOpenChange={setOpen}>
          <FoldTrigger className="wb-fold-row">
            <span>Why flag previews are off</span>
            <ChevronIcon size={14} />
          </FoldTrigger>
          <FoldPanel>
            <p className="wb-fold-body">{open ? "Opened by the caller’s state." : ""}</p>
          </FoldPanel>
        </Fold>
      )}
    </KeptOpen>
  </Example>,
];
