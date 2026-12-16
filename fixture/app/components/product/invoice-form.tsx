"use client";

import type { ReactNode } from "react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@fixture/design-system/components/ui/accordion";
import { Select } from "@fixture/design-system/components/ui/select";
import { Stack } from "@fixture/design-system/components/ui/stack";
import { Stepper } from "@fixture/design-system/components/ui/stepper";
import { Text } from "@fixture/design-system/components/ui/text";

import type { Invoice, InvoiceBlock, InvoiceStatus, Locale } from "@/app/invoices/invoices";
import { STATUS_LABELS } from "@/app/invoices/messages";

import { BillingStep, DetailsStep, FromStep, TermsStep, ToStep } from "./invoice-form-steps";

const LANGUAGES: { value: Locale; label: string; mark: ReactNode }[] = [
  { value: "en", label: "English", mark: <span aria-hidden="true">🇺🇸</span> },
  { value: "pt-BR", label: "Português", mark: <span aria-hidden="true">🇧🇷</span> },
];

const STATUS_DOTS: Record<InvoiceStatus, string> = {
  draft: "bg-neutral-400",
  invoiced: "bg-macaroni-400",
  partially: "bg-royal-400",
  paid: "bg-forest-400",
};

const STATUSES = (Object.keys(STATUS_LABELS) as InvoiceStatus[]).map((value) => ({
  value,
  label: STATUS_LABELS[value],
  mark: <span aria-hidden="true" className={`size-2 rounded-full ${STATUS_DOTS[value]}`} />,
}));

type InvoiceFormProps = {
  invoice: Invoice;
  onChange(change: Partial<Invoice>): void;
  /** The step that is open: the document's selected block. None when all are closed. */
  block?: InvoiceBlock;
  onBlockChange(block: InvoiceBlock | undefined): void;
};

/** The panel beside the document: what it says, a step for each of its blocks. */
export function InvoiceForm({ invoice, onChange, block, onBlockChange }: InvoiceFormProps) {
  const step = { invoice, onChange };
  const steps: { block: InvoiceBlock; title: string; value: string; content: ReactNode }[] = [
    { block: "to", title: "To", value: invoice.client.name, content: <ToStep {...step} /> },
    { block: "from", title: "From", value: invoice.sender.name, content: <FromStep {...step} /> },
    { block: "terms", title: "Terms", value: `# ${invoice.number}`, content: <TermsStep {...step} /> },
    { block: "details", title: "Details", value: invoice.project, content: <DetailsStep {...step} /> },
    {
      block: "billing",
      title: "Billing",
      value: invoice.payment.terms,
      content: <BillingStep {...step} />,
    },
  ];

  return (
    <section
      aria-label="Invoice settings"
      className="@container flex min-h-full flex-col bg-neutral-50"
    >
      <div className="flex-1 p-4">
        <Stack align="center" justify="between" className="mb-4">
          <Stepper
            count={steps.length}
            current={steps.findIndex((each) => each.block === block) + 1}
            className="w-1/4"
          />
          <Select
            variant="menu"
            label="Invoice language"
            value={invoice.locale}
            onValueChange={(locale) => onChange({ locale: locale as Locale })}
            options={LANGUAGES}
          />
        </Stack>

        <Accordion
          value={block ? [block] : []}
          onValueChange={([next]) => onBlockChange(next as InvoiceBlock | undefined)}
        >
          {steps.map((each) => (
            <AccordionItem key={each.block} value={each.block}>
              <AccordionTrigger>
                <span className="flex min-w-0 flex-1 items-baseline">
                  <Text weight="medium" className="w-24 shrink-0">
                    {each.title}
                  </Text>
                  <Text weight="medium" size="sm" tone="caption" className="min-w-0 truncate">
                    {each.value}
                  </Text>
                </span>
              </AccordionTrigger>
              <AccordionContent>{each.content}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>

      <footer className="sticky bottom-0 z-10 flex items-center gap-1 border-t border-neutral-200 bg-neutral-50 px-4 py-2">
        <Text size="xs" tone="caption">
          Status:
        </Text>
        <Select
          variant="menu"
          label="Status"
          value={invoice.status}
          onValueChange={(status) => onChange({ status: status as InvoiceStatus })}
          options={STATUSES}
        />
      </footer>
    </section>
  );
}
