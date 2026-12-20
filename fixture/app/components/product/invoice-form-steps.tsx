"use client";

import type { ReactNode } from "react";

import { Button } from "@fixture/design-system/components/ui/button";
import { Icon } from "@fixture/design-system/components/ui/icon";
import { Select } from "@fixture/design-system/components/ui/select";
import { Stack } from "@fixture/design-system/components/ui/stack";
import { Switch } from "@fixture/design-system/components/ui/switch";
import { Text } from "@fixture/design-system/components/ui/text";
import { NumberField, TextField } from "@fixture/design-system/components/ui/text-field";
import { ToggleGroup, ToggleGroupItem } from "@fixture/design-system/components/ui/toggle-group";

import {
  clients,
  countries,
  type Address,
  type Adjustment,
  type Currency,
  type Invoice,
  type InvoiceItem,
} from "@/app/invoices/invoices";
import { CURRENCIES } from "@/app/invoices/messages";

type StepProps = {
  invoice: Invoice;
  onChange(change: Partial<Invoice>): void;
};

/** Who it is to. Choosing a client brings its address and its first contact with it. */
export function ToStep({ invoice, onChange }: StepProps) {
  const { client } = invoice;
  const set = (change: Partial<Invoice["client"]>) =>
    onChange({ client: { ...client, ...change } });
  const contacts = clients.find((each) => each.id === client.id)?.contacts ?? [];

  return (
    <Stack direction="column" align="stretch">
      <Select
        label="Select a client"
        value={client.id}
        onValueChange={(id) => {
          const next = clients.find((each) => each.id === id);
          if (!next) return;
          const [contact] = next.contacts;
          set({
            id,
            name: next.name,
            vatNumber: next.vatNumber,
            address: next.address,
            contact: contact?.name ?? "",
            email: contact?.email ?? "",
          });
        }}
        options={clients.map(({ id, name }) => ({ value: id, label: name }))}
      />

      <StepHeading>Client contact</StepHeading>
      <Select
        label="Select a contact"
        value={client.contact}
        onValueChange={(name) =>
          set({
            contact: name,
            email: contacts.find((each) => each.name === name)?.email ?? client.email,
          })
        }
        options={contacts.map(({ name }) => ({ value: name, label: name }))}
      />
      <TextField
        label="Contact email"
        type="email"
        value={client.email}
        onChange={(event) => set({ email: event.currentTarget.value })}
      />

      <AddressFields
        heading="Client address"
        shown={client.showAddress}
        onShownChange={(showAddress) => set({ showAddress })}
        address={client.address}
        onChange={(address) => set({ address })}
      />
    </Stack>
  );
}

/** Who it is from. */
export function FromStep({ invoice, onChange }: StepProps) {
  const { sender } = invoice;
  const set = (change: Partial<Invoice["sender"]>) =>
    onChange({ sender: { ...sender, ...change } });

  return (
    <Stack direction="column" align="stretch">
      <TextField
        label="Name"
        value={sender.name}
        onChange={(event) => set({ name: event.currentTarget.value })}
      />
      <TextField
        label="Email"
        type="email"
        value={sender.email}
        onChange={(event) => set({ email: event.currentTarget.value })}
      />
      <AddressFields
        heading="Billing address"
        shown={sender.showAddress}
        onShownChange={(showAddress) => set({ showAddress })}
        address={sender.address}
        onChange={(address) => set({ address })}
      />
    </Stack>
  );
}

