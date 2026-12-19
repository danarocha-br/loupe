"use client";

import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";

import { Icon } from "@fixture/design-system/components/ui/icon";
import { cn } from "@fixture/design-system/lib/utils";

function Accordion({ className, ...props }: AccordionPrimitive.Root.Props<string>) {
  return (
    <AccordionPrimitive.Root
      data-slot="accordion"
      className={cn("flex w-full flex-col gap-3", className)}
      {...props}
    />
  );
}

function AccordionItem({ className, ...props }: AccordionPrimitive.Item.Props) {
  return (
    <AccordionPrimitive.Item
      data-slot="accordion-item"
      className={cn("w-full", className)}
      {...props}
    />
  );
}

function AccordionTrigger({ className, children, ...props }: AccordionPrimitive.Trigger.Props) {
  return (
    <AccordionPrimitive.Header className="flex w-full">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          "group/accordion flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-full border border-neutral-200 bg-white py-1.5 pr-2 pl-4 text-left transition-colors outline-none hover:border-neutral-300 focus-visible:ring-3 focus-visible:ring-royal-300 focus-visible:outline-hidden data-panel-open:bg-transparent",
          className,
        )}
        {...props}
      >
        {children}
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-neutral-200/30 text-neutral-600 transition-transform duration-200 group-hover/accordion:bg-neutral-200 group-data-panel-open/accordion:rotate-180 motion-reduce:transition-none">
          <Icon name="chevronDown" size="xs" />
        </span>
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

function AccordionContent({ className, children, ...props }: AccordionPrimitive.Panel.Props) {
  return (
    <AccordionPrimitive.Panel
      data-slot="accordion-content"
      className="h-(--accordion-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none"
      {...props}
    >
      <div className={cn("pt-3 pb-4", className)}>{children}</div>
    </AccordionPrimitive.Panel>
  );
}

export { Accordion, AccordionContent, AccordionItem, AccordionTrigger };
