"use client";

import type { ReactNode } from "react";

import { cn } from "@fixture/design-system/lib/utils";

type InvoiceSectionProps = {
  /** Its heading, which is also the button that selects it in the editor. */
  heading: ReactNode;
  headingClassName?: string;
  className?: string;
  view: "editor" | "preview";
  isActive: boolean;
  onSelect(): void;
  children?: ReactNode;
};

const DOTS = ["top-2 left-2", "top-2 right-2", "bottom-2 left-2", "bottom-2 right-2"];

// One block of the document. In the editor a click anywhere in it selects it, and
// its heading does the same from the keyboard; in the preview it is plain paper.
export function InvoiceSection({
  heading,
  headingClassName,
  className,
  view,
  isActive,
  onSelect,
  children,
}: InvoiceSectionProps) {
  const editing = view === "editor";
  const marked = editing && isActive;

  return (
    <section
      onClick={editing ? onSelect : undefined}
      className={cn(
        "relative border-neutral-200/70 transition-colors",
        editing && "cursor-pointer hover:bg-neutral-50",
        marked && "bg-royal-50/40 hover:bg-royal-50/60",
        className,
      )}
    >
      {editing ? (
        <button
          type="button"
          aria-pressed={isActive}
          className={cn(
            "block cursor-pointer rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-royal-300 focus-visible:outline-hidden",
            headingClassName,
          )}
        >
          {heading}
        </button>
      ) : (
        <div className={headingClassName}>{heading}</div>
      )}
      {children}
      {marked &&
        DOTS.map((corner) => (
          <span
            key={corner}
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute size-1.5 rounded-full bg-royal-300 motion-safe:animate-bounce print:hidden",
              corner,
            )}
          />
        ))}
    </section>
  );
}
