"use client";

import { Toast as ToastPrimitive } from "@base-ui/react/toast";

import { Button } from "@fixture/design-system/components/ui/button";
import { LineIcon } from "@fixture/design-system/components/ui/line-icon";

const manager = ToastPrimitive.createToastManager();

// Long enough to read what happened, then reach the button.
const UNDO_TIMEOUT_MS = 10_000;

type ToastOptions = {
  /** Takes back what the toast says was done. The toast stays longer, and closes once it runs. */
  undo?: () => void;
};

/** Says a thing is done, at the bottom of the window, for a few seconds or until the next one. */
function toast(title: string, { undo }: ToastOptions = {}) {
  if (!undo) {
    manager.add({ title });
    return;
  }

  const id = manager.add({
    title,
    timeout: UNDO_TIMEOUT_MS,
    actionProps: {
      children: "Undo",
      onClick: () => {
        manager.close(id);
        undo();
      },
    },
  });
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager();

  return toasts.map((item) => (
    <ToastPrimitive.Root
      key={item.id}
      toast={item}
      data-slot="toast"
      className="flex items-center gap-2 rounded-lg bg-popover px-4 py-3 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 transition-[opacity,translate] duration-200 ease-out data-ending-style:opacity-0 data-ending-style:duration-120 data-limited:hidden data-starting-style:opacity-0 motion-safe:data-starting-style:translate-y-2"
    >
      <LineIcon name="circleCheck" className="text-primary" />
      <ToastPrimitive.Title className="min-w-0 wrap-anywhere" />
      {/* Drawn only where the toast has an undo, and no taller than a toast without one. */}
      <ToastPrimitive.Action
        render={<Button variant="outline" size="sm" className="-my-1.5 -mr-1.5 ml-2" />}
      />
    </ToastPrimitive.Root>
  ));
}

/** Where toasts show: once, in the app's shell. */
function Toaster() {
  return (
    <ToastPrimitive.Provider toastManager={manager} limit={1}>
      <ToastPrimitive.Portal>
        <ToastPrimitive.Viewport className="fixed bottom-4 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col gap-2 outline-none">
          <ToastList />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  );
}

export { Toaster, toast };
