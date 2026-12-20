import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@fixture/design-system/lib/utils";

// Compasso's Text: its own type scale, and figures that line up in a column.
const textVariants = cva("block tabular-nums", {
  variants: {
    size: {
      xxs: "text-[0.625rem]",
      xs: "text-[0.8rem]",
      sm: "text-[0.885rem]",
      md: "text-[1.0625rem]",
      lg: "text-[1.275rem]",
      xl: "text-[1.53rem]",
      "2xl": "text-[1.836rem]",
    },
    tone: {
      body: "text-neutral-800",
      lighter: "text-neutral-600",
      caption: "text-neutral-500",
      danger: "text-froly-800",
      success: "text-forest-600",
    },
    weight: {
      regular: "font-normal",
      medium: "font-medium",
      semibold: "font-semibold",
    },
    align: {
      left: "text-left",
      center: "text-center",
      right: "text-right",
    },
    leading: {
      tight: "leading-tight",
      snug: "leading-snug",
      normal: "leading-normal",
      relaxed: "leading-relaxed",
    },
  },
  defaultVariants: {
    size: "md",
    tone: "body",
    weight: "regular",
    align: "left",
    leading: "relaxed",
  },
});

function Text({
  className,
  size = "md",
  tone = "body",
  weight = "regular",
  align = "left",
  leading = "relaxed",
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof textVariants>) {
  return (
    <span
      data-slot="text"
      className={cn(textVariants({ size, tone, weight, align, leading }), className)}
      {...props}
    />
  );
}

export { Text, textVariants };
