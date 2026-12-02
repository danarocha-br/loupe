import { useRef, useState } from "react";
import { AlertDialog, AlertDialogClose, Button } from "../../src/index.js";
import { Frame, States } from "../shell/frame.js";

const HEADING = "Discard these drafts?";
const SENTENCE = "2 drafts and 1 note go back to their last saved copy.";

/** What it lists: a few lines, or enough to scroll. */
function Lines({ count }: { count: number }) {
  return (
    <ul className="wb-dialog-list">
      {Array.from({ length: count }, (_, at) => (
        <li key={at}>{at % 3 === 2 ? `Note ${at + 1}` : `Draft ${at + 1}`}</li>
      ))}
    </ul>
  );
}

const ANSWERS = (
  <>
    <AlertDialogClose>Cancel</AlertDialogClose>
    <AlertDialogClose look="primary" value="confirm">
      Discard
    </AlertDialogClose>
  </>
);

/**
 * AlertDialog's states: opened by a press, modal over the whole page; and open as it is
 * drawn, static in a stage that stands in for the window, short and long enough to scroll,
 * without `inert` or a focus move, so the page around it stays usable.
 */
export function AlertDialogStates() {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <States>
      <Frame title="Opens on Cancel and makes the page inert; Escape or an answer closes it, and focus goes back to what opened it">
        <div className="wb-line">
          <Button ref={opener} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
            Discard drafts
          </Button>
        </div>
        <AlertDialog open={open} onOpenChange={setOpen} heading={HEADING} sentence={SENTENCE} returnFocus={opener} actions={ANSWERS}>
          <Lines count={3} />
        </AlertDialog>
      </Frame>
      <Frame title="Open: standing where its caller puts it, here at the window's foot" width="fluid">
        <div className="wb-dialog-stage">
          <AlertDialog static open onOpenChange={() => {}} heading={HEADING} sentence={SENTENCE} actions={ANSWERS}>
            <Lines count={3} />
          </AlertDialog>
        </div>
      </Frame>
      <Frame title="Open, long: what it lists scrolls inside the box, and the answers stay pinned" width="fluid">
        <div className="wb-dialog-stage">
          <AlertDialog static open onOpenChange={() => {}} heading={HEADING} sentence={SENTENCE} actions={ANSWERS} className="wb-dialog-capped">
            <Lines count={14} />
          </AlertDialog>
        </div>
      </Frame>
    </States>
  );
}
