"use client";

import { Stack } from "@fixture/design-system/components/ui/stack";
import { Text } from "@fixture/design-system/components/ui/text";

import type { Address, Adjustment, Invoice, InvoiceBlock } from "@/app/invoices/invoices";
import { CURRENCIES, DOCUMENT_WORDS } from "@/app/invoices/messages";

import { InvoiceSection } from "./invoice-section";

type InvoiceDocumentProps = {
  invoice: Invoice;
  view?: "editor" | "preview";
  /** The language its client reads it in: its words, dates and figures. */
  locale?: "en" | "pt-BR";
  currency?: "USD" | "EUR" | "BRL";
  showLateFee?: boolean;
  /** The block that is selected in the editor. */
  block?: InvoiceBlock;
  onBlockChange?(block: InvoiceBlock): void;
};

/** The invoice on paper: who it is to and from, beside what it is for. */
export function InvoiceDocument({
  invoice,
  view = "preview",
  locale = "en",
  currency = "EUR",
  showLateFee = true,
  block,
  onBlockChange,
}: InvoiceDocumentProps) {
  const words = DOCUMENT_WORDS[locale];

  const amount = (value: number) =>
    value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const percent = (value: number) => `${amount(value)} %`;
  const day = (iso: string) =>
    iso &&
    new Date(iso).toLocaleDateString(locale, {
      month: "short",
      day: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    });

  // As Compasso adds it up: the discount and the tax are both taken on the subtotal.
  const subtotal = invoice.items.reduce((sum, item) => sum + item.quantity * item.rate, 0);
  const worth = ({ value, kind }: Adjustment) =>
    kind === "percent" ? (subtotal * value) / 100 : value;
  const total = subtotal - worth(invoice.discount) + worth(invoice.tax);

  const section = (name: InvoiceBlock) => ({
    view,
    isActive: block === name,
    onSelect: () => onBlockChange?.(name),
  });
  const title = (words: string, align: "left" | "right" = "left") => (
    <Text size="xxs" weight="semibold" align={align} className="uppercase">
      {words}
    </Text>
  );
  const symbol = <span className="mr-2 text-[0.8rem]">{CURRENCIES[currency].symbol}</span>;
  const adjustment = ({ value, kind }: Adjustment) =>
    kind === "percent" ? percent(value) : <>{symbol}{amount(value)}</>;

  return (
    <article
      lang={locale}
      className="@container w-full max-w-[720px] rounded-md bg-white shadow-document print:shadow-none"
    >
      <InvoiceSection
        {...section("terms")}
        className="flex flex-wrap items-center justify-between gap-x-12 gap-y-4 rounded-t-md border-b px-5 @2xl:px-8 py-4"
        heading={
          <h1>
            <Text size="2xl" weight="semibold" className="uppercase">
              {words.invoice}
            </Text>
            <Text weight="semibold">{invoice.number}</Text>
          </h1>
        }
      >
        <Stack gap="lg" align="center" className="whitespace-nowrap grow @2xl:w-[391px] @2xl:grow-0">
          <div>
            {title(words.issuedDate)}
            <Text size="xs">{day(invoice.issuedDate)}</Text>
          </div>
          <div>
            {title(words.dueDate)}
            <Text size="xs">{day(invoice.dueDate)}</Text>
          </div>
          <BrandMark />
        </Stack>
      </InvoiceSection>

      <div className="flex flex-col @xl:flex-row @xl:items-stretch">
        <div className="flex flex-col @xl:w-[230px] @2xl:w-[265px] @xl:shrink-0">
          <InvoiceSection {...section("to")} className="border-b px-5 @2xl:px-8 py-4" heading={title(words.to)}>
            <Text size="sm" weight="semibold" className="mt-1">
              {invoice.client.name}
            </Text>
            {invoice.client.showAddress && addressLines(invoice.client.address).map((line) => (
              <Text key={line} size="xs">
                {line}
              </Text>
            ))}
            <Text size="xs">
              {words.vat}: {invoice.client.vatNumber}
            </Text>
            <Text size="xs" weight="semibold" className="mt-1">
              {invoice.client.contact}
            </Text>
            <Text size="xs">{invoice.client.email}</Text>
          </InvoiceSection>

          <InvoiceSection
            {...section("from")}
            className="border-b px-5 @2xl:px-8 py-4"
            heading={title(words.from)}
          >
            <Text size="sm" weight="semibold" className="mt-1">
              {invoice.sender.name}
            </Text>
            <Text size="xs">{invoice.sender.email}</Text>
            {invoice.sender.showAddress && addressLines(invoice.sender.address).map((line) => (
              <Text key={line} size="xs">
                {line}
              </Text>
            ))}
            <Text size="xs">
              {words.vat}: {invoice.sender.vatNumber}
            </Text>
          </InvoiceSection>

          <InvoiceSection
            {...section("billing")}
            className="flex-1 border-b px-5 @2xl:px-8 py-4 @xl:rounded-bl-md @xl:border-b-0"
            heading={title(words.billingDetails)}
          >
            <Text size="xs">{invoice.payment.terms}</Text>
            <Text size="xs">{invoice.payment.account}</Text>
            <Text size="xs">
              {words.reference} {invoice.number}
            </Text>
          </InvoiceSection>
        </div>

        <InvoiceSection
          {...section("details")}
          className="min-w-0 flex-1 rounded-b-md pt-8 @xl:rounded-bl-none @xl:border-l @xl:pt-16"
          headingClassName="mx-5 @2xl:mx-8"
          heading={title(words.project)}
        >
          <Text size="sm" className="mt-1 px-5 @2xl:px-8">
            {invoice.project}
          </Text>

          <table className="mt-10 w-full border-collapse [&_td]:border-neutral-200/70 [&_tr]:border-b [&_tr]:border-neutral-200/70">
            <thead>
              <tr>
                <th scope="col" className="pb-1 pl-5 @2xl:pl-8">
                  {title(words.item)}
                </th>
                <th scope="col" className="px-2 @2xl:px-3 pb-1">
                  {title(words.quantity, "right")}
                </th>
                <th scope="col" className="px-2 @2xl:px-3 pb-1">
                  {title(words.rate, "right")}
                </th>
                <th scope="col" className="pr-5 @2xl:pr-8 pb-1 pl-2 @2xl:pl-3">
                  {title(words.cost, "right")}
                </th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <td className="border-r py-2.5 pr-2 pl-5 @2xl:pl-8 align-top">
                    <Text size="sm" weight="medium" leading="snug">
                      {item.description}
                    </Text>
                  </td>
                  <td className="border-r px-2 @2xl:px-3 py-2.5 align-top">
                    <Text size="sm" weight="medium" leading="snug" align="right">
                      {item.quantity}
                    </Text>
                  </td>
                  <td className="border-r px-2 @2xl:px-3 py-2.5 align-top">
                    <Text size="sm" weight="medium" leading="snug" align="right">
                      {amount(item.rate)}
                    </Text>
                  </td>
                  <td className="py-2.5 pr-5 @2xl:pr-8 pl-2 @2xl:pl-3 align-top">
                    <Text size="sm" weight="medium" leading="snug" align="right">
                      {amount(item.quantity * item.rate)}
                    </Text>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              {[
                { name: words.subtotal, value: <>{symbol}{amount(subtotal)}</> },
                { name: words.discount, value: adjustment(invoice.discount) },
                { name: words.tax, value: adjustment(invoice.tax) },
                { name: words.total, value: <>{symbol}{amount(total)}</> },
              ].map((row) => (
                <tr key={row.name}>
                  <th scope="row" colSpan={2} className="border-r border-neutral-200/70 py-2.5 pl-5 @2xl:pl-8">
                    {title(row.name)}
                  </th>
                  <td colSpan={2} className="py-2.5 pr-5 @2xl:pr-8 pl-2 @2xl:pl-3">
                    <Text size="sm" weight="medium" leading="snug" align="right">
                      {row.value}
                    </Text>
                  </td>
                </tr>
              ))}
            </tfoot>
          </table>

          <Text size="xl" weight="semibold" align="right" className="px-5 @2xl:px-8 py-10">
            {symbol}
            {amount(total)}
          </Text>

          {showLateFee && (
            <Text size="xxs" className="px-5 @2xl:px-8 pb-8">
              <b>{words.lateFee}</b> {words.lateFeeTerms(percent(invoice.lateFee))}
            </Text>
          )}
        </InvoiceSection>
      </div>
    </article>
  );
}

/** An address as it is written: a line for each part that is filled in. */
function addressLines({ line1, line2, city, state, country, zipcode }: Address) {
  return [
    [line1, line2].filter(Boolean).join(" - "),
    [city, state, country].filter(Boolean).join(", "),
    zipcode,
  ].filter(Boolean);
}

/** The sender's logo: a pair of compasses, which is what a `compasso` is. */
function BrandMark() {
  return (
    <svg viewBox="0 0 48 48" role="img" aria-label="Compasso Studio" className="ml-auto size-13">
      <circle cx="24" cy="24" r="24" className="fill-neutral-700" />
      <g className="fill-none stroke-macaroni-200" strokeWidth="2.5" strokeLinecap="round">
        <circle cx="24" cy="14" r="3" />
        <path d="M22.7 16.8 15 35M25.3 16.8 33 35M17.6 28.8a14 14 0 0 0 12.8 0" />
      </g>
    </svg>
  );
}
