import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { InvoiceScreen } from "@/components/product/invoice-screen";

import { invoices } from "../invoices";

export const metadata: Metadata = {
  title: "Invoice · Loupe fixture",
};

export function generateStaticParams() {
  return invoices.map(({ id }) => ({ id }));
}

// A single invoice, as Compasso draws it (compasso-mf, `feature-invoices`): the
// demo page, beside the members page the tests and `pnpm visual` run on.
export default async function InvoicePage({ params }: PageProps<"/invoices/[id]">) {
  const { id } = await params;
  const invoice = invoices.find((each) => each.id === id);
  if (!invoice) notFound();

  return <InvoiceScreen invoice={invoice} />;
}
