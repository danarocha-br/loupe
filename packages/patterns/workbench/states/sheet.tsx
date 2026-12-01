import { Button, Card, CardHead } from "@loupe/ui";
import { Frame, States, useFrameTheme } from "@loupe/ui/workbench";
import { useEffect, useRef, useState } from "react";
import { PanelFooter, PanelHeader, Sheet, StatusStrip, type StatusStripProps } from "../../src/index.js";
import type { SheetMode } from "../../src/view.js";
import { FOOTER_EMPTY, HEADER_PAGE, SHEET_WIDTH, WORDS } from "../../src/samples.js";

/**
 * The Sheet, in stages that stand in for the window, as the Panel draws it: its header and
 * footer stay in every one. Docked, it runs the stage's height; Peek sees through it, Float
 * puts it over the page, and Hide closes it. Open stands in for the pill: while the sheet
 * closes it takes the focus Hide had (the sheet is inert then), and opening gives it back to
 * Hide. Floating, drawn as it is, it hugs its content.
 *
 * Each sheet is a region named "Loupe" in the Toolbar. Here the page draws several, in two
 * themes, so each takes a name of its own, its state's and its theme's.
 */
export function SheetStates() {
  const [peeking, setPeeking] = useState(false);
  const [mode, setMode] = useState<SheetMode>("docked");
  const [closing, setClosing] = useState(false);
  const theme = useFrameTheme();
  const line = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // Where focus goes once the sheet has closed or opened: set by the control that did it, so a first draw moves nothing.
  const focusNext = useRef<"open" | "hide" | null>(null);
  useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (next === "open") line.current?.querySelector<HTMLElement>("[data-open]")?.focus();
    if (next === "hide") stage.current?.querySelector<HTMLElement>(`[title="${WORDS.header.hide.title}"]`)?.focus();
  }, [closing]);
  const hide = () => {
    focusNext.current = "open";
    setClosing(true);
  };
  const open = () => {
    focusNext.current = "hide";
    setClosing(false);
  };
  return (
    <States>
      <Frame title="Sheet: docked, the stage's height, its header, a card in the middle, its footer; Peek to see through, Float it over the page, or Hide it">
        <div className="wb-line" ref={line}>
          <Button size="small" onClick={() => setPeeking(!peeking)}>
            {peeking ? "Stop peeking" : "Peek"}
          </Button>
          <Button size="small" onClick={() => setMode(mode === "docked" ? "floating" : "docked")}>
            {mode === "docked" ? "Float" : "Dock"}
          </Button>
          {/* Closing, the sheet is inert: it opens again from here. */}
          {closing && (
            <Button size="small" data-open="" onClick={open}>
              Open
            </Button>
          )}
        </div>
        <div className="wb-stage wb-stage-sheet" ref={stage}>
          <SampleSheet mode={mode} peeking={peeking} closing={closing} label={`${WORDS.sheet.label}, ${theme}`} onHide={hide} strip={mode === "docked" ? WORDS.header.strip.marksHidden : WORDS.header.strip.covered} />
        </div>
      </Frame>
      <Frame title="Sheet: floating, hugging its content">
        <div className="wb-stage wb-stage-sheet">
          <SampleSheet mode="floating" peeking={false} closing={false} label={`${WORDS.sheet.label}, floating, ${theme}`} onHide={() => {}} strip={null} />
        </div>
      </Frame>
    </States>
  );
}

type SampleSheetProps = {
  mode: SheetMode;
  peeking: boolean;
  closing: boolean;
  label: string;
  onHide(): void;
  strip: StatusStripProps["parts"];
};

/** A sheet as the Panel draws it: its header and strip, a card in the middle, its footer. */
function SampleSheet({ mode, peeking, closing, label, onHide, strip }: SampleSheetProps) {
  return (
    <Sheet
      mode={mode}
      peeking={peeking}
      closing={closing}
      width={SHEET_WIDTH - 40}
      words={{ ...WORDS.sheet, label }}
      header={
        <>
          <PanelHeader page={HEADER_PAGE} mode="one" armed={false} marksHidden={false} words={WORDS.header} onTool={() => {}} onMarks={() => {}} onHide={onHide} />
          <StatusStrip parts={strip} />
        </>
      }
      footer={<PanelFooter footer={FOOTER_EMPTY} words={WORDS.footer} undo={null} theme="light" onResetAll={() => {}} onUndo={() => {}} onTheme={() => {}} copy={null} />}
    >
      <Card>
        <CardHead>
          <h3>A card</h3>
        </CardHead>
      </Card>
    </Sheet>
  );
}
