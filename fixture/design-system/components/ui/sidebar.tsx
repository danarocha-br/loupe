"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import * as React from "react";

import { LineIcon } from "@fixture/design-system/components/ui/line-icon";
import { BACKDROP, MENU_POPUP } from "@fixture/design-system/lib/overlay";
import { cn } from "@fixture/design-system/lib/utils";

type IconName = React.ComponentProps<typeof LineIcon>["name"];

// Collapsed, only its icon is drawn; its words stay for a screen reader.
const ROW =
  "flex h-8 w-full items-center gap-2 overflow-hidden rounded-md px-1 text-left text-sm transition-[background-color,border-color,color] duration-120 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:focus-ring";
const WORDS = "min-w-0 flex-1 truncate group-data-collapsed/sidebar:sr-only";

const CollapsedContext = React.createContext(false);

/** The row's words beside it, on hover and on focus, while only its icon is drawn. */
function RowTooltip({ label, children }: { label: string; children: React.ReactElement }) {
  const collapsed = React.useContext(CollapsedContext);

  return (
    <TooltipPrimitive.Root disabled={!collapsed}>
      <TooltipPrimitive.Trigger delay={200} render={children} />
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner side="right" sideOffset={8} className="isolate z-50">
          <TooltipPrimitive.Popup className="rounded-md border border-transparent bg-primary px-2 py-1 text-xs text-primary-foreground">
            {label}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

/** Beside the page where its container is wide enough; a SidebarSheet where it isn't. */
function Sidebar({
  className,
  collapsed = false,
  ...props
}: React.ComponentProps<"aside"> & { collapsed?: boolean }) {
  return (
    <CollapsedContext value={collapsed}>
      <aside
        data-slot="sidebar"
        data-collapsed={collapsed ? "" : undefined}
        className={cn(
          "group/sidebar hidden h-svh w-64 shrink-0 flex-col p-2 transition-[width] duration-200 ease-out data-collapsed:w-16 motion-reduce:transition-none @3xl:flex",
          className,
        )}
        {...props}
      />
    </CollapsedContext>
  );
}

function SidebarSheet({
  open,
  onOpenChange,
  label,
  children,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className={BACKDROP} />
        <DialogPrimitive.Popup
          data-slot="sidebar-sheet"
          aria-label={label}
          className="group/sidebar fixed inset-y-0 left-0 z-50 flex w-72 max-w-[calc(100%-3rem)] flex-col bg-background p-2 text-foreground shadow-lg transition-[opacity,translate] duration-300 ease-out outline-none data-ending-style:duration-200 motion-safe:data-starting-style:-translate-x-full motion-safe:data-ending-style:-translate-x-full motion-reduce:data-starting-style:opacity-0 motion-reduce:data-ending-style:opacity-0"
        >
          {children}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function SidebarTrigger({
  className,
  label,
  ...props
}: Omit<React.ComponentProps<"button">, "children"> & { label: string }) {
  return (
    <button
      type="button"
      data-slot="sidebar-trigger"
      aria-label={label}
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-md transition-[background-color,border-color,color] duration-120 hover:bg-muted focus-visible:focus-ring",
        className,
      )}
      {...props}
    >
      <LineIcon name="sidebar" />
    </button>
  );
}

function SidebarItem({
  className,
  icon,
  label,
  active = false,
  ...props
}: Omit<React.ComponentProps<"a">, "children"> & {
  icon: IconName;
  label: string;
  active?: boolean;
}) {
  return (
    <RowTooltip label={label}>
      <a
        data-slot="sidebar-item"
        aria-current={active ? "page" : undefined}
        className={cn(
          ROW,
          "aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium aria-[current=page]:text-sidebar-accent-foreground",
          className,
        )}
        {...props}
      >
        {/* As wide as an avatar, so every row's words start on one line. */}
        <span className="flex size-6 shrink-0 items-center justify-center">
          <LineIcon name={icon} />
        </span>
        <span className={WORDS}>{label}</span>
      </a>
    </RowTooltip>
  );
}

type SidebarMenuItem = {
  label: string;
  /** Drawn before its words: an icon, or an avatar. */
  mark: React.ReactNode;
  /** Set on the items to choose among: whether it is the one chosen. The others are actions. */
  checked?: boolean;
};

const MENU_ITEM =
  "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm select-none focus-visible:outline-hidden data-highlighted:bg-muted";

function SidebarMenuItemContent({ label, mark }: SidebarMenuItem) {
  return (
    <>
      <span className="flex size-6 items-center justify-center text-muted-foreground">{mark}</span>
      <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
    </>
  );
}

/**
 * A row that opens a menu: the organization at the top, the person at the bottom. On the
 * primitive, not DropdownMenu, so a page's count of DropdownMenus is of its own.
 */
function SidebarMenu({
  label,
  mark,
  items,
  side = "bottom",
  switcher = false,
}: {
  label: string;
  mark: React.ReactNode;
  items: SidebarMenuItem[];
  side?: "top" | "bottom";
  /** Whether it chooses among its items, which its arrows say. */
  switcher?: boolean;
}) {
  const choices = items.filter(({ checked }) => checked !== undefined);
  const actions = items.filter(({ checked }) => checked === undefined);

  return (
    <MenuPrimitive.Root>
      <RowTooltip label={label}>
        <MenuPrimitive.Trigger className={cn(ROW, "h-9 group-data-collapsed/sidebar:pl-2")}>
          {mark}
          <span className={cn(WORDS, switcher && "font-medium")}>{label}</span>
          {switcher && (
            <LineIcon
              name="chevronsUpDown"
              className="mr-1 text-muted-foreground group-data-collapsed/sidebar:hidden"
            />
          )}
        </MenuPrimitive.Trigger>
      </RowTooltip>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Positioner
          align="start"
          side={side}
          sideOffset={4}
          className="isolate z-50 outline-none"
        >
          <MenuPrimitive.Popup
            className={cn(MENU_POPUP, "max-w-[min(20rem,var(--available-width))] min-w-56")}
          >
            {choices.length > 0 && (
              <MenuPrimitive.RadioGroup value={choices.find(({ checked }) => checked)?.label}>
                {choices.map((item) => (
                  <MenuPrimitive.RadioItem
                    key={item.label}
                    value={item.label}
                    closeOnClick
                    className={MENU_ITEM}
                  >
                    <SidebarMenuItemContent {...item} />
                    <MenuPrimitive.RadioItemIndicator>
                      <LineIcon name="check" className="text-primary" />
                    </MenuPrimitive.RadioItemIndicator>
                  </MenuPrimitive.RadioItem>
                ))}
              </MenuPrimitive.RadioGroup>
            )}
            <MenuPrimitive.Group>
              {/* In full, since the row cuts it short. A switcher's choices already say it. */}
              {!switcher && (
                <MenuPrimitive.GroupLabel className="px-2 py-1.5 text-sm font-medium wrap-anywhere">
                  {label}
                </MenuPrimitive.GroupLabel>
              )}
              {actions.map((item) => (
                <MenuPrimitive.Item key={item.label} className={MENU_ITEM}>
                  <SidebarMenuItemContent {...item} />
                </MenuPrimitive.Item>
              ))}
            </MenuPrimitive.Group>
          </MenuPrimitive.Popup>
        </MenuPrimitive.Positioner>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  );
}

/** The page beside the sidebar: a card that scrolls on its own. */
function SidebarInset({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn(
        "@container/inset relative h-svh min-w-0 flex-1 overflow-y-auto bg-card @3xl:my-2 @3xl:mr-2 @3xl:h-[calc(100svh-1rem)] @3xl:rounded-lg @3xl:border @3xl:border-border",
        className,
      )}
      {...props}
    />
  );
}

export { Sidebar, SidebarInset, SidebarItem, SidebarMenu, SidebarSheet, SidebarTrigger };
