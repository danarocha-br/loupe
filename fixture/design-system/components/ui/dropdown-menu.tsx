"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import type * as React from "react";

import { MENU_POPUP } from "@fixture/design-system/lib/overlay";
import { cn } from "@fixture/design-system/lib/utils";

function DropdownMenu({ ...props }: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({
  align = "end",
  side = "bottom",
  sideOffset = 4,
  className,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<MenuPrimitive.Positioner.Props, "align" | "side" | "sideOffset">) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        className="isolate z-50 outline-none"
        align={align}
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(MENU_POPUP, "min-w-32", className)}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function DropdownMenuItem({
  className,
  variant = "default",
  description,
  children,
  ...props
}: MenuPrimitive.Item.Props & {
  variant?: "default" | "destructive";
  /** A line under the item's text, about what choosing it does. */
  description?: string;
}) {
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-variant={variant}
      className={cn(
        "relative flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm select-none focus-visible:outline-hidden data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50 data-[variant=destructive]:text-destructive",
        description && "max-w-56 flex-col items-start gap-0",
        className,
      )}
      {...props}
    >
      {children}
      {description && (
        <span className="text-xs text-pretty text-muted-foreground">{description}</span>
      )}
    </MenuPrimitive.Item>
  );
}

/** A line about the menu, such as why its items are off. Name it in the content's aria-describedby. */
function DropdownMenuNote({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="dropdown-menu-note"
      className={cn("max-w-56 px-2 py-1.5 text-xs text-pretty text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuNote,
  DropdownMenuTrigger,
};
