// The inspect tools and their strip (the inspect plan's slice 4; its tickets 05, points 3, 4 and
// 11, and 07, point 6): Bounds, Spacing, Text and Radius, one on at a time, Bounds as the view
// opens. Pressing the tool that is on turns tools off: the component is live, and takes the
// pointer again, so its own hover and press show (`pick.tsx`). Bounds (`bounds.tsx`), Text
// (`text.tsx`) and Radius (`radius.tsx`) draw; Spacing is drawn disabled until its slice (6)
// draws it.
//
// The strip, at the view's foot, is a toolbar: one tab stop, the arrows between its buttons
// (`RovingGroup`). After the tools, a divider, the Parts toggle and the list of keys. Each button
// has its key, which acts only while focus is on a board or on the strip (`focus.tsx`), so a
// letter typed in the component, the parts tree or a field is never the view's.

import { RovingButton, RovingGroup } from "../../../src/index.js";

/** An inspect tool. */
export type Tool = "bounds" | "spacing" | "text" | "radius";

/** The tools, in the strip's order: each with its name and key, and whether this slice draws it yet. */
export const TOOLS: readonly { tool: Tool; name: string; key: string; ready: boolean }[] = [
  { tool: "bounds", name: "Bounds", key: "B", ready: true },
  { tool: "spacing", name: "Spacing", key: "S", ready: false },
  { tool: "text", name: "Text", key: "T", ready: true },
  { tool: "radius", name: "Radius", key: "R", ready: true },
];

/** The keys the board hint says, of the tools drawn so far: `B turns Bounds on or off`. */
export const toolKeysWords = (): string =>
  TOOLS.filter((each) => each.ready)
    .map((each) => `${each.key} turns ${each.name} on or off`)
    .join(", ");

/** The tool a key names, typed in either case: `b` or `B`. */
export const toolOfKey = (key: string) => TOOLS.find((each) => each.key === key.toUpperCase());

/** The tool on as the view opens. */
export const FIRST_TOOL: Tool = "bounds";

/** What the status region says as tools go off. */
export const OFF_WORDS = "Tools off, component live";

/** What it says as `tool` comes on, or as tools go off. */
export const toolWords = (tool: Tool | undefined): string => (tool ? (TOOLS.find((each) => each.tool === tool)?.name ?? tool) : OFF_WORDS);

/** Marks the strip: a key typed on it is the view's, as one typed on a board. */
export const STRIP_ATTRIBUTE = "data-wb-strip";

/**
 * The tool strip: the tools as toggle buttons, then the Parts toggle and the Keys button; with no
 * tool on, it says the component is live.
 */
export function ToolStrip({
  tool,
  onTool,
  tree,
  treeId,
  onTree,
  onKeys,
}: {
  /** The tool on, or none. */
  tool: Tool | undefined;
  /** A tool's button pressed: on, or off if it was. */
  onTool(tool: Tool): void;
  /** Whether the parts tree is open, and its id while it is. */
  tree: boolean;
  treeId: string;
  onTree(): void;
  onKeys(): void;
}) {
  return (
    <div className="wb-strip-foot">
      <RovingGroup label="Inspect tools" className="wb-strip" {...{ [STRIP_ATTRIBUTE]: "" }}>
        {TOOLS.map(({ tool: each, name, key, ready }) => (
          <RovingButton
            key={each}
            value={each}
            className="wb-strip-button"
            aria-pressed={tool === each}
            aria-disabled={ready ? undefined : true}
            // A tool not drawn yet has no key: its letter does nothing.
            aria-keyshortcuts={ready ? key : undefined}
            onClick={ready ? () => onTool(each) : undefined}
          >
            {name}
            <kbd aria-hidden="true">{key}</kbd>
          </RovingButton>
        ))}
        <span className="wb-strip-divider" aria-hidden="true" />
        <RovingButton value="parts" className="wb-strip-button" aria-pressed={tree} aria-keyshortcuts="P" aria-controls={tree ? treeId : undefined} onClick={onTree}>
          Parts
          <kbd aria-hidden="true">P</kbd>
        </RovingButton>
        <RovingButton value="keys" className="wb-strip-button" aria-keyshortcuts="?" aria-haspopup="dialog" onClick={onKeys}>
          Keys
          <kbd aria-hidden="true">?</kbd>
        </RovingButton>
        {tool === undefined && <span className="wb-strip-live">Component live</span>}
      </RovingGroup>
    </div>
  );
}
