import { type FocusEvent, useRef, useState } from "react";
import { Button, Field, Popover, PopoverPanel } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

/**
 * Popover's states: over a footer, opened by a press; and open as it is drawn, without one.
 */
export function PopoverStates() {
  const [open, setOpen] = useState(false);
  const footer = useRef<HTMLDivElement>(null);
  const toggles = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [name, setName] = useState("");
  return (
    <States>
      <Frame title="Escape or a press outside closes it; focus goes back to what opened it">
        <div ref={footer} className="wb-footer">
          <div ref={toggles} className="wb-line">
            <Button ref={opener} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
              Details
            </Button>
          </div>
        </div>
        <Popover open={open} onOpenChange={setOpen} inside={toggles}>
          <PopoverPanel label="Details" anchor={footer} returnFocus={opener}>
            <div className="wb-states">
              <Field label="Name" optional="optional" value={name} onValueChange={setName} />
              <Button look="primary" onClick={() => setOpen(false)}>
                Done
              </Button>
            </div>
          </PopoverPanel>
        </Popover>
      </Frame>
      <OpenAtFirst />
    </States>
  );
}

/**
 * A popover open from the first draw, over its footer: nothing closes it.
 * Drawn without the focus move an opening makes: it holds nothing to focus, so the box takes
 * it as it opens and hands it straight back to what had it (nothing, as the page loads), so
 * the reader keeps their place, the page's frames don't fight for it, and neither theme draws
 * a ring the other lacks.
 */
function OpenAtFirst() {
  const footer = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const letGo = (event: FocusEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement && event.target.matches("[data-popover]"))) return;
    const from = event.relatedTarget;
    if (from instanceof HTMLElement) from.focus({ preventScroll: true });
    else event.target.blur();
  };
  return (
    <Frame title="Open: over what opened it, as wide as it less 8px a side">
      <div className="wb-popover-room">
        <div ref={footer} className="wb-footer">
          <div className="wb-line">
            <Button ref={opener} aria-expanded aria-haspopup="dialog">
              Details
            </Button>
          </div>
        </div>
      </div>
      <div onFocus={letGo}>
        <Popover open onOpenChange={() => {}}>
          <PopoverPanel label="Details, open" anchor={footer} returnFocus={opener}>
            <p className="wb-popover-text">Copy Proposal's details stand here, over the footer.</p>
          </PopoverPanel>
        </Popover>
      </div>
    </Frame>
  );
}
