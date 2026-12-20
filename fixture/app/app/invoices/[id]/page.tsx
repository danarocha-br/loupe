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
// demo page, beside the members page the tests and `pnpm visual` run on. Its props are
// typed here, not by Next's `PageProps`, which only exists once `next dev` or a build has
// written `.next/types`: without it `loupe generate` reads the page differently in CI.
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const invoice = invoices.find((each) => each.id === id);
  if (!invoice) notFound();

  return <InvoiceScreen invoice={invoice} />;
}
