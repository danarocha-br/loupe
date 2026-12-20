export type InvoiceStatus = "draft" | "invoiced" | "partially" | "paid";

export type Locale = "en" | "pt-BR";
export type Currency = "USD" | "EUR" | "BRL";

/** A part of the document, and the step of the form that fills it in. */
export type InvoiceBlock = "to" | "from" | "terms" | "details" | "billing";

export type Address = {
  line1: string;
  line2: string;
  city: string;
  state: string;
  country: string;
  zipcode: string;
};

export type Contact = { name: string; email: string };

export type Client = {
  id: string;
  name: string;
  vatNumber: string;
  address: Address;
  contacts: Contact[];
};

export type InvoiceItem = {
  id: string;
  description: string;
  quantity: number;
  rate: number;
};

/** A percentage of the subtotal, or a plain amount. */
export type Adjustment = { value: number; kind: "percent" | "amount" };

export type Invoice = {
  id: string;
  number: string;
  previousNumber: string;
  status: InvoiceStatus;
  locale: Locale;
  currency: Currency;
  /** ISO days, with no time: the document draws them in UTC, so no time zone moves one. */
  issuedDate: string;
  dueDate: string;
  client: {
    id: string;
    name: string;
    vatNumber: string;
    contact: string;
    email: string;
    address: Address;
    showAddress: boolean;
  };
  sender: {
    name: string;
    email: string;
    vatNumber: string;
    address: Address;
    showAddress: boolean;
  };
  payment: { terms: string; account: string };
  project: string;
  items: InvoiceItem[];
  discount: Adjustment;
  tax: Adjustment;
  /** A percentage of the total. */
  lateFee: number;
  applyLateFee: boolean;
};

// Everyone here is made up.
export const clients: Client[] = [
  {
    id: "aurora",
    name: "Aurora Coffee Roasters",
    vatNumber: "PT 000 000 000",
    address: {
      line1: "Rua das Laranjeiras 210",
      line2: "",
      city: "Porto",
      state: "",
      country: "Portugal",
      zipcode: "4050-366",
    },
    contacts: [
      { name: "Helena Prado", email: "helena@aurora.example.com" },
      { name: "Tomás Reis", email: "tomas@aurora.example.com" },
    ],
  },
  {
    id: "marola",
    name: "Marola Surf Co.",
    vatNumber: "BR 00.000.000/0000-00",
    address: {
      line1: "Avenida da Praia 88",
      line2: "Sala 3",
      city: "Florianópolis",
      state: "SC",
      country: "Brazil",
      zipcode: "88000-000",
    },
    contacts: [{ name: "Caio Duarte", email: "caio@marola.example.com" }],
  },
  {
    id: "northlight",
    name: "Northlight Books",
    vatNumber: "DE 000000000",
    address: {
      line1: "Lindenweg 14",
      line2: "",
      city: "Berlin",
      state: "",
      country: "Germany",
      zipcode: "10000",
    },
    contacts: [
      { name: "Mira Vogel", email: "mira@northlight.example.com" },
      { name: "Jonas Adler", email: "jonas@northlight.example.com" },
    ],
  },
];

export const countries = [
  "Brazil",
  "Estonia",
  "Germany",
  "Portugal",
  "United Kingdom",
  "United States",
];

export const invoices: Invoice[] = [
  {
    id: "inv-0042",
    number: "INV-0042",
    previousNumber: "INV-0041",
    status: "draft",
    locale: "en",
    currency: "EUR",
    issuedDate: "2026-12-01",
    dueDate: "2026-12-31",
    client: {
      id: "aurora",
      name: "Aurora Coffee Roasters",
      vatNumber: "PT 000 000 000",
      contact: "Helena Prado",
      email: "helena@aurora.example.com",
      address: {
        line1: "Rua das Laranjeiras 210",
        line2: "",
        city: "Porto",
        state: "",
        country: "Portugal",
        zipcode: "4050-366",
      },
      showAddress: true,
    },
    sender: {
      name: "Compasso Studio",
      email: "billing@compasso.example.com",
      vatNumber: "EE 000000000",
      address: {
        line1: "Telliskivi 60a",
        line2: "Studio 4",
        city: "Tallinn",
        state: "",
        country: "Estonia",
        zipcode: "10412",
      },
      showAddress: true,
    },
    payment: { terms: "Bank transfer, net 30 days", account: "EE00 0000 0000 0000" },
    project: "Brand refresh and online shop",
    items: [
      { id: "i1", description: "Discovery workshop", quantity: 2, rate: 640 },
      { id: "i2", description: "Brand identity and guidelines", quantity: 1, rate: 3200 },
      { id: "i3", description: "Online shop design", quantity: 40, rate: 85 },
      { id: "i4", description: "Packaging illustrations", quantity: 6, rate: 140 },
    ],
    discount: { value: 5, kind: "percent" },
    tax: { value: 22, kind: "percent" },
    lateFee: 2,
    applyLateFee: true,
  },
];
