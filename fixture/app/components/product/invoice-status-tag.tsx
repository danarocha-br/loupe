"use client";

import { Tag } from "@fixture/design-system/components/ui/tag";

import { STATUS_LABELS } from "@/app/invoices/messages";

const TONES = {
  draft: "neutral",
  invoiced: "warning",
  partially: "info",
  paid: "success",
} as const;

type InvoiceStatusTagProps = {
  status: "draft" | "invoiced" | "partially" | "paid";
};

export function InvoiceStatusTag({ status }: InvoiceStatusTagProps) {
  return <Tag tone={TONES[status]}>{STATUS_LABELS[status]}</Tag>;
}
