"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type * as React from "react";

import { Button } from "@fixture/design-system/components/ui/button";
import { LineIcon } from "@fixture/design-system/components/ui/line-icon";
import {
  BACKDROP,
  DIALOG_DESCRIPTION,
  DIALOG_FOOTER,
  DIALOG_POPUP,
  DIALOG_TITLE,
} from "@fixture/design-system/lib/overlay";
import { cn } from "@fixture/design-system/lib/utils";

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogContent({ className, children, ...props }: DialogPrimitive.Popup.Props) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop data-slot="dialog-overlay" className={BACKDROP} />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(DIALOG_POPUP, className)}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          data-slot="dialog-close"
          aria-label="Close"
          className="absolute top-4.5 right-3.5 inline-flex size-7 items-center justify-center rounded-md transition-[background-color,border-color,color] duration-120 hover:bg-muted focus-visible:focus-ring"
        >
          <LineIcon name="close" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(DIALOG_TITLE, "pr-8", className)}
      {...props}
    />
  );
}

/** What the dialog is for. */
function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(DIALOG_DESCRIPTION, className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-footer" className={cn(DIALOG_FOOTER, className)} {...props} />;
}

function DialogCancel({
  variant = "outline",
  ...props
}: DialogPrimitive.Close.Props & Pick<React.ComponentProps<typeof Button>, "variant">) {
  return (
    <DialogPrimitive.Close
      data-slot="dialog-cancel"
      render={<Button variant={variant} />}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
};
