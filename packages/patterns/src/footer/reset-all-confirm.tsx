// ResetAllConfirm (ADR 0003, DESIGN.md "Reset all"): the question ↺ asks before Reset all
// drops anything. An AlertDialog standing over the footer, modal, everything behind it inert:
// "Reset everything on /billing?", a sentence counting what goes, and a row for each thing,
// led by its component's name as written in code (then its route, when that isn't this page's),
// then its mark and what it is: a change with its prop's glyph, a state held open with the lock,
// a record held for review with review's idle ring. Cancel, then Reset all; it opens on Cancel.
//
// It draws `panelView()`'s confirm (`ResetAllView`) and `FooterWords`, and builds none. The
// answer goes out through `onAnswer`; the view keeps the open state, makes the writes and
// says where focus goes as it closes. See footer.md.

import type { ReactNode, RefObject } from "react";
import type { FooterWords, ResetAllView, ResetItem } from "../view.js";
import { AlertDialog, AlertDialogClose, Dot, LockIcon } from "@loupe/ui";
import { Breakable } from "../marks/marks.js";
import { propGlyph } from "../prop-row/prop-row.js";

type SharedProps = {
  confirm: ResetAllView;
  words: FooterWords;
};

export type ResetAllConfirmProps = SharedProps &
  (
    | {
        /** Drawn open as it stands, in place, without `inert` or a focus move: for the workbench's frames. */
        static: true;
        open?: never;
        onAnswer?: never;
        returnFocus?: never;
      }
    | {
        static?: false;
        open: boolean;
        /** Reset all (true), or Cancel or Escape (false). */
        onAnswer(reset: boolean): void;
        /** Where focus goes as it closes; back to ↺ while it holds nothing. */
        returnFocus?: RefObject<HTMLElement | null>;
      }
  );

/** Each row's mark, by what it drops. */
function mark(item: ResetItem): ReactNode {
  switch (item.kind) {
    case "change":
      return propGlyph(item.glyph, 18);
    case "held-open":
      return <LockIcon size={18} />;
    case "review":
      return <Dot tone="idle" />;
  }
}

/** What it drops, a row each. */
function Items({ items }: { items: readonly ResetItem[] }) {
  return (
    <ul role="list" data-reset-items="">
      {items.map((item, at) => (
        <li key={at} data-reset-item={item.kind}>
          {/* The spaces keep a screen reader's words apart; a flex row draws none. */}
          <span data-reset-component="">
            <Breakable text={item.component} />
          </span>{" "}
          {item.kind !== "held-open" && item.elsewhere !== null && <><span data-reset-elsewhere="">{item.elsewhere}</span>{" "}</>}
          <span data-reset-mark="" aria-hidden="true">
            {mark(item)}
          </span>
          <span data-reset-text="">{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function ResetAllConfirm(props: ResetAllConfirmProps) {
  const { confirm, words } = props;
  const actions = (
    <>
      <AlertDialogClose value="cancel">{words.cancel}</AlertDialogClose>
      <AlertDialogClose variant="primary" value="reset" data-reset-confirm-reset="">
        {words.resetAll}
      </AlertDialogClose>
    </>
  );
  // `modal` stands on the footer; `static` stands where its frame puts it.
  // The sentence's counts take tabular figures in a part of its own: AlertDialog's sets its font whole.
  const sentence = <span data-reset-sentence="">{confirm.sentence}</span>;
  const shared = { heading: confirm.heading, sentence, actions, "data-reset-confirm": props.static ? "static" : "modal" };
  if (props.static) {
    return (
      <AlertDialog static {...shared}>
        <Items items={confirm.items} />
      </AlertDialog>
    );
  }
  const { open, onAnswer, returnFocus } = props;
  return (
    <AlertDialog {...shared} open={open} onOpenChange={(next, answer) => !next && onAnswer(answer === "reset")} returnFocus={returnFocus}>
      <Items items={confirm.items} />
    </AlertDialog>
  );
}
