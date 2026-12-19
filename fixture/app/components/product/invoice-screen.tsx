"use client";

import { useState } from "react";

import { Button } from "@fixture/design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@fixture/design-system/components/ui/dropdown-menu";
import { Icon } from "@fixture/design-system/components/ui/icon";
import { Stack } from "@fixture/design-system/components/ui/stack";
import { Text } from "@fixture/design-system/components/ui/text";
import { ToggleGroup, ToggleGroupItem } from "@fixture/design-system/components/ui/toggle-group";

import type { Invoice, InvoiceBlock } from "@/app/invoices/invoices";

import { InvoiceDocument } from "./invoice-document";
import { InvoiceForm } from "./invoice-form";
import { InvoiceStatusTag } from "./invoice-status-tag";

type View = "editor" | "preview";

/** The page around an invoice: the document, and in the editor the panel that fills it in. */
export function InvoiceScreen({ invoice: stored }: { invoice: Invoice }) {
  // Kept on the page alone: a reload brings the stored invoice back.
  const [saved, setSaved] = useState(stored);
  const [invoice, setInvoice] = useState(stored);
  const [block, setBlock] = useState<InvoiceBlock | undefined>("to");
  const [view, setView] = useState<View>("editor");

  const change = (changes: Partial<Invoice>) =>
    setInvoice((current) => ({ ...current, ...changes }));
  // ISO days compare as text. One due before it is issued can't be sent: the Dates step says why.
  const datesInOrder = invoice.dueDate >= invoice.issuedDate;

  return (
    <div className="@container flex min-h-screen flex-col bg-neutral-50 tracking-wide text-neutral-800 print:bg-white">
      <header className="z-20 flex min-h-[54px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-neutral-200 bg-white px-3 py-1.5 sm:px-6 @3xl:sticky @3xl:top-0 print:hidden">
        <Stack align="center" gap="sm">
          <Text weight="medium" tone="caption" size="sm">
            Invoices
          </Text>
          <Text tone="caption" size="sm" aria-hidden="true">
            /
          </Text>
          <Text weight="medium" size="sm" className="whitespace-nowrap">
            {invoice.number}
          </Text>
          <InvoiceStatusTag status={invoice.status} />
        </Stack>

        <ToggleGroup
          aria-label="View"
          value={[view]}
          // Pressing the pressed one asks for none: one of the two is always on.
          onValueChange={([next]) => next && setView(next as View)}
        >
          <ToggleGroupItem value="editor">
            <Icon name="editor" size="xs" />
            Editor
          </ToggleGroupItem>
          <ToggleGroupItem value="preview">
            <Icon name="eye" size="xs" />
            Preview
          </ToggleGroupItem>
        </ToggleGroup>

        <Stack align="center" gap="sm">
          <Button
            variant="outline"
            size="lg"
            disabled={invoice === saved}
            onClick={() => setSaved(invoice)}
          >
            <Icon name="check" />
            Save draft
          </Button>
          {invoice.status === "draft" ? (
            <Button size="lg" disabled={!datesInOrder} onClick={() => change({ status: "invoiced" })}>
              <Icon name="send" />
              Send now
            </Button>
          ) : (
            <Button
              size="lg"
              disabled={invoice.status === "paid"}
              onClick={() => change({ status: "paid" })}
            >
              <Icon name="check" />
              Mark as paid
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon" aria-label="More options" />}
            >
              <Icon name="menu" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => window.print()}>Download</DropdownMenuItem>
              <DropdownMenuItem disabled={invoice === saved} onClick={() => setInvoice(saved)}>
                Discard changes
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </Stack>
      </header>

      <div className="flex flex-1 flex-col @3xl:flex-row">
        <main className="flex min-w-0 flex-1 items-start justify-center bg-linear-to-b from-macaroni-100/70 to-royal-100/30 px-3 py-8 sm:px-6 print:bg-none print:p-0">
          <div className="group relative w-full max-w-[720px]">
            <div
              aria-hidden="true"
              className="invoice-glow absolute inset-0 rounded-3xl opacity-20 blur-xl transition-opacity duration-500 group-hover:opacity-40 print:hidden"
            />
            <div className="relative">
              <InvoiceDocument
                invoice={invoice}
                view={view}
                locale={invoice.locale}
                currency={invoice.currency}
                showLateFee={invoice.applyLateFee}
                block={block}
                onBlockChange={setBlock}
              />
            </div>
          </div>
        </main>

        {view === "editor" && (
          <aside className="border-neutral-200 max-@3xl:border-t @3xl:sticky @3xl:top-[54px] @3xl:h-[calc(100vh-54px)] @3xl:w-2/5 @3xl:max-w-[560px] @3xl:min-w-[360px] @3xl:shrink-0 @3xl:overflow-y-auto @3xl:border-l print:hidden">
            <InvoiceForm
              invoice={invoice}
              onChange={change}
              block={block}
              onBlockChange={setBlock}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
