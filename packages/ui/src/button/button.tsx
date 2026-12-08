// Button: runs an action (ADR 0003). A native button on UI SDK's `button`, behind
// Loupe's own interface: plain props, and a look from DESIGN.md's "Buttons": five looks
// at two heights, round or not. See button.md.

import { Button as SdkButton } from "@ui-sdk/react/button";
import type { ComponentPropsWithRef, MouseEvent, ReactNode } from "react";
import type { DataAttributes } from "../data-attributes.js";


/**
 * `primary`: the ink fill kept for a main action (Copy with these details, a held record's Keep). `secondary`: a raised button with a ring
 * (Cancel, Try again). `soft`: a `sunk` fill (Discard, Reset this scope). `select`: the selection's
 * wash and words (Widen, Narrow). `tool`: a bare glyph, or a glyph and its word (a prop's Reset in
 * its held notice, a flag's Clear).
 */
export type ButtonLook = "primary" | "secondary" | "soft" | "select" | "tool";

/** A height, its corner following it: `md` 28px, `lg` 36px. */
export type ButtonSize = "md" | "lg";

/** The look: what `button.css` styles, and what Toggle draws with too. */
export type LookProps = {
  look?: ButtonLook;
  /** `md` (28px) for soft, select and tool, `lg` (36px) for primary and secondary, unless given. */
  size?: ButtonSize;
  /** Fully round corners, at any width: Undo, the round copy button. */
  round?: boolean;
  /** Square, its width its height: an icon with its name for a screen reader beside it. */
  iconOnly?: boolean;
};

type NativeProps = Omit<ComponentPropsWithRef<"button">, "type" | "onClick" | "className" | "children" | "disabled">;

export type ButtonProps = NativeProps &
  LookProps & {
    type?: "button" | "submit";
    /** Presses do nothing. Natively disabled, out of the tab order, unless `focusableWhenDisabled`. */
    disabled?: boolean;
    /**
     * Disabled, it stays focusable and in the tab order, `aria-disabled` instead of the native
     * attribute: a button that turns disabled as it is pressed (a write running) keeps focus.
     */
    focusableWhenDisabled?: boolean;
    /** What a press does. Its return value is ignored: a press is never left pending. */
    onClick?(event: MouseEvent<HTMLButtonElement>): void;
    className?: string;
    children: ReactNode;
  } & DataAttributes;

const DEFAULT_SIZE: Record<ButtonLook, ButtonSize> = { primary: "lg", secondary: "lg", soft: "md", select: "md", tool: "md" };

/** The attributes a look draws by: Toggle draws with them, and so can a part that looks like a button (a select tool's chip). */
export function lookAttributes({ look = "soft", size, round, iconOnly }: LookProps): DataAttributes {
  return {
    "data-button": "",
    "data-look": look,
    "data-size": size ?? DEFAULT_SIZE[look],
    "data-round": round ? "" : undefined,
    "data-icon-only": iconOnly ? "" : undefined,
  };
}

export function Button({ look, size, round, iconOnly, type = "button", disabled, focusableWhenDisabled, onClick, className, children, ...rest }: ButtonProps) {
  return (
    <SdkButton
      {...rest}
      {...lookAttributes({ look, size, round, iconOnly })}
      type={type}
      disabled={disabled}
      focusableWhenDisabled={focusableWhenDisabled}
      className={className}
      // UI SDK keeps a button pending while a returned Promise runs; Loupe's actions say their own progress.
      onClick={onClick && ((event) => void onClick(event as MouseEvent<HTMLButtonElement>))}
    >
      {children}
    </SdkButton>
  );
}