/** Its number, its dates, and what being late costs. */
export function TermsStep({ invoice, onChange }: StepProps) {
  return (
    <Stack direction="column" align="stretch">
      <div>
        <TextField
          label="Invoice number"
          value={invoice.number}
          onChange={(event) => onChange({ number: event.currentTarget.value })}
        />
        <FieldNote>The last invoice number was {invoice.previousNumber}</FieldNote>
      </div>
      <TextField
        label="Issued date"
        type="date"
        value={invoice.issuedDate}
        onChange={(event) => onChange({ issuedDate: event.currentTarget.value })}
      />
      <div>
        <TextField
          label="Due date"
          type="date"
          min={invoice.issuedDate}
          value={invoice.dueDate}
          aria-invalid={invoice.dueDate < invoice.issuedDate || undefined}
          onChange={(event) => onChange({ dueDate: event.currentTarget.value })}
        />
        {invoice.dueDate < invoice.issuedDate && <FieldNote>Set a due date on or after the issued date to send it.</FieldNote>}
      </div>
      <div className="mt-2">
        <div className="relative">
          <NumberField
            label="Late fee (%)"
            decimals={2}
            value={invoice.lateFee}
            onValueChange={(lateFee) => onChange({ lateFee })}
            disabled={!invoice.applyLateFee}
          />
          <Switch
            aria-label="Charge a late fee"
            checked={invoice.applyLateFee}
            onCheckedChange={(applyLateFee) => onChange({ applyLateFee })}
            className="absolute top-2 right-2"
          />
        </div>
        <FieldNote>
          Percentage of the invoice amount to be charged if the invoice is overdue and every month
          thereafter.
        </FieldNote>
      </div>
    </Stack>
  );
}

// A row of the items: the description has a line of its own until the panel is wide enough.
const ITEM_ROW =
  "grid grid-cols-[3.5rem_1fr_1fr_2.5rem] items-center @md:grid-cols-[minmax(0,1fr)_3.5rem_6rem_6rem_2.5rem]";

/** What it is for, and what that comes to. */
export function DetailsStep({ invoice, onChange }: StepProps) {
  const { items } = invoice;
  const symbol = CURRENCIES[invoice.currency].symbol;
  const setItem = (id: string, change: Partial<InvoiceItem>) =>
    onChange({ items: items.map((each) => (each.id === id ? { ...each, ...change } : each)) });

  return (
    <Stack direction="column" align="stretch">
      <Select
        label="Invoice currency"
        value={invoice.currency}
        onValueChange={(currency) => onChange({ currency: currency as Currency })}
        options={Object.entries(CURRENCIES).map(([value, each]) => ({
          value,
          label: `${each.name} (${each.symbol})`,
        }))}
      />
      <TextField
        label="Project"
        value={invoice.project}
        onChange={(event) => onChange({ project: event.currentTarget.value })}
      />

      <div aria-hidden="true" className={`${ITEM_ROW} mt-4 px-px`}>
        <Text size="xs" tone="caption" className="col-span-full pl-4 @md:col-span-1">
          Item description
        </Text>
        <Text size="xs" tone="caption" className="pl-2">
          Qty
        </Text>
        <Text size="xs" tone="caption" align="right" className="pr-2">
          Rate ({symbol})
        </Text>
        <Text size="xs" tone="caption" align="right" className="pr-2">
          Cost ({symbol})
        </Text>
      </div>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        const named = item.description || `item ${index + 1}`;
        return (
          <div
            key={item.id}
            role="group"
            aria-label={named}
            className={`${ITEM_ROW} overflow-hidden rounded-3xl border border-neutral-200 bg-white`}
          >
            <TextField
              variant="table"
              label="Item description"
              placeholder="Item description"
              value={item.description}
              onChange={(event) => setItem(item.id, { description: event.currentTarget.value })}
              className="col-span-full pl-2 @md:col-span-1"
            />
            <NumberField
              variant="table"
              label="Quantity"
              value={item.quantity}
              onValueChange={(quantity) => setItem(item.id, { quantity })}
            />
            <NumberField
              variant="table"
              label={`Rate (${symbol})`}
              decimals={2}
              value={item.rate}
              onValueChange={(rate) => setItem(item.id, { rate })}
              className="[&_input]:text-right"
            />
            <Text size="sm" align="right" className="truncate px-2">
              {(item.quantity * item.rate).toFixed(2)}
            </Text>
            <Button
              variant="ghost"
              size="icon"
              aria-label={isLast ? "Add an item" : `Remove ${named}`}
              className={isLast ? "rounded-full" : "rounded-full text-froly-800"}
              onClick={() =>
                onChange({
                  items: isLast
                    ? [
                        ...items,
                        { id: crypto.randomUUID(), description: "", quantity: 1, rate: 0 },
                      ]
                    : items.filter((each) => each.id !== item.id),
                })
              }
            >
              <Icon name={isLast ? "plus" : "close"} size="xs" />
            </Button>
          </div>
        );
      })}

      <AdjustmentField
        label="Tax"
        symbol={symbol}
        adjustment={invoice.tax}
        onChange={(tax) => onChange({ tax })}
      />
      <AdjustmentField
        label="Discount"
        symbol={symbol}
        adjustment={invoice.discount}
        onChange={(discount) => onChange({ discount })}
      />
    </Stack>
  );
}

