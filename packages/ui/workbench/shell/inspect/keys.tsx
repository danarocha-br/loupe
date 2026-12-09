// The list of keys (the inspect plan's slice 3, its ticket 05, point 11): every key the isolated
// view answers, by where it answers it, in a small modal dialog over the view that `?` on a board
// or the strip, or the strip's Keys button, opens. Esc or Close closes it, and nothing else in
// the view: focus goes back where it was.

import { useEffectEvent, useId, useLayoutEffect, useRef } from "react";
import { TOOLS } from "./tools.js";
import { ZOOMS } from "./zoom.js";

/** A key, or keys that do one thing, and what it does. */
type Key = { keys: readonly string[]; does: string };

/** The view's keys, by where they answer. */
export const KEYS: readonly { where: string; keys: readonly Key[] }[] = [
  {
    where: "On a board",
    keys: [
      { keys: ["↓", "↑"], does: "The next or previous part" },
      { keys: ["→"], does: "Into the first part inside it" },
      { keys: ["←"], does: "Out to the part around it" },
      { keys: ["Home", "End"], does: "The first or last part" },
      { keys: ["Enter", "Space"], does: "Pin the part" },
      { keys: ["Page Up", "Page Down"], does: "Scroll the board, magnified past it" },
    ],
  },
  {
    where: "On a board or the tool strip",
    keys: [
      // The tools drawn so far: one not drawn yet has a key that does nothing.
      ...TOOLS.filter(({ ready }) => ready).map(({ name, key }) => ({ keys: [key], does: `${name} on, or tools off if it is on` })),
      { keys: ["P"], does: "Show or hide the parts tree" },
      { keys: ["?"], does: "This list of keys" },
    ],
  },
  {
    where: "In the parts tree",
    keys: [
      { keys: ["↓", "↑"], does: "The next or previous row" },
      { keys: ["→"], does: "Open the row, or go into it" },
      { keys: ["←"], does: "Close the row, or go out to its parent" },
      { keys: ["Home", "End"], does: "The first or last row" },
      { keys: ["Enter", "Space"], does: "Pin the row's part" },
      { keys: ["A name's first letters"], does: "The next row whose name starts with them" },
    ],
  },
  {
    where: "Anywhere in the view but its component, the tree or a field",
    keys: [
      ...ZOOMS.map(({ zoom, label, key }) => ({ keys: [key], does: zoom === "fit" ? "Fit the component to its board" : `Magnify it ${label}` })),
      { keys: ["Esc"], does: "Unpin the part, then close the view" },
    ],
  },
];

/** The list of keys, open while it is mounted; `onClose` as Esc or Close asks to close it. */
export function KeysList({ onClose }: { onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Asked once: Esc asks as it cancels, then again as the dialog closes.
  const asked = useRef(false);
  const close = () => {
    if (asked.current) return;
    asked.current = true;
    onClose();
  };
  const closedByItself = useEffectEvent(close);
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    // Where focus was: the Keys button, or the board `?` was pressed on.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    if (!element.open) element.showModal();
    element.querySelector<HTMLElement>(".wb-keys-close")?.focus();
    const closed = () => {
      if (!element.open) closedByItself();
    };
    element.addEventListener("close", closed);
    return () => {
      element.removeEventListener("close", closed);
      if (element.open) element.close();
      opener?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="wb-keys"
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Esc closes this list alone, not the view under it: never held, so the browser still
        // lets the view hold the next Esc (to unpin), which it allows once per user activation.
        event.stopPropagation();
        close();
      }}
      // Its keys are its own: never the view's zoom or letter keys.
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="wb-keys-head">
        <h3 id={titleId} className="wb-keys-title">
          Keys
        </h3>
        <button type="button" className="wb-tool wb-keys-close" onClick={close}>
          Close
        </button>
      </div>
      {KEYS.map(({ where, keys }) => (
        <table key={where} className="wb-keys-table">
          <caption>{where}</caption>
          <thead>
            <tr>
              <th scope="col">Key</th>
              <th scope="col">What it does</th>
            </tr>
          </thead>
          <tbody>
            {keys.map(({ keys: names, does }) => (
              <tr key={does}>
                <td>
                  {names.map((name, index) => (
                    <span key={name}>
                      {index > 0 && <span className="wb-keys-or"> or </span>}
                      <kbd>{name}</kbd>
                    </span>
                  ))}
                </td>
                <td>{does}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </dialog>
  );
}
