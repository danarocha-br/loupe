import type { Currency, InvoiceStatus } from "./invoices";

export const STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: "Drafted",
  invoiced: "Invoiced",
  partially: "Partially paid",
  paid: "Paid",
};

export const CURRENCIES: Record<Currency, { name: string; symbol: string }> = {
  USD: { name: "US dollar", symbol: "$" },
  EUR: { name: "Euro", symbol: "€" },
  BRL: { name: "Brazilian real", symbol: "R$" },
};

/** The document's own words, in the language its client reads it in. */
export const DOCUMENT_WORDS = {
  en: {
    invoice: "Invoice",
    issuedDate: "Issued date",
    dueDate: "Due date",
    to: "To",
    from: "From",
    vat: "VAT",
    billingDetails: "Billing details",
    reference: "Reference",
    project: "Project",
    item: "Item description",
    quantity: "Quantity",
    rate: "Rate",
    cost: "Cost",
    subtotal: "Subtotal",
    discount: "Discount",
    tax: "Tax",
    total: "Total",
    lateFee: "Late fee:",
    lateFeeTerms: (fee: string) =>
      `If this invoice is unpaid by the due date, a non-compounding late fee of ${fee} will be added to the total amount the day after the due date, and subsequently every month until payment is received.`,
  },
  "pt-BR": {
    invoice: "Fatura",
    issuedDate: "Enviado em",
    dueDate: "Vencimento",
    to: "Para",
    from: "Remetente",
    vat: "NIF",
    billingDetails: "Detalhes de faturamento",
    reference: "Referência",
    project: "Projeto",
    item: "Descrição do item",
    quantity: "Quantidade",
    rate: "Valor",
    cost: "Custo",
    subtotal: "Subtotal",
    discount: "Desconto",
    tax: "Imposto",
    total: "Total",
    lateFee: "Taxa de atraso:",
    lateFeeTerms: (fee: string) =>
      `Se esta fatura não for paga até a data de vencimento, uma taxa de atraso não cumulativa de ${fee} será adicionada ao valor total no dia seguinte ao vencimento, e posteriormente a cada mês até que o pagamento seja efetuado.`,
  },
};
