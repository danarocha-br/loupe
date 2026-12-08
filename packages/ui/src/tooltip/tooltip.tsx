// Tooltip: a control's few words, shown on hover and on keyboard focus (ADR 0003).
// UI SDK's `tooltip`, in place in the DOM and in the browser's top layer, behind Loupe's
// own interface: one control, given as the child, and its words. See tooltip.md.
//
// Never `toggleable`: a press would announce its words through UI SDK's announcer, which
// writes into the host's document, not the shadow root (ADR 0008).

import { isFocusFromKeyboard } from "@ui-sdk/core";
import { Tooltip as SdkTooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { type KeyboardEvent, type ReactElement, useCallback, useState } from "react";
import { SPACE } from "../tokens.js";

export type TooltipProps = {
  /** What it shows: a few plain words, such as what a press does. */
  words: string;
  /**
   * Whether the words are the control's name: they name it (`aria-labelledby`), and the
   * control carries no `aria-label` or hidden words of its own. Without it, the control
   * keeps its own name, and the words describe it (`aria-describedby`), as a `title` did.
   */
  names?: boolean;
  /** Open from the first draw, as a workbench state draws it; hover and focus still close and open it. */
  defaultOpen?: boolean;
  /**
   * The control: one element that takes props and a ref down to its button, such as a
   * Button, a Toggle or a Chip. Its handlers run first, then the tooltip's.
   */
  children: ReactElement;
};

export function Tooltip({ words, names = false, defaultOpen = false, children }: TooltipProps) {
  // Held here, not by UI SDK alone: its tooltip opens on keyboard focus only when the trigger
  // holds `document.activeElement`, which in a shadow root is the host (core's
  // popup-features.js, `focusOpening`), so focus alone never opened it in the surface. The
  // trigger opens it on focus the keyboard gave, by UI SDK's own reading of it (not focus a
  // popup hands back as it closes); UI SDK still closes it, on Escape, a press, focus leaving
  // or another opening. Undefined until it first opens: UI SDK leaves a tooltip whose `open`
  // isn't given asleep, binding its trigger alone, so a page map's hundred blocks cost little
  // until one is pointed at or focused.
  const [open, setOpen] = useState<boolean | undefined>(defaultOpen || undefined);
  // The words stand at the top of the control's shadow root, not beside the control: in
  // place, they would be its next sibling, and a rule that reads the control's place among
  // its siblings (`:last-child`, `+`) would read them instead. The same root, so the
  // control's `aria-describedby` still reaches them, under the same stylesheet and theme.
  // Drawn once the control's root is known, so never beside it, even for one commit.
  const [root, setRoot] = useState<ShadowRoot | Document | null>(null);
  const findRoot = useCallback((element: HTMLElement | null) => {
    const node = element?.getRootNode();
    setRoot(node instanceof ShadowRoot || node instanceof Document ? node : null);
  }, []);
  return (
    <SdkTooltip type={names ? "label" : "description"} open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        ref={findRoot}
        render={children}
        onFocus={() => isFocusFromKeyboard() && setOpen(true)}
        // A press closes it, UI SDK's on a click; Enter on a part that takes it as no click (a Chip's radio) closes it too.
        onKeyDown={(event: KeyboardEvent) => open && (event.key === "Enter" || event.key === " ") && setOpen(false)}
      />
      {root && (
        <TooltipContent container={root instanceof ShadowRoot ? root : undefined} side="top" sideOffset={SPACE.sm} collisionPadding={SPACE.md} data-tooltip="">
          {words}
        </TooltipContent>
      )}
    </SdkTooltip>
  );
}
