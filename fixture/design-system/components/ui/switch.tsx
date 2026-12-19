"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import { cn } from "@fixture/design-system/lib/utils";

function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & { size?: "sm" | "default" }) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "group/switch inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full bg-neutral-300 p-0.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-royal-300 focus-visible:outline-hidden data-checked:bg-royal-600 data-[size=sm]:h-5 data-[size=sm]:w-9",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="aspect-square h-full rounded-full bg-white shadow-sm transition-transform data-checked:translate-x-5 group-data-[size=sm]/switch:data-checked:translate-x-4 motion-reduce:transition-none" />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
