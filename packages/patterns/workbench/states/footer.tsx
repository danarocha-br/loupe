import { Popover } from "@loupe/ui";
import { Example } from "@loupe/ui/workbench";
import { useState } from "react";
import { CopySplit, PanelFooter, ResetAllConfirm } from "../../src/index.js";
import { FOOTER, FOOTER_EMPTY, RESET_ALL_LONG, RESET_ALL_SHORT, UNDO_OFFER, WORDS } from "../../src/samples.js";
import type { ResetAllView } from "../../src/view.js";
import { Said, say } from "./said.js";

/** The footer's Copy. The chevron is the details' trigger, as in the view: closed here, a press says so. */
function Copy({ nothingToCopy = false, open = false }: { nothingToCopy?: boolean; open?: boolean }) {
  return (
    <Popover open={false} onOpenChange={(next) => next && say("details")}>
      <CopySplit state="idle" busy={false} nothingToCopy={nothingToCopy ? WORDS.footer.nothingToCopy : null} open={open} words={WORDS.copy} onCopy={() => say("copy")} />
    </Popover>
  );
}

/** A footer that is only drawn: its buttons do nothing. */
const DRAWN = { words: WORDS.footer, undo: null, theme: "light", onResetAll() {}, onConfirm() {}, onUndo() {}, onTheme() {} } as const;

/** A footer whose Reset all asks, whose Undo takes its bar away, and whose theme works. */
function Live() {
  const [undo, setUndo] = useState<string | null>(UNDO_OFFER);
  const [confirm, setConfirm] = useState<ResetAllView | null>(null);
  const [dark, setDark] = useState(false);
  return (
    <PanelFooter
      footer={{ ...FOOTER, confirm }}
      words={WORDS.footer}
      undo={undo}
      theme={dark ? "dark" : "light"}
      onResetAll={() => setConfirm(RESET_ALL_SHORT)}
      onConfirm={(reset) => {
        setConfirm(null);
        if (reset) setUndo(UNDO_OFFER);
      }}
      onUndo={() => setUndo(null)}
      onTheme={() => setDark(!dark)}
      copy={<Copy />}
    />
  );
}

/** PanelFooter's examples, with the undo bar in its slot and the Reset all confirm. */
export const FOOTER_EXAMPLES = [
  <Example key="changes-and-undo" title="Changes and undo" note="Two changes, a state held open and the undo bar after Reset all. ↺ asks first, Undo takes the bar away, and the theme works.">
    <Live />
    <Said />
  </Example>,
  <Example key="undo-over-the-card" title="Undo over the card" note="After a reset dropped all there was.">
    <PanelFooter {...DRAWN} footer={FOOTER_EMPTY} undo={UNDO_OFFER} copy={<Copy nothingToCopy />} />
    <Said />
  </Example>,
  <Example key="no-changes" title="No changes" note="Nothing to reset or copy.">
    <PanelFooter {...DRAWN} footer={FOOTER_EMPTY} copy={<Copy nothingToCopy />} />
    <Said />
  </Example>,
  <Example key="copy-open" title="Copy open at 288" note="Copy's split open." width={288}>
    <PanelFooter {...DRAWN} footer={FOOTER} copy={<Copy open />} />
    <Said />
  </Example>,
  <Example key="reset-all" title="Reset all confirm" note="Changes, a state held open and a record held for review, standing over the footer." width={360}>
    <div className="wb-confirm-stage">
      <ResetAllConfirm static confirm={RESET_ALL_SHORT} words={WORDS.footer} />
    </div>
  </Example>,
  <Example key="reset-all-long" title="Long Reset all confirm" note="What it lists scrolls inside the box, its answers pinned." width={360}>
    <div className="wb-confirm-stage">
      <ResetAllConfirm static confirm={RESET_ALL_LONG} words={WORDS.footer} />
    </div>
  </Example>,
];
