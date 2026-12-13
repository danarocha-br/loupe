// The parts tree (the inspect plan's slice 3, its tickets 05, point 6, and 07, point 3): the
// component on the boards broken into its parts, each nested in the part around it, in a panel
// at the left of the view that the Parts toggle (P) opens. An APG tree: one tab stop, its focus
// roving between rows; ↓ and ↑ the next and previous row shown, → opens a row or goes into it, ←
// closes it or goes out to its parent, Home and End the first and the last row, and typing a
// name's first letters goes to it. Enter, Space or a click pins the row's part.
//
// Its focus is the boards' cursor (`cursor.ts`): a row focused points at its part on both boards,
// and the cursor moved on a board moves the row that takes the tree's tab stop, opening the rows
// around it. The pinned part's row is selected. A row reads its Code Name (an attribute part
// read under its owner as its own, `meta`, as the breadcrumb reads it), then what tells it from
// the others (`tells.ts`): the words its part draws, the prop it differs by, and whether it is
// hidden. All of it is the row's name, so five Buttons are told apart by ear too. Its kind and
// file are the Part panel's, once pinned. The tree's own focus says its rows: the status region says nothing for it.

import { type KeyboardEvent, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronIcon } from "../../../src/index.js";
import { nameUnder, type Part, type PartPath } from "./parts.js";
import { samePath } from "./pick.js";
import { tellParts, useDrawn } from "./tells.js";

/** A row shown: its part and where it is. */
type Row = {
  path: PartPath;
  part: Part;
  /** Its name as the row reads it. */
  label: string;
  /** Whether it is open, for a part with parts inside it. */
  open: boolean | undefined;
  setSize: number;
};

/** A path as a key: `0.2.1`. */
const keyOf = (path: PartPath) => path.join(".");

/** The rows shown, in order: every part whose parts around it are all open. */
function rowsShown(parts: readonly Part[], closed: ReadonlySet<string>): Row[] {
  const rows: Row[] = [];
  const down = (level: readonly Part[], path: PartPath, parent: Part | undefined) =>
    level.forEach((part, index) => {
      const here = [...path, index];
      const open = part.children.length ? !closed.has(keyOf(here)) : undefined;
      rows.push({ path: here, part, label: nameUnder(part, parent), open, setSize: level.length });
      if (open) down(part.children, here, part);
    });
  down(parts, [], undefined);
  return rows;
}

/** How long typed letters keep adding to the name looked for. */
const TYPE_AHEAD_MS = 500;

/**
 * The parts tree of `parts` (the light board's: both boards draw the same component), labelled by
 * `labelledBy`. `cursor` is the view's pointed-at part, `pinned` its pinned one; `onCursor` moves
 * the cursor to a row focused, `onPin` pins a row's part.
 */
