import { Button, Card, CardHead } from "@loupe/ui";
import { Frame, States, useFrameTheme } from "@loupe/ui/workbench";
import { useEffect, useRef, useState } from "react";
import { PanelFooter, PanelHeader, Sheet, type SheetMode, StatusStrip, type StatusStripProps } from "../../src/index.js";
import { FOOTER_EMPTY, HEADER_PAGE, SHEET_OUTER_WIDTH, STRIP_COVERED, STRIP_MARKS_HIDDEN, WORDS } from "../../src/samples.js";

/**
 * The Sheet, in stages that stand in for the window, as the Panel draws it, at its own width
 * (360): its header and footer stay in every one. Docked, it runs the stage's height; Peek sees through it, Float
 * panel, in its header, puts it over the page and back, its height moving between the two, and Hide closes it. Open stands in for the pill: while the sheet
 * closes it takes the focus Hide had (the sheet is inert then), and opening gives it back to
 * Hide. Each state Float and Hide reach is also drawn as it is, without a click: floating over
 * the page, hugging its content, and hidden. Peeking isn't: it is glass on purpose, which
 * axe would read as text too faint, so the Alt peek is the Toolbar's scene alone. A stage
 * stands in for the window, so its frame fills its column rather than taking the patterns'
 * width.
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
    // Hide, by its name: its glyph's hidden words.
    if (next === "hide") [...(stage.current?.querySelectorAll<HTMLElement>("[data-header-tools] button") ?? [])].find((tool) => tool.textContent === WORDS.header.hide.label)?.focus();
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
      <Frame title="Sheet: docked, the stage's height, its header, a card in the middle, its footer; Peek to see through, Float panel to float it over the page and back, its height moving, or Hide it" width="fluid">
        <div className="wb-line" ref={line}>
          <Button onClick={() => setPeeking(!peeking)}>
            {peeking ? "Stop peeking" : "Peek"}
          </Button>
          {/* Closing, the sheet is inert: it opens again from here. */}
          {closing && (
            <Button data-open="" onClick={open}>
              Open
            </Button>
          )}
        </div>
        <div className="wb-stage wb-stage-sheet" ref={stage}>
          <SampleSheet
            mode={mode}
            switching
            onDock={() => setMode(mode === "docked" ? "floating" : "docked")}
            peeking={peeking}
            closing={closing}
            label={`${WORDS.sheet.label}, ${theme}`}
            onHide={hide}
            strip={mode === "docked" ? STRIP_MARKS_HIDDEN : STRIP_COVERED}
          />
        </div>
      </Frame>
      <Frame title="Sheet: floating over the page, the strip saying what it covers" width="fluid">
        <div className="wb-stage wb-stage-sheet">
          <SampleSheet mode="floating" peeking={false} closing={false} label={`${WORDS.sheet.label}, over the page, ${theme}`} onHide={() => {}} strip={STRIP_COVERED} />
        </div>
      </Frame>
      <Frame title="Sheet: floating, hugging its content" width="fluid">
        <div className="wb-stage wb-stage-sheet">
          <SampleSheet mode="floating" peeking={false} closing={false} label={`${WORDS.sheet.label}, floating, ${theme}`} onHide={() => {}} strip={null} />
        </div>
      </Frame>
      <Frame title="Sheet: hidden, gone past the stage's edge and inert" width="fluid">
        <div className="wb-stage wb-stage-sheet">
          <SampleSheet mode="docked" peeking={false} closing label={`${WORDS.sheet.label}, hidden, ${theme}`} onHide={() => {}} strip={null} />
        </div>
      </Frame>
    </States>
  );
}

type SampleSheetProps = {
  mode: SheetMode;
  /** Float panel switches the mode: the height moves. */
  switching?: boolean;
  onDock?(): void;
  peeking: boolean;
  closing: boolean;
  label: string;
  onHide(): void;
  strip: StatusStripProps["view"];
};

/** A sheet as the Panel draws it: its header and strip, a card in the middle, its footer. */
function SampleSheet({ mode, switching, onDock = () => {}, peeking, closing, label, onHide, strip }: SampleSheetProps) {
  return (
    <Sheet
      mode={mode}
      switching={switching}
      peeking={peeking}
      closing={closing}
      width={SHEET_OUTER_WIDTH}
      words={{ ...WORDS.sheet, label }}
      header={
        <>
          <PanelHeader
            view={HEADER_PAGE}
            mode="one"
            armed={false}
            marksHidden={false}
            dock={{ floating: mode === "floating" }}
            words={WORDS.header}
            onTool={() => {}}
            onMarks={() => {}}
            onDock={onDock}
            onBack={() => {}}
            onHide={onHide}
          />
          <StatusStrip view={strip} />
        </>
      }
      footer={<PanelFooter footer={FOOTER_EMPTY} words={WORDS.footer} undo={null} theme="light" onResetAll={() => {}} onConfirm={() => {}} onUndo={() => {}} onTheme={() => {}} copy={null} />}
    >
      <Card>
        <CardHead>
          <h3>A card</h3>
        </CardHead>
      </Card>
    </Sheet>
  );
}
