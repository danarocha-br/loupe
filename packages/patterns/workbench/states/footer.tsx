import { Frame, States } from "@loupe/ui/workbench";
import { Popover } from "@loupe/ui";
import { useState } from "react";
import { CopySplit, PanelFooter, ResetAllConfirm } from "../../src/index.js";
import { FOOTER, FOOTER_EMPTY, RESET_ALL_LONG, RESET_ALL_SHORT, UNDO_OFFER, WORDS } from "../../src/samples.js";
import type { ResetAllView } from "../../src/view.js";
import { useSaid } from "./said.js";

/**
 * PanelFooter: two changes and a state held open, with the undo bar in its bar slot after Reset
 * all (↺ asks first; Undo takes the bar away) and the theme working; the undo bar drawn alone,
 * as it stands over the card; nothing changed, ↺ gone and nothing to copy; at 288 with
 * Copy split open; and the Reset all confirm drawn static where it stands, short, and long
 * enough that what it lists scrolls with its answers pinned.
 */
export function FooterStates() {
  const { say, Said } = useSaid();
  const [undo, setUndo] = useState<string | null>(UNDO_OFFER);
  const [confirm, setConfirm] = useState<ResetAllView | null>(null);
  const [dark, setDark] = useState(false);
  const split = (nothingToCopy: boolean, open = false) => (
    // The chevron is the details' trigger, as in the view: closed here, a press says so.
    <Popover open={false} onOpenChange={(next) => next && say("details")}>
      <CopySplit
        state="idle"
        busy={false}
        nothingToCopy={nothingToCopy ? WORDS.footer.nothingToCopy : null}
        open={open}
        words={WORDS.copy}
        onCopy={() => say("copy")}
      />
    </Popover>
  );
  const drawnOnly = { words: WORDS.footer, undo: null, theme: "light", onResetAll() {}, onConfirm() {}, onUndo() {}, onTheme() {} } as const;
  return (
    <States>
      <Frame title="PanelFooter: two changes, a state held open, the undo bar after Reset all">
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
          copy={split(false)}
        />
      </Frame>
      <Frame title="PanelFooter: the undo bar over the card, after a reset dropped all there was">
        <PanelFooter {...drawnOnly} footer={FOOTER_EMPTY} undo={UNDO_OFFER} copy={split(true)} />
      </Frame>
      <Frame title="PanelFooter: no changes, nothing to reset or copy">
        <PanelFooter {...drawnOnly} footer={FOOTER_EMPTY} copy={split(true)} />
      </Frame>
      <Frame title="PanelFooter at 288, Copy split open" width={288}>
        <PanelFooter {...drawnOnly} footer={FOOTER} copy={split(false, true)} />
      </Frame>
      <Frame title="ResetAllConfirm: changes, a state held open and a record held for review, standing over the footer" width={360}>
        <div className="wb-confirm-stage">
          <ResetAllConfirm static confirm={RESET_ALL_SHORT} words={WORDS.footer} />
        </div>
      </Frame>
      <Frame title="ResetAllConfirm, long: what it lists scrolls inside the box, its answers pinned" width={360}>
        <div className="wb-confirm-stage">
          <ResetAllConfirm static confirm={RESET_ALL_LONG} words={WORDS.footer} />
        </div>
      </Frame>
      <Said />
    </States>
  );
}
