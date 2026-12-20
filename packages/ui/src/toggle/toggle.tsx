// Toggle: a button that stays pressed (ADR 0003). A native button with `aria-pressed`
// on UI SDK's `toggle`, behind Loupe's own interface. It draws with Button's variants,
// and marks the pressed state on top, in one of two tones; with `wrap`, Button's wrapping words.
// See toggle.md.

import { Toggle as SdkToggle } from "@ui-sdk/react/toggle";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { type VariantProps, variantAttributes } from "../button/button.js";
import type { DataAttributes } from "../data-attributes.js";
import { LockIcon } from "../icon/icon.js";


type NativeProps = Omit<ComponentPropsWithRef<"button">, "type" | "onClick" | "onChange" | "className" | "children" | "disabled" | "value" | "defaultValue">;

export type ToggleProps = NativeProps &
  VariantProps & {
    /** Pressed now. The caller keeps it: nothing changes until the caller passes the new value. */
    pressed: boolean;
    /** A press asks for the other state. */
    onPressedChange(pressed: boolean): void;
    /**
     * Whether the button itself shows it's pressed (the default). `false` when what it
     * presses shows elsewhere: the theme toggle, which turns the whole panel dark.
     */
    marksPressed?: boolean;
    /**
     * What pressed draws in place of `chosen`. `changed`: it holds something changed,
     * so it takes the strong changed wash, with a lock before its words (Hold open).
     */
    tone?: "changed";
    /**
     * Its words wrap rather than run past its slot, as Button's `wrap`: a label that can be long (an
     * Instance's name on a chip). It grows from its height, which pads its first line, its icon on
     * that line. An icon-only Toggle has no words to wrap, and stays square.
     */
    wrap?: boolean;
    disabled?: boolean;
    className?: string;
    children: ReactNode;
  } & DataAttributes;

export function Toggle({ variant, size, iconOnly, pressed, onPressedChange, marksPressed = true, tone, wrap = false, disabled, className, children, ...rest }: ToggleProps) {
  return (
    <SdkToggle
      {...rest}
      {...variantAttributes({ variant, size, iconOnly })}
      data-toggle=""
      data-unmarked={marksPressed ? undefined : ""}
      data-tone={tone}
      // Button's own wrap, drawn by button.css on any `[data-button]`.
      data-wrap={wrap ? "" : undefined}
      pressed={pressed}
      onPressedChange={(next) => onPressedChange(next)}
      disabled={disabled}
      className={className}
    >
      {tone === "changed" && pressed && marksPressed && <LockIcon size={12} />}
      {children}
    </SdkToggle>
  );
}
