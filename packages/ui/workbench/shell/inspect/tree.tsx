// The parts tree (the inspect plan's slice 3, its tickets 05, point 6, and 07, point 3): the
// component on the boards broken into its parts, each nested in the part around it, in a panel
// at the left of the view that the Parts toggle (P) opens. An APG tree: one tab stop, its focus
// roving between rows; ↓ and ↑ the next and previous row shown, → opens a row or goes into it, ←
// closes it or goes out to its parent, Home and End the first and the last row, and typing a
// name's first letters goes to it. Enter, Space or a click pins the row's part.
//
// Its focus is the boards' cursor (`cursor.ts`): a row focused points at its part on both boards,
// and the cursor moved on a board moves the row that takes the tree's tab stop, opening the rows
// around it. The pinned part's row is selected. A row's name is its Code Name (an attribute part
// read under its owner as its own, `meta`, as the breadcrumb reads it), its kind and folder its
// description. The tree's own focus says its rows: the status region says nothing for it.

import { type KeyboardEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronIcon } from "../../../src/index.js";
import type { Part, PartPath } from "./parts.js";
import { samePath } from "./pick.js";

/** A row shown: its part and where it is. */
type Row = {
  path: PartPath;
  part: Part;
  /** Its name as the row reads it. */
  label: string;
  /** Whether it is open, for a part with parts inside it. */
  open: boolean | undefined;
  setSize: number;
  posInSet: number;
};

/** A path as a key: `0.2.1`. */
const keyOf = (path: PartPath) => path.join(".");

/** A part's name under its parent: an attribute part's own (`meta`), not its owner's again (`Row › meta`). */
export function rowLabel(part: Part, parent: Part | undefined): string {
  const owner = parent && `${parent.name} › `;
  return owner && part.name.startsWith(owner) ? part.name.slice(owner.length) : part.name;
}

/** The rows shown, in order: every part whose parts around it are all open. */
function rowsShown(parts: readonly Part[], closed: ReadonlySet<string>): Row[] {
  const rows: Row[] = [];
  const down = (level: readonly Part[], path: PartPath, parent: Part | undefined) =>
    level.forEach((part, index) => {
      const here = [...path, index];
      const open = part.children.length ? !closed.has(keyOf(here)) : undefined;
      rows.push({ path: here, part, label: rowLabel(part, parent), open, setSize: level.length, posInSet: index + 1 });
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
}: {
  parts: readonly Part[];
  cursor: PartPath | undefined;
  pinned: PartPath | undefined;
  labelledBy: string;
  onCursor(path: PartPath): void;
  onPin(path: PartPath): void;
}) {
  const ids = useId();
  const tree = useRef<HTMLUListElement>(null);
  // Every row is open until closed.
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const rows = rowsShown(parts, closed);
  const shown = (path: PartPath | undefined) => (path ? rows.find((row) => samePath(row.path, path)) : undefined);
  const active = shown(cursor) ?? shown(pinned) ?? rows[0];

  // The cursor or the pin moved inside a closed row, by a board: the rows around it open. Only as
  // they move: a row closed around the pin afterwards stays closed.
  const cursorKey = cursor && keyOf(cursor);
  const pinnedKey = pinned && keyOf(pinned);
  useLayoutEffect(() => {
    const around = [cursor, pinned].flatMap((path) => (path ? path.slice(0, -1).map((_, depth) => keyOf(path.slice(0, depth + 1))) : []));
    setClosed((now) => (around.some((key) => now.has(key)) ? new Set([...now].filter((key) => !around.includes(key))) : now));
    // By their keys: a path is a new array on every render.
  }, [cursorKey, pinnedKey]);

  // The row a key moved to, focused once it is drawn (a row opened to reach it draws a render later).
  const focusNext = useRef<string>(undefined);
  const rowElement = (key: string) => tree.current?.querySelector<HTMLElement>(`[data-wb-tree-path="${key}"]`);
  useLayoutEffect(() => {
    if (focusNext.current === undefined) return;
    const element = rowElement(focusNext.current);
    focusNext.current = undefined;
    element?.focus();
  });
  // The row taking the tab stop is in view, as a board moves the cursor through a long tree.
  const activeKey = active && keyOf(active.path);
  useLayoutEffect(() => {
    if (activeKey !== undefined) rowElement(activeKey)?.scrollIntoView?.({ block: "nearest" });
  }, [activeKey]);

  const go = (path: PartPath | undefined) => {
    if (!path) return;
    const key = keyOf(path);
    const element = rowElement(key);
    if (element) element.focus();
    else focusNext.current = key;
  };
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
    return (
      <li
        key={key}
        role="treeitem"
        className="wb-tree-item"
        data-wb-tree-path={key}
        tabIndex={row === active ? 0 : -1}
        aria-level={row.path.length}
        aria-setsize={row.setSize}
        aria-posinset={row.posInSet}
        aria-expanded={row.open}
        aria-selected={isPinned || undefined}
        aria-labelledby={`${ids}-${key}-name`}
        aria-describedby={`${ids}-${key}-about`}
        onFocus={(event) => {
          if (event.target === event.currentTarget && !samePath(row.path, cursor)) onCursor(row.path);
        }}
      >
        <div className="wb-tree-row" data-cursor={samePath(row.path, cursor) || undefined} style={{ paddingInlineStart: `${(row.path.length - 1) * 14 + 4}px` }} onClick={() => onPin(row.path)}>
          <span
            className="wb-tree-twisty"
            aria-hidden="true"
            data-open={row.open}
            onClick={(event) => {
              if (row.open === undefined) return;
              event.stopPropagation();
              setOpen(row.path, !row.open);
            }}
          >
            {row.open !== undefined && <ChevronIcon size={12} />}
          </span>
          <span id={`${ids}-${key}-name`} className="wb-tree-name">
            {row.label}
          </span>
          <span id={`${ids}-${key}-about`} className="wb-tree-about">
            <span className="wb-tree-kind">{row.part.kind}</span>
            {row.part.folder && (
              <>
                {" "}
                <span className="wb-tree-folder">{row.part.folder}</span>
              </>
            )}
          </span>
          {isPinned && <span className="wb-tree-pin" aria-hidden="true" />}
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
    <ul ref={tree} role="tree" className="wb-tree" aria-labelledby={labelledBy} onKeyDown={onKeyDown}>
      {rows.filter((row) => row.path.length === 1).map(item)}
    </ul>
  );
}
