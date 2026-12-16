import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@fixture/design-system/lib/utils";

const avatarVariants = cva(
  "inline-flex shrink-0 items-center justify-center overflow-hidden font-medium select-none",
  {
    variants: {
      size: {
        sm: "size-6 text-xs",
        default: "size-8 text-xs",
        lg: "size-14 text-lg",
      },
      // A person is round, an organization square.
      shape: {
        circle: "rounded-full",
        square: "rounded-md data-[size=lg]:rounded-xl",
      },
      tone: {
        neutral: "bg-muted text-muted-foreground",
        // An organization's, or the product's own.
        brand: "bg-brand text-brand-foreground",
        // A person's, one of four.
        pear: "bg-identity-pear text-identity-pear-foreground",
        blush: "bg-identity-blush text-identity-blush-foreground",
        ice: "bg-identity-ice text-identity-ice-foreground",
        sand: "bg-identity-sand text-identity-sand-foreground",
      },
    },
    defaultVariants: {
      size: "default",
      shape: "circle",
      tone: "neutral",
    },
  },
);

/** The first letters of its first and last words. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : [words[0]];
  return letters.map((word) => word?.[0] ?? "").join("").toUpperCase();
}

/** Initials for whoever the words beside it name, so hidden from a screen reader. */
function Avatar({
  className,
  name,
  size = "default",
  shape = "circle",
  tone = "neutral",
  ...props
}: Omit<React.ComponentProps<"span">, "children"> &
  VariantProps<typeof avatarVariants> & {
    name: string;
  }) {
  return (
    <span
      data-slot="avatar"
      data-size={size}
      aria-hidden="true"
      className={cn(avatarVariants({ size, shape, tone }), className)}
      {...props}
    >
      {initials(name)}
    </span>
  );
}

export { Avatar, avatarVariants };
