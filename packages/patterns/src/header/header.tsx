// PanelHeader and StatusStrip (ADR 0003, DESIGN.md "Layout", "Select tools", "Hide marks"): the
// panel's pinned header. At its left, what the panel is about: the page in its capsule
// (Loupe's lens in its logo tile, the page's name, its route) while nothing is selected, or
// Back and the selected Instance's component in its hue. At its right the tools: the select
// tools as one radio group, Hide marks, Float panel (where the window is wide enough to dock),
// Hide. Under it, the strip says what the page is doing: picking, a dialog of the app's under
// the panel, the marks hidden, with a glyph for its kind, an aside at its right and, for the
// marks, a second line.
//
// Both draw `panelView()`'s `HeaderView` and its words (`HeaderWords`) and build none. They
// write nothing: Back, a tool, Hide marks, Float panel and Hide call back, and the view selects,
// picks, docks or floats the sheet, hides and says the strip as it changes. See header.md.

import { type ReactNode, useLayoutEffect, useRef } from "react";
import type { HeaderView, HeaderWords, Scope, SelectMode, StripView } from "../view.js";
import {
  Button,
  Card,
  ChevronIcon,
  Chip,
  ChipGroup,
  CloseIcon,
  Dot,
  EyeIcon,
  EyeOffIcon,
  Kbd,
  variantAttributes,
  PaneIcon,
  PointerBoxIcon,
  PointerIcon,
  Swatch,
  Toggle,
  Tooltip,
  WindowsIcon,
} from "@loupe/ui";
import { LoupeLens } from "../lens/lens.js";

/** The select tools are chips of a radio group drawn as Button's tool. */
const TOOL_VARIANT = variantAttributes({ variant: "tool", iconOnly: true });

/** The two select tools: the scope each opens a selection at, and its icon. */
const SELECT_TOOLS: { mode: SelectMode; scope: Scope; icon: ReactNode }[] = [
  { mode: "one", scope: "instance", icon: <PointerIcon size={18} /> },
  { mode: "many", scope: "group", icon: <PointerBoxIcon size={18} /> },
];

export type PanelHeaderProps = {
  /** What the header names at its left: the page, or the selected Instance's component after Back. */
  view: HeaderView;
  /** The select tool checked. */
  mode: SelectMode;
  /** Picking on the page with it: the tool is armed. */
  armed: boolean;
  /** The marks are off the page: Hide marks is pressed. */
  marksHidden: boolean;
  /**
   * Float panel: pressed while the sheet floats over the page. Null where the window is too narrow to dock
   * (the view's call): the sheet floats, there is no choice to offer, and the tool isn't drawn.
   */
  dock: { floating: boolean } | null;
  words: HeaderWords;
  onTool(mode: SelectMode): void;
  onMarks(): void;
  /** Float panel pressed: the view docks or floats the sheet, and keeps which in this browser. */
  onDock(): void;
  /** Back to the list, from an Instance. */
  onBack(): void;
  onHide(): void;
};

