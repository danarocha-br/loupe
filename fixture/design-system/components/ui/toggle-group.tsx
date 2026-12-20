"use client";

import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";

import { cn } from "@fixture/design-system/lib/utils";

function ToggleGroup({ className, ...props }: ToggleGroupPrimitive.Props<string>) {
  return (
    <ToggleGroupPrimitive
      data-slot="toggle-group"
      className={cn(
        "inline-flex gap-1 rounded-full border border-neutral-200 bg-white p-1",
        className,
      )}
      {...props}
    />
  );
}

function ToggleGroupItem({ className, ...props }: TogglePrimitive.Props<string>) {
  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      className={cn(
        "flex h-7 items-center justify-center gap-2 rounded-full px-3 text-[0.885rem] text-neutral-600 outline-none hover:bg-neutral-100 focus-visible:ring-3 focus-visible:ring-royal-300 focus-visible:outline-hidden data-pressed:bg-neutral-200/60 data-pressed:font-medium data-pressed:text-neutral-800",
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
