import { type ReactNode, type RefObject, useRef, useState } from "react";
import { AlertDialog, AlertDialogClose, Button } from "../../src/index.js";
import { Example, playground } from "../shell/doc.js";

/** What it lists, long enough to scroll in a capped box. */
function DraftList({ count }: { count: number }) {
  return (
    <ul className="wb-dialog-list">
      {Array.from({ length: count }, (_, at) => (
        <li key={at}>{at % 3 === 2 ? `Note ${at + 1}` : `Draft ${at + 1}`}</li>
      ))}
    </ul>
  );
}

/** What a caller keeps for its dialog, the state and the opener focus goes back to, handed to what it draws. */
function WithOpen({ children }: { children(open: boolean, setOpen: (open: boolean) => void, opener: RefObject<HTMLButtonElement | null>): ReactNode }) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return children(open, setOpen, opener);
}

/** Each question the Playground asks: the sentence that says what answering it does, its answer, and the control that opens it. */
const QUESTIONS: Record<string, { sentence: string; answer: string; opener: string }> = {
  "Discard these drafts?": { sentence: "2 drafts and 1 note go back to their last saved copy.", answer: "Discard", opener: "Discard drafts" },
  "Delete these drafts?": { sentence: "2 drafts and 1 note are deleted, with no copy kept.", answer: "Delete", opener: "Delete drafts" },
};

type PlaygroundProps = { heading: string; static: boolean };

/**
 * An AlertDialog whose question the reader presses, live behind its opener or drawn static in
 * a stage that stands in for the window. Its sentence and answer follow its question.
 */
export const ALERT_DIALOG_PLAYGROUND = playground<PlaygroundProps>({
  name: "AlertDialog",
  controls: [
    { prop: "heading", values: Object.keys(QUESTIONS), default: "Discard these drafts?", required: true },
    { prop: "static", values: [false, true], default: false },
  ],
  render: ({ heading, static: drawn }) => {
    const { sentence, answer, opener: words } = QUESTIONS[heading] ?? { sentence: "", answer: "Discard", opener: "Discard drafts" };
    const actions = (
      <>
        <AlertDialogClose>Cancel</AlertDialogClose>
        <AlertDialogClose variant="primary" value="confirm">
          {answer}
        </AlertDialogClose>
      </>
    );
    return drawn ? (
      <div className="wb-dialog-stage" style={{ width: 360 }}>
        <AlertDialog static heading={heading} sentence={sentence} actions={actions}>
          <DraftList count={3} />
        </AlertDialog>
      </div>
    ) : (
      <WithOpen>
        {(open, setOpen, opener) => (
          <>
            <Button ref={opener} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
              {words}
            </Button>
            <AlertDialog open={open} onOpenChange={setOpen} heading={heading} sentence={sentence} returnFocus={opener} actions={actions}>
              <DraftList count={3} />
            </AlertDialog>
          </>
        )}
      </WithOpen>
    );
  },
  children: () => "<ul>…</ul>",
});

/**
 * AlertDialog's examples: opened by a press, modal over the whole page; and open as it is
 * drawn, static in a stage that stands in for the window, as wide as the sheet, short and
 * long enough to scroll, without `inert` or a focus move, so the page around it stays usable.
 */
export const ALERT_DIALOG_EXAMPLES = [
  <Example
    key="open-and-close"
    title="Open and close"
    note="Closed by default: the caller keeps `open`. It opens on Cancel, the least destructive answer, and makes the page inert; Escape or an answer closes it, and focus goes back to `returnFocus`. A press outside does nothing."
  >
    <WithOpen>
      {(open, setOpen, opener) => (
        <>
          <Button ref={opener} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
            Discard drafts
          </Button>
          <AlertDialog
            open={open}
            onOpenChange={setOpen}
            heading="Discard these drafts?"
            sentence="2 drafts and 1 note go back to their last saved copy."
            returnFocus={opener}
            actions={
              <>
                <AlertDialogClose>Cancel</AlertDialogClose>
                <AlertDialogClose variant="primary" value="confirm">
                  Discard
                </AlertDialogClose>
              </>
            }
          >
            <DraftList count={3} />
          </AlertDialog>
        </>
      )}
    </WithOpen>
  </Example>,
  <Example
    key="static"
    title="Static"
    width={360}
    note="Live by default. `static` draws it open as it stands, nothing made inert and no focus moved: here at the foot of a stage that stands in for the window, where its caller's class would place it."
  >
    <div className="wb-dialog-stage">
      <AlertDialog
        static
        heading="Discard these drafts?"
        sentence="2 drafts and 1 note go back to their last saved copy."
        actions={
          <>
            <AlertDialogClose>Cancel</AlertDialogClose>
            <AlertDialogClose variant="primary" value="confirm">
              Discard
            </AlertDialogClose>
          </>
        }
      >
        <DraftList count={3} />
      </AlertDialog>
    </div>
  </Example>,
  <Example
    key="long"
    title="Long"
    width={360}
    note="Its box grows with what it lists until its caller caps it. Capped, what it lists scrolls inside the box, a tab stop while it does, and the answers stay pinned at its foot."
  >
    <div className="wb-dialog-stage">
      <AlertDialog
        static
        className="wb-dialog-capped"
        heading="Discard these drafts?"
        sentence="2 drafts and 1 note go back to their last saved copy."
        actions={
          <>
            <AlertDialogClose>Cancel</AlertDialogClose>
            <AlertDialogClose variant="primary" value="confirm">
              Discard
            </AlertDialogClose>
          </>
        }
      >
        <DraftList count={14} />
      </AlertDialog>
    </div>
  </Example>,
];