/** How to pay it. */
export function BillingStep({ invoice, onChange }: StepProps) {
  const { payment } = invoice;

  return (
    <Stack direction="column" align="stretch">
      <TextField
        label="Payment terms"
        value={payment.terms}
        onChange={(event) =>
          onChange({ payment: { ...payment, terms: event.currentTarget.value } })
        }
      />
      <TextField
        label="Account"
        value={payment.account}
        onChange={(event) =>
          onChange({ payment: { ...payment, account: event.currentTarget.value } })
        }
      />
    </Stack>
  );
}

function StepHeading({ children }: { children: ReactNode }) {
  return (
    <Text weight="medium" size="xs" tone="lighter" className="mt-2">
      {children}
    </Text>
  );
}

/** A word of care, tucked under the field above it. */
function FieldNote({ children }: { children: ReactNode }) {
  return (
    <div className="-mt-5 flex items-start gap-2 rounded-b-xl border border-t-0 border-macaroni-400 bg-macaroni-50 px-3 pt-7 pb-2">
      <Icon name="alert" size="xs" className="text-macaroni-700" />
      <Text size="xs" leading="tight">
        {children}
      </Text>
    </div>
  );
}

const ADDRESS_LINES: { key: keyof Address; label: string }[] = [
  { key: "line1", label: "Address line 1" },
  { key: "line2", label: "Address line 2" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "zipcode", label: "Zip code" },
];

function AddressFields({
  heading,
  shown,
  onShownChange,
  address,
  onChange,
}: {
  heading: string;
  shown: boolean;
  onShownChange(shown: boolean): void;
  address: Address;
  onChange(address: Address): void;
}) {
  return (
    <>
      <Stack align="center" justify="between" className="mt-2">
        <Text weight="medium" size="xs" tone="lighter">
          {heading}
        </Text>
        <Switch
          size="sm"
          aria-label={`Show the ${heading.toLowerCase()}`}
          checked={shown}
          onCheckedChange={onShownChange}
        />
      </Stack>
      {shown && (
        <>
          {ADDRESS_LINES.map(({ key, label }) => (
            <TextField
              key={key}
              label={label}
              value={address[key]}
              onChange={(event) => onChange({ ...address, [key]: event.currentTarget.value })}
            />
          ))}
          <Select
            label="Country"
            value={address.country}
            onValueChange={(country) => onChange({ ...address, country })}
            options={countries.map((each) => ({ value: each, label: each }))}
          />
        </>
      )}
    </>
  );
}

/** A figure that is a share of the subtotal, or an amount. */
function AdjustmentField({
  label,
  symbol,
  adjustment,
  onChange,
}: {
  label: string;
  symbol: string;
  adjustment: Adjustment;
  onChange(adjustment: Adjustment): void;
}) {
  return (
    <div className="relative mt-2">
      <NumberField
        label={label}
        decimals={2}
        value={adjustment.value}
        onValueChange={(value) => onChange({ ...adjustment, value })}
      />
      <ToggleGroup
        aria-label={`${label} as`}
        value={[adjustment.kind]}
        onValueChange={([kind]) =>
          kind && onChange({ ...adjustment, kind: kind as Adjustment["kind"] })
        }
        className="absolute top-1 right-1"
      >
        <ToggleGroupItem value="amount" aria-label="An amount" className="h-6.5 min-w-8 px-2">
          {symbol}
        </ToggleGroupItem>
        <ToggleGroupItem value="percent" aria-label="A percentage" className="h-6.5 min-w-8 px-2">
          %
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}
