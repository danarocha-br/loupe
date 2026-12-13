// Field: a text control with its label, an optional hint and marker, and its error
// (ADR 0003). UI SDK's `field` with its `input` or `textarea`, behind Loupe's own
// interface: plain props, the caller keeps the value. See field.md.

import { Field as SdkField, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import type { ComponentPropsWithRef, ReactNode } from "react";
import type { DataAttributes } from "../data-attributes.js";

/**
 * `field`: a box to type in, 36px, a multiline one growing with its text. `well`: a fixed
 * window onto a long read-only text that fades out at its foot.
 */
export type FieldVariant = "field" | "well";

type Shared = {
  /** Names the control: visible above it, or only to a screen reader with `labelHidden`. */
  label: string;
  /** The label is said, not shown: the row around the field already shows its name. */
  labelHidden?: boolean;
  /** The marker after the label, like "optional", in the caller's words. */
  optional?: string;
  /** Under the control, describing it. */
  hint?: ReactNode;
  /** The hint is said, not shown: it describes the control to a screen reader only. */
  hintHidden?: boolean;
  /** Under the control while there is one: it marks the control invalid and describes it. */
  error?: string;
  variant?: FieldVariant;
  value: string;
  /** What was typed. The caller keeps the value: nothing changes until it passes the new one. */
  onValueChange?(value: string): void;
  /** On the field around the label and the control, for the view's layout. */
  className?: string;
};

type Native<Tag extends "input" | "textarea"> = Omit<
  ComponentPropsWithRef<Tag>,
  "value" | "defaultValue" | "onChange" | "onSubmit" | "className" | "children" | "aria-label" | "aria-labelledby" | "aria-describedby" | "aria-invalid"
>;

export type FieldProps = Shared &
  DataAttributes &
  (({ multiline?: false } & Native<"input">) | ({ multiline: true } & Native<"textarea">));

export function Field(props: FieldProps) {
  const { label, labelHidden, optional, hint, hintHidden, error, variant = "field", value, onValueChange, className, ...control } = props;
  // The union's two halves differ only in the element: split it once, here.
  const { multiline, rows, ...native } = control as { multiline?: boolean; rows?: number } & DataAttributes;
  const shared = { value, onValueChange: (next: string) => onValueChange?.(next), "data-field-control": "" };
  return (
    <SdkField invalid={error === undefined ? undefined : true} className={className} data-field="" data-variant={variant}>
      <FieldLabel className={labelHidden ? "sr-only" : undefined} data-field-label="">
        {label}
        {optional && (
          <>
            {" "}
            <span data-field-optional="">{optional}</span>
          </>
        )}
      </FieldLabel>
      <div data-field-box="">
        {multiline ? (
          // One row to start from, where the browser has no `field-sizing` and UI SDK measures.
          <Textarea {...(native as Native<"textarea">)} {...shared} rows={rows ?? (variant === "field" ? 1 : undefined)} autoResize={variant === "field"} />
        ) : (
          <Input {...(native as Native<"input">)} {...shared} />
        )}
      </div>
      {hint !== undefined && (
        <FieldDescription className={hintHidden ? "sr-only" : undefined} data-field-hint="">
          {hint}
        </FieldDescription>
      )}
      {/* A description, not UI SDK's FieldError: that one announces itself into the host's
          document, outside the surface. The caller moves focus here, which reads the
          error, or announces it when focus is here already (field.md). */}
      {error !== undefined && <FieldDescription data-field-error="">{error}</FieldDescription>}
    </SdkField>
  );
}

/** Longest a focus waits for UI SDK to describe the control by its error: one render, in practice. */
const DESCRIBED_WITHIN_MS = 250;

/**
 * Focuses a Field's control once its error describes it, so a screen reader reads the
 * error as focus lands. UI SDK links a new error to the control a render after the error
 * appears; a caller that sets an error and focuses the field at once would have focus
 * land on a control that says nothing of it. Without an error, it focuses at once.
 */
export function focusField(control: HTMLElement | null): void {
  if (!control) return;
  const error = control.closest("[data-field]")?.querySelector<HTMLElement>("[data-field-error]");
  const described = () => !error || (control.getAttribute("aria-describedby") ?? "").split(/\s+/).includes(error.id);
  if (described()) {
    control.focus();
    return;
  }
  const done = () => {
    observer.disconnect();
    clearTimeout(timer);
    if (control.isConnected) control.focus();
  };
  const observer = new MutationObserver(() => described() && done());
  observer.observe(control, { attributes: true, attributeFilter: ["aria-describedby"] });
  // Focus goes there anyway: never left nowhere if UI SDK changes how it links the error.
  const timer = setTimeout(done, DESCRIBED_WITHIN_MS);
}
