import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@fixture/design-system/lib/utils";

// Compasso's Stack: a flex box whose gap is a step of its spacing scale.
const stackVariants = cva("box-border flex", {
  variants: {
    direction: {
      row: "flex-row",
      column: "flex-col",
    },
    align: {
      start: "items-start",
      center: "items-center",
      end: "items-end",
      stretch: "items-stretch",
    },
    justify: {
      start: "justify-start",
      center: "justify-center",
      end: "justify-end",
      between: "justify-between",
    },
    gap: {
      none: "gap-0",
      xs: "gap-1",
      sm: "gap-2",
      md: "gap-4",
      lg: "gap-6",
      xl: "gap-12",
    },
  },
  defaultVariants: {
    direction: "row",
    align: "start",
    justify: "start",
    gap: "sm",
  },
});

function Stack({
  className,
  direction = "row",
  align = "start",
  justify = "start",
  gap = "sm",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof stackVariants>) {
  return (
    <div
      data-slot="stack"
      className={cn(stackVariants({ direction, align, justify, gap }), className)}
      {...props}
    />
  );
}

export { Stack, stackVariants };
