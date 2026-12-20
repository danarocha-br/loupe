// What opens over the page, drawn one way: the dialogs on one sheet, the menus on another. Each
// leaves sooner than it came. Where less motion is asked for, they fade and nothing moves.

/** Behind a dialog, or the sidebar's sheet. */
export const BACKDROP =
  "fixed inset-0 isolate z-50 bg-black/10 backdrop-blur-xs transition-opacity duration-200 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-120";

/**
 * A dialog's sheet. Its top holds still, so a message that turns up inside makes it grow
 * downwards, not jump: 24% down the window, or higher where the window is short.
 */
export const DIALOG_POPUP =
  "fixed top-(--dialog-top) left-1/2 z-50 max-h-[calc(100dvh-var(--dialog-top)-1rem)] w-full max-w-[min(24rem,calc(100%-2rem))] -translate-x-1/2 origin-top overflow-y-auto overscroll-contain rounded-xl bg-popover p-5 text-popover-foreground shadow-dialog ring-1 ring-foreground/10 outline-none transition-[opacity,scale] duration-200 ease-out [--dialog-top:max(1rem,min(24dvh,50dvh-11rem))] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-120 motion-safe:data-starting-style:scale-98 motion-safe:data-ending-style:scale-99 forced-colors:border";

export const DIALOG_TITLE = "text-base font-semibold text-balance";
export const DIALOG_DESCRIPTION = "mt-1 text-sm text-pretty text-muted-foreground";
export const DIALOG_FOOTER = "mt-5 flex justify-end gap-2";

/** A menu's sheet, or a select's. It grows from the side its trigger is on. */
export const MENU_POPUP =
  "origin-(--transform-origin) rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none transition-[opacity,scale] duration-150 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-100 motion-safe:data-starting-style:scale-97 motion-safe:data-ending-style:scale-97 forced-colors:border";