export function PanelHeader({ view, mode, armed, marksHidden, dock, words, onTool, onMarks, onDock, onBack, onHide }: PanelHeaderProps) {
  const marks = useRef<HTMLButtonElement>(null);
  // Whether Float panel had focus as it went: read as React lets go of it, before it leaves the DOM.
  const dockHadFocus = useRef(false);
  const dockRef = (node: HTMLButtonElement | null) => {
    if (!node) return;
    return () => {
      dockHadFocus.current = (node.getRootNode() as Document | ShadowRoot).activeElement === node;
    };
  };
  // Float panel goes when the window narrows past docking: focus on it goes to Hide marks, its neighbour, never to Hide
  // panel, where a stray Enter would close the panel.
  const offered = dock !== null;
  useLayoutEffect(() => {
    if (offered || !dockHadFocus.current) return;
    dockHadFocus.current = false;
    marks.current?.focus();
  }, [offered]);
  return (
    <header data-header="">
      <div data-header-lead="">
        {view.kind === "page" ? (
          // Static text, not a control. The name and the route are one line, cut short from its end: the route first, then the name.
          <span data-header-capsule="page" title={view.route}>
            <span data-header-mark="" aria-hidden="true">
              <LoupeLens />
            </span>
            <span data-header-words="">
              <span data-header-name="">{view.name}</span>
              {/* Read between the two; the route's margin draws the space. */}
              <span className="sr-only"> </span>
              <span data-header-route="">{view.route}</span>
            </span>
          </span>
        ) : (
          <>
            <Tooltip words={words.back.title}>
              <Button variant="secondary" size="lg" iconOnly data-header-back="" onClick={onBack}>
                <ChevronIcon size={14} direction="left" />
                <span className="sr-only">{words.back.label}</span>
              </Button>
            </Tooltip>
            <span data-header-capsule="instance" data-hue={view.hue ?? undefined} title={view.title}>
              {view.hue !== null && <Swatch />}
              <span data-header-words="">
                <span data-header-name="">{view.component}</span>
              </span>
            </span>
          </>
        )}
      </div>
      <div data-header-tools="">
        {/* The mode, as a radio group, drawn only while armed: the box is the page's state, picking, said
            by the status strip below. It travels only from one armed tool to the other: from rest it appears. */}
        <ChipGroup variant="bare" travel={armed} data-select-tools="" label={words.select} value={mode} onChoose={(next) => onTool(next as SelectMode)}>
          {SELECT_TOOLS.map((tool) => (
            <Tooltip key={tool.mode} words={words.tools[tool.mode].title}>
              <Chip value={tool.mode} {...TOOL_VARIANT} data-select-tool="" data-scope={tool.scope} data-armed={armed && mode === tool.mode ? "" : undefined}>
                {tool.icon}
                <span className="sr-only">{words.tools[tool.mode].label}</span>
              </Chip>
            </Tooltip>
          ))}
        </ChipGroup>
        <Tooltip words={marksHidden ? words.marks.show : words.marks.hide}>
          <Toggle ref={marks} variant="tool" iconOnly data-marks="" pressed={marksHidden} onPressedChange={() => onMarks()}>
            {marksHidden ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
            <span className="sr-only">{words.marks.label}</span>
          </Toggle>
        </Tooltip>
        {dock && (
          // One name and one glyph in both states: pressed says it floats; the tooltip says what a press does.
          <Tooltip words={dock.floating ? words.dock.dock : words.dock.float}>
            <Toggle ref={dockRef} variant="tool" iconOnly data-dock="" pressed={dock.floating} onPressedChange={() => onDock()}>
              <PaneIcon size={18} />
              <span className="sr-only">{words.dock.label}</span>
            </Toggle>
          </Tooltip>
        )}
        <Tooltip words={words.hide.title}>
          <Button variant="tool" iconOnly onClick={onHide}>
            <CloseIcon size={18} />
            <span className="sr-only">{words.hide.label}</span>
          </Button>
        </Tooltip>
      </div>
    </header>
  );
}

export type StatusStripProps = {
  /** What the strip says, panel-view's `stripView()`; null while there is nothing to say. */
  view: StripView | null;
};

/** The glyph for each kind of strip: for the eye alone, since its words say the kind. */
const STRIP_GLYPHS: Record<StripView["kind"], ReactNode> = {
  pick: <Dot tone="current" />,
  covered: <WindowsIcon size={18} />,
  "marks-hidden": <EyeOffIcon size={18} />,
};

/** The strip under the header. Its region stays while it is empty, so the strip comes and goes inside it. */
export function StatusStrip({ view }: StatusStripProps) {
  return (
    <div data-strip-region="">
      {view && (
        <Card data-strip={view.kind}>
          <span data-strip-glyph="" aria-hidden="true">
            {STRIP_GLYPHS[view.kind]}
          </span>
          <span data-strip-text="">{view.text}</span>
          {view.aside.length > 0 && (
            <>
              {/* Read between the line and its aside; the layout draws the gap. */}
              <span className="sr-only"> </span>
              <span data-strip-aside="">{view.aside.map((part, index) => (typeof part === "string" ? part : <Kbd key={index}>{part.key}</Kbd>))}</span>
            </>
          )}
          {view.detail !== null && <span data-strip-detail="">{view.detail}</span>}
        </Card>
      )}
    </div>
  );
}
