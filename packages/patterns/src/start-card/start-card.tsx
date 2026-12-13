// StartCard (ADR 0003, DESIGN.md "Start"): the list's start, with nothing selected: the two
// select tools again as tiles side by side, each showing what its tool does: three small
// controls and a pointer, the middle one ringed in `select`, and for Select multiple the other
// two dashed. It has no heading: the list's is On this page's, under it.
//
// The tiles are the header's radio group again (ChipGroup): the mode is the checked tile,
// and armed, a state of the page, only rings it. It draws `ListWords` and builds none:
// choosing goes out through `onTool`. See start-card.md.

import type { ListWords, SelectMode } from "../view.js";
import { Card, Chip, ChipGroup, PointerIcon } from "@loupe/ui";

/** The tiles, in the header's order. */
const MODES: readonly SelectMode[] = ["one", "many"];

export type StartCardProps = {
  words: Pick<ListWords, "start" | "tools">;
  /** The select tool in use: its tile is checked. */
  mode: SelectMode;
  /** A select tool is waiting for a click on the page: the tile in use is ringed in `select`. */
  armed: boolean;
  /** A tile chosen, or the checked one pressed again. */
  onTool(mode: SelectMode): void;
};

/** What each select tool does, drawn small: three controls, one ringed or every one from a call site. */
export function ToolPreview({ mode }: { mode: SelectMode }) {
  const many = mode === "many";
  return (
    <span data-tool-preview="" aria-hidden="true">
      <span data-preview-chip={many ? "dashed" : ""} />
      <span data-preview-chip="ringed" />
      <span data-preview-chip={many ? "dashed" : ""} />
      <span data-preview-pointer="">
        <PointerIcon size={14} />
      </span>
    </span>
  );
}

export function StartCard({ words, mode, armed, onTool }: StartCardProps) {
  return (
    <Card data-start="">
      <ChipGroup variant="bare" data-start-tools="" label={words.start.tools} value={mode} onChoose={(next) => onTool(next as SelectMode)}>
        {MODES.map((tool) => (
          <Chip key={tool} value={tool} data-start-tool="" data-armed={armed && mode === tool ? "" : undefined} title={words.tools[tool].title}>
            <ToolPreview mode={tool} />
            <span data-tool-name="">{words.tools[tool].label}</span>
            <span data-tool-hint="">{words.tools[tool].hint}</span>
          </Chip>
        ))}
      </ChipGroup>
    </Card>
  );
}
