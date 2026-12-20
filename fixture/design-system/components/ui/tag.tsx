import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@fixture/design-system/lib/utils";

// Compasso's Badge, under a name the fixture's own Badge leaves free.
const tagVariants = cva(
  "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 border border-transparent px-2 text-[0.8rem] font-medium whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "",
        info: "",
        warning: "",
        success: "",
        danger: "",
      },
      appearance: {
        filled: "",
        outlined: "",
        inverted: "",
      },
      shape: {
        boxed: "rounded-sm",
        pill: "rounded-full",
      },
    },
    compoundVariants: [
      { tone: "neutral", appearance: "filled", class: "bg-neutral-300/40 text-neutral-700" },
      { tone: "neutral", appearance: "outlined", class: "border-neutral-600 text-neutral-600" },
      { tone: "neutral", appearance: "inverted", class: "bg-neutral-600 text-white" },
      { tone: "info", appearance: "filled", class: "bg-royal-100 text-royal-600" },
      { tone: "info", appearance: "outlined", class: "border-royal-600 text-royal-600" },
      { tone: "info", appearance: "inverted", class: "bg-royal-600 text-royal-50" },
      { tone: "warning", appearance: "filled", class: "bg-macaroni-200 text-neutral-800" },
      { tone: "warning", appearance: "outlined", class: "border-macaroni-700 text-neutral-800" },
      { tone: "warning", appearance: "inverted", class: "bg-macaroni-700 text-neutral-800" },
      { tone: "success", appearance: "filled", class: "bg-forest-100 text-forest-600" },
      { tone: "success", appearance: "outlined", class: "border-forest-600 text-forest-600" },
      { tone: "success", appearance: "inverted", class: "bg-forest-600 text-white" },
      { tone: "danger", appearance: "filled", class: "bg-froly-100 text-froly-800" },
      { tone: "danger", appearance: "outlined", class: "border-froly-700 text-froly-800" },
      { tone: "danger", appearance: "inverted", class: "bg-froly-800 text-white" },
    ],
    defaultVariants: {
      tone: "neutral",
      appearance: "filled",
      shape: "pill",
    },
  },
);

function Tag({
  className,
  tone = "neutral",
  appearance = "filled",
  shape = "pill",
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof tagVariants>) {
  return (
    <span
      data-slot="tag"
      className={cn(tagVariants({ tone, appearance, shape }), className)}
      {...props}
    />
  );
}

export { Tag, tagVariants };
