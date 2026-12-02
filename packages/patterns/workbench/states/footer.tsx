import { Frame, States } from "@loupe/ui/workbench";
import { useState } from "react";
import { CopySplit, PanelFooter } from "../../src/index.js";
import { FOOTER, FOOTER_EMPTY, UNDO_OFFER, WORDS } from "../../src/samples.js";
import { useSaid } from "./said.js";

/** PanelFooter: two changes and a state held open, with the undo offer after Reset all and the theme working; nothing changed, ↺ gone and nothing to copy; and at 288 with Copy split open. */
export function FooterStates() {
  const { say, Said } = useSaid();
  const [undo, setUndo] = useState<string | null>(UNDO_OFFER);
  const [dark, setDark] = useState(false);
  const split = (nothingToCopy: boolean, open = false) => (
    <CopySplit
      state="idle"
      busy={false}
      nothingToCopy={nothingToCopy ? WORDS.footer.nothingToCopy : null}
      expanded={false}
      open={open}
      words={WORDS.copy}
      onCopy={() => say("copy")}
      onDetails={() => say("details")}
    />
  );
  return (
    <States>
      <Frame title="PanelFooter: two changes, a state held open, the undo offer after Reset all">
        <PanelFooter
          footer={FOOTER}
          words={WORDS.footer}
          undo={undo}
          theme={dark ? "dark" : "light"}
          onResetAll={() => setUndo(UNDO_OFFER)}
          onUndo={() => setUndo(null)}
          onTheme={() => setDark(!dark)}
          copy={split(false)}
        />
      </Frame>
      <Frame title="PanelFooter: no changes, nothing to reset or copy">
        <PanelFooter footer={FOOTER_EMPTY} words={WORDS.footer} undo={null} theme="light" onResetAll={() => {}} onUndo={() => {}} onTheme={() => {}} copy={split(true)} />
      </Frame>
      <Frame title="PanelFooter at 288, Copy split open: the count's words wrap beside it" width={288}>
        <PanelFooter footer={FOOTER} words={WORDS.footer} undo={null} theme="light" onResetAll={() => {}} onUndo={() => {}} onTheme={() => {}} copy={split(false, true)} />
      </Frame>
      <Said />
    </States>
  );
}
