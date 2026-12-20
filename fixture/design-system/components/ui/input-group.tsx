"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import { cva } from "class-variance-authority";
import * as React from "react";

import { LineIcon } from "@fixture/design-system/components/ui/line-icon";
import { MENU_POPUP } from "@fixture/design-system/lib/overlay";
import { cn } from "@fixture/design-system/lib/utils";

const GROUP =
  "flex h-11 w-full items-center gap-2 rounded-lg border border-border bg-muted p-1 pl-3 text-muted-foreground transition-[background-color,border-color,color] duration-120 not-has-aria-invalid:hover:border-foreground/30 has-aria-invalid:border-destructive has-focus-visible:focus-ring";
// 16px under a finger: iOS zooms the page into a smaller field.
const CONTROL =
  "flex h-full min-w-0 flex-1 items-center rounded-md bg-popover px-3 text-sm text-foreground shadow-xs focus-visible:outline-hidden pointer-coarse:text-base";

const statusVariants = cva("mr-2", {
  variants: {
    status: {
      checking: "animate-spin motion-reduce:animate-none",
      valid: "text-primary",
      warning: "text-warning",
      error: "text-destructive",
    },
  },
});

type FieldProps = {
  label: string;
  icon: React.ComponentProps<typeof LineIcon>["name"];
};

type InputFieldProps = Omit<React.ComponentProps<"input">, "id"> &
  FieldProps & {
    /** What is known of the value so far, drawn at its end. */
    status?: "checking" | "valid" | "warning" | "error";
    /** A line under the field, about its status. */
    message?: string;
  };

/** Orbix's field: an icon, then the input in a well of its own. */
function InputField({ className, label, icon, status, message, ...props }: InputFieldProps) {
  const id = React.useId();

  return (
    <div data-slot="input-field" className={cn("grid", className)}>
      <label htmlFor={id} className="text-sm leading-none font-medium">
        {label}
      </label>
      <div className={cn(GROUP, "mt-2")}>
        <LineIcon name={icon} />
        <input
          id={id}
          aria-describedby={`${id}-message`}
          aria-invalid={status === "error" || undefined}
          className={cn(CONTROL, "placeholder:text-muted-foreground")}
          {...props}
        />
        {status && (
          <LineIcon
            name={status === "checking" ? "loader" : status === "valid" ? "check" : "warning"}
            size="xs"
            className={statusVariants({ status })}
          />
        )}
      </div>
      {/* On the page while empty too, taking no room: a live region added with its text may go unheard. */}
      <p
        id={`${id}-message`}
        aria-live="polite"
        className={cn(
          "text-xs not-empty:mt-2",
          status === "error" ? "text-destructive" : "text-warning",
        )}
      >
        {message}
      </p>
    </div>
  );
}

type SelectFieldProps = FieldProps & {
  className?: string;
  value: string;
  onValueChange(value: string): void;
  /** Each description is under its option's label, and the chosen one's under the field. */
  options: { value: string; label: string; description?: string }[];
};

function SelectField({
  className,
  label,
  icon,
  value,
  onValueChange,
  options,
}: SelectFieldProps) {
  const id = React.useId();
  const description = options.find((option) => option.value === value)?.description;

  return (
    <div data-slot="select-field" className={cn("grid gap-2", className)}>
      <span id={id} className="text-sm leading-none font-medium">
        {label}
      </span>
      <div className={GROUP}>
        <LineIcon name={icon} />
        <SelectPrimitive.Root
          items={options}
          value={value}
          onValueChange={(next) => next !== null && onValueChange(next)}
        >
          <SelectPrimitive.Trigger
            aria-labelledby={id}
            aria-describedby={description ? `${id}-description` : undefined}
            className={cn(CONTROL, "cursor-pointer justify-between")}
          >
            <SelectPrimitive.Value />
            <LineIcon name="chevronsUpDown" className="text-muted-foreground" />
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Positioner
              alignItemWithTrigger={false}
              sideOffset={4}
              className="isolate z-50 outline-none"
            >
              <SelectPrimitive.Popup className={cn(MENU_POPUP, "min-w-(--anchor-width)")}>
                {options.map((option) => (
                  <SelectPrimitive.Item
                    key={option.value}
                    value={option.value}
                    className="flex cursor-default items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm select-none focus-visible:outline-hidden data-highlighted:bg-muted"
                  >
                    <span className="grid">
                      <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                      {option.description && (
                        <span className="text-xs text-muted-foreground">{option.description}</span>
                      )}
                    </span>
                    <SelectPrimitive.ItemIndicator className="text-primary">
                      <LineIcon name="check" />
                    </SelectPrimitive.ItemIndicator>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Popup>
            </SelectPrimitive.Positioner>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
      </div>
      {description && (
        <p id={`${id}-description`} className="text-xs text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );
}

export { InputField, SelectField };
