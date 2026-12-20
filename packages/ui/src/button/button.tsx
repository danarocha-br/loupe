// Button: runs an action (ADR 0003). A native button on UI SDK's `button`, behind
// Loupe's own interface: plain props, and a variant from DESIGN.md's "Buttons": five variants
// at two heights. See button.md.

import { Button as SdkButton } from "@ui-sdk/react/button";
import type { ComponentPropsWithRef, MouseEvent, ReactNode } from "react";
import type { DataAttributes } from "../data-attributes.js";


/**
 * `primary`: the ink fill kept for a main action (Copy with these details, a held record's Keep). `secondary`: a raised button with a ring
 * (Cancel, Try again). `soft`: a `sunk` fill (Discard, Reset this Instance). `select`: the selection's
 * wash and words (Widen, Narrow). `tool`: a bare glyph, or a glyph and its word (a prop's Reset in
 * its held notice, a flag's Clear).
 */
export type ButtonVariant = "primary" | "secondary" | "soft" | "select" | "tool";

/** A height, its corner following it: `md` 28px, `lg` 36px. */
export type ButtonSize = "md" | "lg";

/** The variant: what `button.css` styles, and what Toggle draws with too. */
export type VariantProps = {
  variant?: ButtonVariant;
  /** `md` (28px) for soft, select and tool, `lg` (36px) for primary and secondary, unless given. */
  size?: ButtonSize;
  /** Square, its width its height: an icon with its name for a screen reader beside it. */
  iconOnly?: boolean;
  /**
   * Its words wrap rather than run past its slot: a label that can be long (a scope's name, what a
   * prop goes back to, an Instance's name on a chip). It grows from its height, which pads its first
   * line, its icon on that line. Icon only, it has no words to wrap, and stays square.
   */
  wrap?: boolean;
};

type NativeProps = Omit<ComponentPropsWithRef<"button">, "type" | "onClick" | "className" | "children" | "disabled">;

export type ButtonProps = NativeProps &
  VariantProps & {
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

const DEFAULT_SIZE: Record<ButtonVariant, ButtonSize> = { primary: "lg", secondary: "lg", soft: "md", select: "md", tool: "md" };

/** The attributes a variant draws by: Toggle draws with them, and so can a part that looks like a button (a select tool's chip). */
export function variantAttributes({ variant = "soft", size, iconOnly, wrap }: VariantProps): DataAttributes {
  return {
    "data-button": "",
    "data-variant": variant,
    "data-size": size ?? DEFAULT_SIZE[variant],
    "data-icon-only": iconOnly ? "" : undefined,
    // Only when asked: Button and Toggle always pass it, and a part that spreads these over its own
    // attributes (AlertDialogClose) keeps a `data-wrap` its caller gave it.
    ...(wrap === undefined ? {} : { "data-wrap": wrap ? "" : undefined }),
  };
}

export function Button({ variant, size, iconOnly = false, wrap = false, type = "button", disabled = false, focusableWhenDisabled = false, onClick, className, children, ...rest }: ButtonProps) {
  return (
    <SdkButton
      {...rest}
      {...variantAttributes({ variant, size, iconOnly, wrap })}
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
