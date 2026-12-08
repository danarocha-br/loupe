import { Frame, States } from "@loupe/ui/workbench";
import { Popover } from "@loupe/ui";
import { useState } from "react";
import { CopySplit, type CopyState, CopyToast, DetailsForm, NotCopied, PanelFooter } from "../../src/index.js";
import { COPIED_TITLE, FOOTER, REFUSED, UNDO_OFFER, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/**
 * Copy Proposal's parts: the copy button round at rest and split in play, in each state, the
 * toast in the footer's bar slot as a copy lands, alone and stacked over an undo bar, the
 * details form in a card as the popover draws it, without the popover, and the refused card on
 * the middle's grey, as it stands at the top of the middle. Its state machine is the view's:
 * here each part is drawn. A split frame passes `open`, so it stands without a pointer over it;
 * a round one stays round until one is.
 */
export function CopyFlowStates() {
  const { say, Said } = useSaid();
  const [title, setTitle] = useState("");
  const [designer, setDesigner] = useState("");
  const [missing, setMissing] = useState(true);
  const split = (state: CopyState, { open = false, nothingToCopy = false } = {}) => (
    // The chevron is the details' trigger, as in the view: closed here, a press says so.
    <Popover open={false} onOpenChange={(next) => next && say("details")}>
      <CopySplit
        state={state}
        busy={false}
        nothingToCopy={nothingToCopy ? WORDS.footer.nothingToCopy : null}
        open={open}
        words={WORDS.copy}
        onCopy={() => say(`copy (${state})`)}
      />
    </Popover>
  );
  // The footer as a copy lands: the tick on Copy, and the toast in its bar slot.
  const landed = {
    footer: FOOTER,
    words: WORDS.footer,
    theme: "light",
    toast: <CopyToast title={COPIED_TITLE} words={WORDS.copy} />,
    copy: split("copied"),
    onResetAll() {},
    onConfirm() {},
    onUndo: () => say("undo"),
    onTheme() {},
  } as const;
  return (
    <States>
      <Frame title="CopySplit: round, at rest">
        <div className="wb-line">{split("idle")}</div>
      </Frame>
      <Frame title="CopySplit: split, while the details or a refusal stand">
        <div className="wb-line">{split("idle", { open: true })}</div>
      </Frame>
      <Frame title="CopySplit: the tick after a copy, round and split">
        <div className="wb-line">{split("copied")}</div>
        <div className="wb-line">{split("copied", { open: true })}</div>
      </Frame>
      <Frame title="CopySplit: the warning while a refusal stands">
        <div className="wb-line">{split("failed", { open: true })}</div>
      </Frame>
      <Frame title="CopySplit: nothing to copy">
        <div className="wb-line">{split("idle", { nothingToCopy: true })}</div>
      </Frame>
      <Frame title="CopyToast: in the footer's bar slot as a copy lands">
        <PanelFooter {...landed} undo={null} />
      </Frame>
      <Frame title="CopyToast: stacked above the undo bar, never over it">
        <PanelFooter {...landed} undo={UNDO_OFFER} />
      </Frame>
      <Frame title="DetailsForm: copied with no title, until one is typed">
        <div className="wb-popover">
          <DetailsForm
            title={title}
            designer={designer}
            missing={missing}
            busy={false}
            words={WORDS.copy}
            onTitle={(next) => {
              setTitle(next);
              if (next.trim() !== "") setMissing(false);
            }}
            onDesigner={setDesigner}
            onSubmit={() => (title.trim() === "" ? setMissing(true) : say(`copy "${title}" by ${designer || "—"}`))}
          />
        </div>
      </Frame>
      <Frame title="NotCopied: the refused card at the top of the middle, with the Proposal's text">
        <div className="wb-middle-top">
          <NotCopied
            said={WORDS.copy.notCopiedText(REFUSED.reason, true)}
            text={REFUSED.text}
            busy={false}
            words={WORDS.copy}
            onRetry={() => say("try again")}
            onClose={() => say("close")}
          />
        </div>
      </Frame>
      <Frame title="NotCopied: the refused card without the Proposal's text">
        <div className="wb-middle-top">
          <NotCopied said={REFUSED.reason} text="" busy={false} words={WORDS.copy} onRetry={() => say("try again")} onClose={() => say("close")} />
        </div>
      </Frame>
      <Said />
    </States>
  );
}
