// Bar: a short line spoken over the panel on an inverse slab (ADR 0003): a lead, a title, an
// optional detail under it and an optional action at the right. Loupe's own, not UI SDK's
// toast: it has no live role and no timer. The caller decides when it shows and how long it
// stands, and the announcer speaks for it. See bar.md.

import type { ReactNode } from "react";
import type { DataAttributes } from "../data-attributes.js";
import { CheckIcon } from "../icon/icon.js";

export type BarProps = {
  /** What happened, in one line where it fits. */
  title: ReactNode;
  /** A second line under the title, muted. */
  detail?: ReactNode;
  /** A glyph or `BarOk` before the words. Decoration: hidden from a screen reader, since the title says it. */
  lead?: ReactNode;
  /** A control at the right, the caller's own (a round Undo). */
  action?: ReactNode;
  /** Hides the whole bar from a screen reader, for a caller whose announcer already said it. */
  "aria-hidden"?: boolean;
  /** Takes the bar out of reach and out of the accessibility tree, for a bar on its way out. */
  inert?: boolean;
  className?: string;
} & DataAttributes;

/** A part is drawn when it is given: not when it is left out, null or false. */
const given = (part: ReactNode) => part != null && part !== false;

export function Bar({ title, detail, lead, action, "aria-hidden": hidden, className, ...rest }: BarProps) {
  return (
    <div
      {...rest}
      data-bar=""
      data-with-detail={given(detail) ? "" : undefined}
      data-with-action={given(action) ? "" : undefined}
      aria-hidden={hidden || undefined}
      className={className}
    >
      {given(lead) && (
        <span data-bar-lead="" aria-hidden="true">
          {lead}
        </span>
      )}
      <span data-bar-text="">
        <span data-bar-title="">{title}</span>
        {given(detail) && <span data-bar-detail="">{detail}</span>}
      </span>
      {given(action) && <span data-bar-action="">{action}</span>}
    </div>
  );
}

/** The lead for something that went right: a tick on a round `ok` badge. */
export const BarOk = () => (
  <span data-bar-ok="">
    <CheckIcon size={14} />
  </span>
);
