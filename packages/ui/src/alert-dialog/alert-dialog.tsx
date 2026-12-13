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
import { createContext, type ReactNode, type RefObject, useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { type VariantProps, variantAttributes } from "../button/button.js";
import type { DataAttributes } from "../data-attributes.js";

/** What every drawing of it takes. */
type SharedProps = {
  /** The question, which names it. */
  heading: ReactNode;
  /** What answering does, which describes it. */
  sentence: ReactNode;
  /** Its answers, Close parts, the least destructive first: it opens on the first. Pinned under the body. */
  actions: ReactNode;
  /** Places it: the caller's class decides where it stands. Centred in the window without one. */
  className?: string;
  /** What it lists, between the sentence and the answers. It scrolls when the box can't hold it. */
  children?: ReactNode;
} & DataAttributes;

/** The dialog itself: modal while open. */
type LiveProps = SharedProps & {
  static?: false;
  open: boolean;
  /**
   * Escape or a Close part asks to close it, with that part's `value` as `answer` (none for
   * Escape). The caller keeps the state. It never closes on a press outside.
   */
  onOpenChange(open: boolean, answer?: string): void;
  /**
   * The element it renders into, in the surface's shadow root: where its caller wants its
   * DOM, apart from what opened it. In place without one.
   */
  container?: Element | null;
  /**
   * Where focus goes when it closes with focus inside, read after the caller's closing render.
   * Without one, or while it holds nothing, back to what had focus as it opened.
   */
  returnFocus?: RefObject<HTMLElement | null>;
};

/**
 * Drawn open as it stands, in place: no top layer, nothing made inert, no focus moved. For a
 * workbench's frame, where the page around it must stay usable. Nothing opens or closes it.
 */
type StaticProps = SharedProps & {
  static: true;
  open?: never;
  onOpenChange?: never;
  container?: never;
  returnFocus?: never;
};

export type AlertDialogProps = LiveProps | StaticProps;

export type AlertDialogCloseProps = Pick<VariantProps, "variant" | "size"> & {
  /** Reported to `onOpenChange` as its `answer`. */
  value?: string;
  children: ReactNode;
} & DataAttributes;

/**
 * What UI SDK keeps live while it makes the page inert, which it looks for in the document
 * alone: its own selector (`@ui-sdk/core`'s `foundation/popups/modal.js`), less its carousel
 * exception, which Loupe has no use for. Check it again when the pin moves.
 */
const LIVE_REGIONS = '[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"], output';

/**
 * The live regions in the dialog's own shadow root, the surface's Announcer among them: UI SDK
 * spares the document's from `inert`, never a shadow root's, and what they say while the
 * dialog stands would go unheard. Read once, as it opens: a region mounted later goes inert.
 * A region keeps its ancestors live too, so a caller keeps them out of what it means to block.
 */
function liveRegionsBeside(box: HTMLElement | null): Element[] {
  const root = box?.getRootNode();
  return root instanceof ShadowRoot ? [...root.querySelectorAll(LIVE_REGIONS)].filter((region) => !box?.contains(region)) : [];
}

/** Whether the dialog is drawn static, for its Close parts to draw as plain buttons. */
const Static = createContext(false);

export function AlertDialog(props: AlertDialogProps) {
  return props.static ? <StaticDialog {...props} /> : <LiveDialog {...props} />;
}

/** Its heading, sentence, body and answers, in whichever parts draw them. */
function Contents({
  id,
  Title,
  Description,
  heading,
  sentence,
  actions,
  children,
}: Pick<SharedProps, "heading" | "sentence" | "actions" | "children"> & {
  id: string;
  Title: typeof SdkTitle | "h2";
  Description: typeof SdkDescription | "p";
}) {
  return (
    <>
      <Title id={`${id}-heading`} data-alert-dialog-heading="">
        {heading}
      </Title>
      <Description id={`${id}-sentence`} data-alert-dialog-sentence="">
        {sentence}
      </Description>
      {children != null && children !== false && <Body labelledBy={`${id}-heading`}>{children}</Body>}
      <div data-alert-dialog-actions="">{actions}</div>
    </>
  );
}

/** Whether an element's content runs past its box: what makes it scroll. */
const overflows = (element: HTMLElement) => element.scrollHeight > element.clientHeight;

/**
 * What it lists. A tab stop while it scrolls, so the keyboard can scroll it too, named by the
 * heading as a group; none while it fits, where a stop would hold nothing. Measured as it
 * draws and whenever it or what it holds changes size. Focused, it keeps its stop, so focus
 * never falls out of the dialog when the list comes to fit; as focus leaves, it measures again.
 */
function Body({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    const focused = () => (element.getRootNode() as Document | ShadowRoot).activeElement === element;
    const measure = () => setScrolls(overflows(element) || focused());
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(measure);
    resize.observe(element);
    for (const child of element.children) resize.observe(child);
    return () => resize.disconnect();
  }, [children]);
  return (
    <div
      ref={body}
      data-alert-dialog-body=""
      tabIndex={scrolls ? 0 : undefined}
      role={scrolls ? "group" : undefined}
      aria-labelledby={scrolls ? labelledBy : undefined}
      onBlur={(event) => setScrolls(overflows(event.currentTarget))}
    >
      {children}
    </div>
  );
}

function LiveDialog({ static: _, open, onOpenChange, container, returnFocus, heading, sentence, actions, className, children, ...data }: LiveProps) {
  const contents = { heading, sentence, actions, children };
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  return (
    <SdkRoot
      open={open}
      onOpenChange={(next, details) => onOpenChange(next, details.returnValue as string | undefined)}
      persistentElements={() => liveRegionsBeside(box.current)}
    >
      <SdkContent
        {...data}
        ref={box}
        container={container ?? undefined}
        finalFocus={returnFocus ? () => returnFocus.current : undefined}
        className={className}
        data-alert-dialog=""
      >
        <Contents id={id} Title={SdkTitle} Description={SdkDescription} {...contents} />
      </SdkContent>
    </SdkRoot>
  );
}

/**
 * The same box, name and description in plain elements, since UI SDK's parts only draw while
 * modal. Not `aria-modal`: nothing around it is inert, and a screen reader would hide the page.
 */
function StaticDialog({ static: _, heading, sentence, actions, className, children, ...data }: StaticProps) {
  const contents = { heading, sentence, actions, children };
  const id = useId();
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
        <Contents id={id} Title="h2" Description="p" {...contents} />
      </div>
    </Static>
  );
}

/** An answer: closes the dialog and reports its `value`. Drawn as a Button, `secondary` unless given a variant. */
export function AlertDialogClose({ variant = "secondary", size, value, children, ...data }: AlertDialogCloseProps) {
  const attributes = { ...data, ...variantAttributes({ variant, size }), "data-alert-dialog-close": "" };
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
