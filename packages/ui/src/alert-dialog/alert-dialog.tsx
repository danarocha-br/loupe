// AlertDialog: a question that waits for its answer (ADR 0003). UI SDK's `alert-dialog`,
// always modal, behind Loupe's own interface: the caller keeps the open state, names it by
// its heading, describes it by its sentence, and answers it with its Close parts. See
// alert-dialog.md.

import {
  AlertDialogClose as SdkClose,
  AlertDialogContent as SdkContent,
  AlertDialogDescription as SdkDescription,
  AlertDialog as SdkRoot,
  AlertDialogTitle as SdkTitle,
} from "@ui-sdk/react/alert-dialog";
import { createContext, type ReactNode, type RefObject, useContext, useId } from "react";
import { type LookProps, lookAttributes } from "../button/button.js";
import type { DataAttributes } from "../data-attributes.js";

export type AlertDialogProps = {
  open: boolean;
  /**
   * Escape or a Close part asks to close it, with that part's `value` as `answer` (none for
   * Escape). The caller keeps the state. It never closes on a press outside.
   */
  onOpenChange(open: boolean, answer?: string): void;
  /** The question, which names it. */
  heading: ReactNode;
  /** What answering does, which describes it. */
  sentence: ReactNode;
  /** Its answers, Close parts, the least destructive first: it opens on the first. Pinned under the body. */
  actions: ReactNode;
  /**
   * The element it renders into, in the surface's shadow root: where its caller wants its
   * DOM, apart from what opened it. In place without one.
   */
  container?: Element | null;
  /** Where focus goes when it closes with focus inside. Without one, back to what had focus as it opened. */
  returnFocus?: RefObject<HTMLElement | null>;
  /**
   * Drawn open as it stands, in place: no top layer, nothing made inert, no focus moved. For
   * a workbench's frame, where the page around it must stay usable. `open` is ignored.
   */
  static?: boolean;
  /** Places it: the caller's class decides where it stands. Centred in the window without one. */
  className?: string;
  /** What it lists, between the sentence and the answers. It scrolls when the box can't hold it. */
  children?: ReactNode;
} & DataAttributes;

export type AlertDialogCloseProps = Pick<LookProps, "look" | "size"> & {
  /** Reported to `onOpenChange` as its `answer`. */
  value?: string;
  children: ReactNode;
} & DataAttributes;

/** Whether the dialog is drawn static, for its Close parts to draw as plain buttons. */
const Static = createContext(false);

export function AlertDialog({
  open,
  onOpenChange,
  heading,
  sentence,
  actions,
  container,
  returnFocus,
  static: isStatic = false,
  className,
  children,
  ...data
}: AlertDialogProps) {
  const id = useId();
  const parts = (Title: typeof SdkTitle | "h2", Description: typeof SdkDescription | "p") => (
    <>
      <Title id={`${id}-heading`} data-alert-dialog-heading="">
        {heading}
      </Title>
      <Description id={`${id}-sentence`} data-alert-dialog-sentence="">
        {sentence}
      </Description>
      {children != null && children !== false && <div data-alert-dialog-body="">{children}</div>}
      <div data-alert-dialog-actions="">{actions}</div>
    </>
  );
  if (isStatic) {
    return (
      <Static value>
        <div
          {...data}
          role="alertdialog"
          aria-labelledby={`${id}-heading`}
          aria-describedby={`${id}-sentence`}
          className={className}
          data-alert-dialog=""
          data-static=""
        >
          {parts("h2", "p")}
        </div>
      </Static>
    );
  }
  return (
    <SdkRoot open={open} onOpenChange={(next, details) => onOpenChange(next, details.returnValue as string | undefined)}>
      <SdkContent
        {...data}
        container={container ?? undefined}
        finalFocus={returnFocus ? () => returnFocus.current : undefined}
        className={className}
        data-alert-dialog=""
      >
        {parts(SdkTitle, SdkDescription)}
      </SdkContent>
    </SdkRoot>
  );
}

/** An answer: closes the dialog and reports its `value`. Drawn as a Button, `secondary` unless given a look. */
export function AlertDialogClose({ look = "secondary", size, value, children, ...data }: AlertDialogCloseProps) {
  const attributes = { ...data, ...lookAttributes({ look, size }), "data-alert-dialog-close": "" };
  if (useContext(Static)) {
    return (
      <button type="button" {...attributes}>
        {children}
      </button>
    );
  }
  return (
    <SdkClose {...attributes} type="button" value={value}>
      {children}
    </SdkClose>
  );
}
