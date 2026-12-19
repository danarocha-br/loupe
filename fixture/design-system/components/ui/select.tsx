"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { Icon } from "@fixture/design-system/components/ui/icon";
import { cn } from "@fixture/design-system/lib/utils";

const selectVariants = cva(
  "group/select flex cursor-pointer items-center text-left text-neutral-800 transition-colors outline-none",
  {
    variants: {
      variant: {
        // A form's field, the row a pill TextField is.
        field:
          "h-11 w-full rounded-full border border-neutral-200 bg-neutral-100 text-[0.95rem] hover:border-royal-600 hover:bg-white focus-visible:border-royal-600 data-popup-open:border-royal-600",
        // A quiet choice in a bar.
        menu: "h-9 gap-2 rounded-sm px-2 text-[0.885rem] hover:bg-neutral-200/30 focus-visible:ring-3 focus-visible:ring-royal-300 focus-visible:outline-hidden",
      },
    },
    defaultVariants: {
      variant: "field",
    },
  },
);

type SelectOption = {
  value: string;
  label: string;
  /** Drawn before its words: a flag, a status's dot. */
  mark?: React.ReactNode;
};

type SelectProps = VariantProps<typeof selectVariants> & {
  label: string;
  value: string;
  onValueChange(value: string): void;
  options: SelectOption[];
  className?: string;
};

function Select({
  className,
  variant = "field",
  label,
  value,
  onValueChange,
  options,
}: SelectProps) {
  const chosen = options.find((option) => option.value === value);

  return (
    <SelectPrimitive.Root
      items={options}
      modal={false}
      value={value}
      onValueChange={(next) => next !== null && onValueChange(next)}
    >
      <SelectPrimitive.Trigger
        data-slot="select"
        aria-label={`${label}: ${chosen?.label ?? "none"}`}
        className={cn(selectVariants({ variant }), className)}
      >
        {variant === "field" && (
          <span className="w-2/5 shrink-0 truncate pl-4 text-[0.8rem] font-medium text-neutral-500">
            {label}
          </span>
        )}
        <span
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2",
            variant === "field" &&
              "h-full rounded-full bg-white pr-3 pl-4 transition-colors group-hover/select:bg-royal-500 group-hover/select:text-white group-focus-visible/select:bg-royal-500 group-focus-visible/select:text-white",
          )}
        >
          {chosen?.mark}
          <span className="min-w-0 flex-1 truncate">
            <SelectPrimitive.Value />
          </span>
          <Icon name="chevronDown" size="xs" />
        </span>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner
          alignItemWithTrigger={false}
          sideOffset={4}
          className="isolate z-50 outline-none"
        >
          <SelectPrimitive.Popup
            data-slot="select-content"
            className="max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto rounded-md bg-white p-2 text-neutral-800 shadow-document ring-1 ring-neutral-800/10 outline-none"
          >
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                className="flex h-8 cursor-default items-center gap-2 rounded-sm px-2 text-[0.885rem] outline-none select-none data-highlighted:bg-royal-500 data-highlighted:text-white"
              >
                {option.mark}
                <SelectPrimitive.ItemText className="flex-1 whitespace-nowrap">
                  {option.label}
                </SelectPrimitive.ItemText>
                <span className="size-4">
                  <SelectPrimitive.ItemIndicator>
                    <Icon name="check" size="xs" />
                  </SelectPrimitive.ItemIndicator>
                </span>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

export { Select, selectVariants };
