import { Button, Card, CardHead } from "@loupe/ui";
import { Example, useFrameTheme } from "@loupe/ui/workbench";
import { useEffect, useRef, useState } from "react";
import { PanelFooter, PanelHeader, Sheet, type SheetMode, StatusStrip, type StatusStripProps } from "../../src/index.js";
import { FOOTER_EMPTY, HEADER_PAGE, SHEET_OUTER_WIDTH, STRIP_COVERED, STRIP_MARKS_HIDDEN, WORDS } from "../../src/samples.js";

/** A stage's width: a window with page to spare beside the sheet. The artboard caps it at its own. */
const STAGE_WIDTH = 480;

/**
 * The docked sheet, as the Panel draws it: Peek sees through it, Float panel, in its header,
 * puts it over the page and back, its height moving between the two, and Hide closes it. Open
 * stands in for the pill: while the sheet closes it takes the focus Hide had (the sheet is
 * inert then), and opening gives it back to Hide.
 */
function Docked() {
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
    <>
      <div className="wb-line" ref={line}>
        <Button onClick={() => setPeeking(!peeking)}>{peeking ? "Stop peeking" : "Peek"}</Button>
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
    </>
  );
}

/**
 * A sheet drawn as it stands, without a click. Each sheet is a region named "Loupe" in the
 * Toolbar; here the page draws several, in two themes, so each takes a name of its own, its
 * state's (`name`) and its theme's.
 */
function Still({ name, mode, closing = false, strip }: { name: string; mode: SheetMode; closing?: boolean; strip: StatusStripProps["view"] }) {
  const theme = useFrameTheme();
  return (
    <div className="wb-stage wb-stage-sheet">
      <SampleSheet mode={mode} peeking={false} closing={closing} label={`${WORDS.sheet.label}, ${name}, ${theme}`} onHide={() => {}} strip={strip} />
    </div>
  );
}

/**
 * The Sheet's examples, in stages that stand in for the window, at its own width (360), its
 * header and footer in every one. A stage is wider than the patterns are drawn, to leave page
 * beside the sheet. Peeking isn't drawn still: it is glass on purpose, which axe would read as text too
 * faint, so the Alt peek is the Toolbar's scene alone.
 */
export const SHEET_EXAMPLES = [
  <Example key="docked" title="Docked" note="The stage's height: its header, a card in the middle, its footer. Peek to see through it, Float panel to float it over the page and back, or Hide it." width={STAGE_WIDTH}>
    <Docked />
  </Example>,
  <Example key="floating-over-the-page" title="Floating over the page" note="The strip says what it covers." width={STAGE_WIDTH}>
    <Still name="over the page" mode="floating" strip={STRIP_COVERED} />
  </Example>,
  <Example key="floating" title="Floating" note="Hugging its content." width={STAGE_WIDTH}>
    <Still name="floating" mode="floating" strip={null} />
  </Example>,
  <Example key="hidden" title="Hidden" note="Gone past the stage's edge, and inert." width={STAGE_WIDTH}>
    <Still name="hidden" mode="docked" closing strip={null} />
  </Example>,
];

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