export function PartsTree({
  parts,
  cursor,
  pinned,
  labelledBy,
  onCursor,
  onPin,
  tweaked,
}: {
  parts: readonly Part[];
  cursor: PartPath | undefined;
  pinned: PartPath | undefined;
  labelledBy: string;
  onCursor(path: PartPath): void;
  onPin(path: PartPath): void;
  /** The parts tweaks were made on, by their paths: each row dotted (Tweak mode). */
  tweaked?: readonly PartPath[];
}) {
  const ids = useId();
  const tree = useRef<HTMLUListElement>(null);
  // Every row is open until closed.
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const rows = rowsShown(parts, closed);
  // Read from the board once for each change drawn on it, not as the cursor moves.
  const drawn = useDrawn(parts);
  const tells = useMemo(() => tellParts(parts), [parts, drawn]);
  const shown = (path: PartPath | undefined) => (path ? rows.find((row) => samePath(row.path, path)) : undefined);
  // The row focused, while focus is in the tree: a board's hover moving the cursor meanwhile moves
  // no tab stop, so Tab leaves the tree. Outside it, the tab stop follows the cursor.
  const [focusedKey, setFocusedKey] = useState<string>();
  const focusedRow = focusedKey === undefined ? undefined : rows.find((row) => keyOf(row.path) === focusedKey);
  const active = focusedRow ?? shown(cursor) ?? shown(pinned) ?? rows[0];

  // The cursor or the pin moved inside a closed row, by a board: the rows around it open. Only as
  // they move: a row closed around the pin afterwards stays closed.
  const cursorKey = cursor && keyOf(cursor);
  const pinnedKey = pinned && keyOf(pinned);
  useLayoutEffect(() => {
    const around = [cursor, pinned].flatMap((path) => (path ? path.slice(0, -1).map((_, depth) => keyOf(path.slice(0, depth + 1))) : []));
    setClosed((now) => (around.some((key) => now.has(key)) ? new Set([...now].filter((key) => !around.includes(key))) : now));
    // By their keys: a path is a new array on every render.
  }, [cursorKey, pinnedKey]);

  const rowElement = (key: string) => tree.current?.querySelector<HTMLElement>(`[data-wb-tree-path="${key}"]`);
  // The row taking the tab stop is in view, as a board moves the cursor through a long tree.
  const activeKey = active && keyOf(active.path);
  useLayoutEffect(() => {
    // Its own strip, not the li: an open row's li holds every row inside it, taller than the panel.
    if (activeKey !== undefined) rowElement(activeKey)?.querySelector(":scope > .wb-tree-row")?.scrollIntoView?.({ block: "nearest" });
  }, [activeKey]);

  // A key goes only to a row that is drawn: one shown, the first inside an open row, or a parent.
  const go = (path: PartPath | undefined) => path && rowElement(keyOf(path))?.focus();
  const setOpen = (path: PartPath, open: boolean) =>
    setClosed((now) => {
      const next = new Set(now);
      if (open) next.delete(keyOf(path));
      else next.add(keyOf(path));
      return next;
    });

  // Type-ahead: the letters typed in a row, kept for a moment, then the next row whose name starts with them.
  const typed = useRef({ text: "", at: 0 });
  const typeAhead = (from: Row, letter: string) => {
    const now = Date.now();
    const text = (now - typed.current.at < TYPE_AHEAD_MS ? typed.current.text : "") + letter.toLowerCase();
    typed.current = { text, at: now };
    // One letter, or one letter typed again and again, looks from the row after this one, so it
    // cycles through the rows it starts; more letters go on matching this one.
    const search = /^(.)\1+$/u.test(text) ? text.slice(0, 1) : text;
    const start = rows.indexOf(from) + (search.length === 1 ? 1 : 0);
    for (let step = 0; step < rows.length; step++) {
      const row = rows[(start + step) % rows.length];
      if (row?.label.toLowerCase().startsWith(search)) return go(row.path);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = (event.target as Element).closest("[data-wb-tree-path]")?.getAttribute("data-wb-tree-path");
    const row = rows.find((each) => keyOf(each.path) === key);
    if (!row) return;
    const index = rows.indexOf(row);
    const handled = () => {
      event.preventDefault();
      // The tree's keys are its own: never the view's zoom or letter keys.
      event.stopPropagation();
    };
    switch (event.key) {
      case "ArrowDown":
        handled();
        return go(rows[index + 1]?.path);
      case "ArrowUp":
        handled();
        return go(rows[index - 1]?.path);
      case "Home":
        handled();
        return go(rows[0]?.path);
      case "End":
        handled();
        return go(rows.at(-1)?.path);
      case "ArrowRight":
        handled();
        if (row.open === false) return setOpen(row.path, true);
        if (row.open) return go([...row.path, 0]);
        return;
      case "ArrowLeft":
        handled();
        if (row.open) return setOpen(row.path, false);
        if (row.path.length > 1) return go(row.path.slice(0, -1));
        return;
      case "Enter":
      case " ":
        handled();
        return onPin(row.path);
    }
    if (event.key.length === 1 && event.key.trim()) {
      handled();
      typeAhead(row, event.key);
    }
  };

  const item = (row: Row) => {
    const key = keyOf(row.path);
    const children = row.open ? rows.filter((each) => each.path.length === row.path.length + 1 && samePath(each.path.slice(0, -1), row.path)) : [];
    const isPinned = samePath(row.path, pinned);
    const tell = tells.get(row.part);
    const isTweaked = tweaked?.some((path) => samePath(path, row.path)) ?? false;
    return (
      <li
        key={key}
        role="treeitem"
        className="wb-tree-item"
        data-wb-tree-path={key}
        tabIndex={row === active ? 0 : -1}
        aria-level={row.path.length}
        aria-setsize={row.setSize}
        aria-posinset={(row.path.at(-1) ?? 0) + 1}
        aria-expanded={row.open}
        aria-selected={isPinned}
        aria-labelledby={`${ids}-${key}-name ${ids}-${key}-about`}
        onFocus={(event) => {
          if (event.target !== event.currentTarget) return;
          setFocusedKey(key);
          if (!samePath(row.path, cursor)) onCursor(row.path);
        }}
      >
        <div className="wb-tree-row" data-hidden={tell?.hidden || undefined} data-cursor={samePath(row.path, cursor) || undefined} onClick={() => onPin(row.path)}>
          <span id={`${ids}-${key}-name`} className="wb-tree-name">
            {row.label}
          </span>{" "}
          {row.open !== undefined && (
            <span
              className="wb-tree-twisty"
              aria-hidden="true"
              onClick={(event) => {
                event.stopPropagation();
                setOpen(row.path, !row.open);
              }}
            >
              <ChevronIcon size={12} />
            </span>
          )}
          <span id={`${ids}-${key}-about`} className="wb-tree-about">
            <span className="wb-tree-words">{tell?.words}</span>
            {tell?.props && (
              <>
                {" "}
                <span className="wb-tree-props">{tell.props}</span>
              </>
            )}
            {tell?.hidden && (
              <>
                {" "}
                {/* Said on every hidden row, written on the outermost alone: those in it are dimmed with it. */}
                <span className={tell.hidden === "itself" ? "wb-tree-hidden" : "sr-only"}>hidden</span>
              </>
            )}
            {isTweaked && <span className="sr-only">, tweaked</span>}
          </span>
          {isTweaked && <span className="wb-tree-tweak" aria-hidden="true" />}
        </div>
        {children.length > 0 && (
          <ul role="group" className="wb-tree-group">
            {children.map(item)}
          </ul>
        )}
      </li>
    );
  };

  if (!rows.length) return <p className="wb-tree-empty">No parts to show.</p>;
  return (
    <ul
      ref={tree}
      role="tree"
      className="wb-tree"
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusedKey(undefined);
      }}
    >
      {rows.filter((row) => row.path.length === 1).map(item)}
    </ul>
  );
}
