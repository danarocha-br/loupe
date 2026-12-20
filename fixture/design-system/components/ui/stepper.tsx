import type * as React from "react";

import { cn } from "@fixture/design-system/lib/utils";

/** Which of a few steps is open, as a row of bars. `linear` fills those before it too. */
function Stepper({
  className,
  count,
  current,
  linear = false,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  count: number;
  current: number;
  linear?: boolean;
}) {
  return (
    <div
      data-slot="stepper"
      role="img"
      aria-label={`Step ${current} of ${count}`}
      className={cn("flex gap-2", className)}
      {...props}
    >
      {Array.from({ length: count }, (_, index) => index + 1).map((step) => (
        <span
          key={step}
          className={cn(
            "h-1 flex-1 rounded-sm transition-colors",
            step === current || (linear && step < current) ? "bg-forest-400" : "bg-neutral-200",
          )}
        />
      ))}
    </div>
  );
}

export { Stepper };
