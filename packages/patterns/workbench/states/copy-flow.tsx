import { Popover } from "@loupe/ui";
import { Example, Variants } from "@loupe/ui/workbench";
import { useState } from "react";
import { CopySplit, type CopyState, CopyToast, DetailsForm, NotCopied, PanelFooter } from "../../src/index.js";
import { COPIED_TITLE, FOOTER, REFUSED, UNDO_OFFER, WORDS } from "../../src/samples.js";
import { Said, say } from "./said.js";

/** The copy button in a state. `open` draws it split without a pointer over it. */
function Split({ state = "idle", open = false, nothingToCopy = false }: { state?: CopyState; open?: boolean; nothingToCopy?: boolean }) {
  return (
    // The chevron is the details' trigger, as in the view: closed here, a press says so.
    <Popover open={false} onOpenChange={(next) => next && say("details")}>
      <CopySplit state={state} busy={false} nothingToCopy={nothingToCopy ? WORDS.footer.nothingToCopy : null} open={open} words={WORDS.copy} onCopy={() => say(`copy (${state})`)} />
    </Popover>
  );
}

/** The footer as a copy lands: the tick on Copy, and the toast in its bar slot. */
function Landed({ undo }: { undo: string | null }) {
  return (
    <PanelFooter
      footer={FOOTER}
      words={WORDS.footer}
      theme="light"
      undo={undo}
      toast={<CopyToast title={COPIED_TITLE} words={WORDS.copy} />}
      copy={<Split state="copied" />}
      onResetAll={() => {}}
      onConfirm={() => {}}
      onUndo={() => say("undo")}
      onTheme={() => {}}
    />
  );
}

/** The details form, holding what is typed. */
function Details() {
  const [title, setTitle] = useState("");
  const [designer, setDesigner] = useState("");
  const [missing, setMissing] = useState(true);
  return (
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
  );
}

/** Copy Proposal's parts. Its state machine is the view's: here each part is drawn. */
export const COPY_FLOW_EXAMPLES = [
  <Example key="copy-button" title="Copy button" note="At rest; split, while the details or a refusal stand; the tick after a copy, closed and split; the warning while a refusal stands; and with nothing to copy.">
    <Variants>
      <Split />
      <Split open />
      <Split state="copied" />
      <Split state="copied" open />
      <Split state="failed" open />
      <Split nothingToCopy />
    </Variants>
    <Said />
  </Example>,
  <Example key="toast" title="Toast" note="In the footer's bar slot as a copy lands.">
    <Landed undo={null} />
    <Said />
  </Example>,
  <Example key="toast-over-undo" title="Toast over undo" note="Stacked above the undo bar, never over it.">
    <Landed undo={UNDO_OFFER} />
    <Said />
  </Example>,
  <Example key="details" title="Details form" note="Copied with no title, until one is typed. Drawn in a card, as the popover draws it.">
    <Details />
    <Said />
  </Example>,
  <Example key="refused" title="Refused" note="The card at the top of the middle, with the Proposal's text to copy by hand.">
    <div className="wb-middle-top">
      <NotCopied said={WORDS.copy.notCopiedText(REFUSED.reason, true)} text={REFUSED.text} busy={false} words={WORDS.copy} onRetry={() => say("try again")} onClose={() => say("close")} />
    </div>
    <Said />
  </Example>,
  <Example key="refused-without-text" title="Refused without text" note="The same card when there is no Proposal text to show.">
    <div className="wb-middle-top">
      <NotCopied said={REFUSED.reason} text="" busy={false} words={WORDS.copy} onRetry={() => say("try again")} onClose={() => say("close")} />
    </div>
    <Said />
  </Example>,
];
