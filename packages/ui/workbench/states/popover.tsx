import { type FocusEvent, type ReactNode, type RefObject, useRef, useState } from "react";
import { Button, variantAttributes, Popover, PopoverPanel, PopoverTrigger } from "../../src/index.js";
import { Example } from "../shell/doc.js";

type Kept = {
  open: boolean;
  setOpen(open: boolean): void;
  /** What the box stands over. */
  footer: RefObject<HTMLDivElement | null>;
  /** What focus goes back to. */
  opener: RefObject<HTMLButtonElement | null>;
};

/** What a caller keeps for its popover, the state and the footer it stands over, handed to what it draws. */
function WithOpen({ children }: { children(kept: Pick<Kept, "open" | "setOpen" | "footer">): ReactNode }) {
  const [open, setOpen] = useState(false);
  const footer = useRef<HTMLDivElement>(null);
  return children({ open, setOpen, footer });
}

/**
 * A popover open from the first draw, over its footer: nothing closes it.
 * Drawn without the focus move an opening makes: it holds nothing to focus, so the box takes
 * it as it opens and hands it straight back to what had it (nothing, as the page loads), so
 * the reader keeps their place, the page's frames don't fight for it, and neither theme draws
 * a ring the other lacks.
 */
function HeldOpen({ children }: { children(kept: Pick<Kept, "footer" | "opener">): ReactNode }) {
  const footer = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const letGo = (event: FocusEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement && event.target.matches("[data-popover]"))) return;
    const from = event.relatedTarget;
    if (from instanceof HTMLElement) from.focus({ preventScroll: true });
    else event.target.blur();
  };
  return <div onFocus={letGo}>{children({ footer, opener })}</div>;
}

/** Popover's examples: opened by a press, and open as it is drawn. */
export const POPOVER_EXAMPLES = [
  <Example
    key="open-and-close"
    title="Open and close"
    width={360}
    note="Closed by default: the caller keeps `open`. `PopoverTrigger` opens and closes it over the footer, and sets its `aria-expanded` and `aria-controls`; Escape, a press outside or focus leaving it closes it. Escape, or the trigger, puts focus back on the trigger; a press outside or Tab out leaves it where it went. The trigger is a plain button: its variant is the caller's, here Button's `soft` through `variantAttributes`."
  >
    <WithOpen>
      {({ open, setOpen, footer }) => (
        <Popover open={open} onOpenChange={setOpen}>
          <div className="wb-popover-room">
            <div ref={footer} className="wb-footer">
              <div className="wb-line">
                <PopoverTrigger {...variantAttributes({})}>Details</PopoverTrigger>
              </div>
            </div>
          </div>
          <PopoverPanel anchor={footer}>
            <div className="wb-states">
              <p className="wb-popover-text">Copy Proposal's details stand here, over the footer.</p>
              <Button variant="primary" onClick={() => setOpen(false)}>
                Done
              </Button>
            </div>
          </PopoverPanel>
        </Popover>
      )}
    </WithOpen>
  </Example>,
  <Example
    key="open"
    title="Open"
    width={360}
    note="Over its `anchor`: 10px above it, as wide as it less 8px a side, centred; below it where there's no room above. Drawn open here from the first draw, so nothing closes it."
  >
    <HeldOpen>
      {({ footer, opener }) => (
        <>
          <div className="wb-popover-room">
            <div ref={footer} className="wb-footer">
              <div className="wb-line">
                <Button ref={opener} aria-expanded aria-haspopup="dialog">
                  Details
                </Button>
              </div>
            </div>
          </div>
          <Popover open onOpenChange={() => {}}>
            <PopoverPanel label="Details, open" anchor={footer} returnFocus={opener}>
              <p className="wb-popover-text">Copy Proposal's details stand here, over the footer.</p>
            </PopoverPanel>
          </Popover>
        </>
      )}
    </HeldOpen>
  </Example>,
];
