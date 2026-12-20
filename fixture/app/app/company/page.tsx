import type { Metadata } from "next";

import { OrganizationDetails } from "@/components/product/organization-details";

import { organization } from "../organization";

export const metadata: Metadata = { title: `Company · ${organization.name}` };

export default function CompanyPage() {
  return (
    <OrganizationDetails
      section="company"
      title="Company"
      description="What goes on the organization’s invoices."
      details={[
        { label: "Legal name", value: "Nimbus Studio Ltda." },
        { label: "Tax ID", value: "00.000.000/0001-00" },
        { label: "Billing email", value: "billing@example.com" },
        { label: "Country", value: "Brazil" },
      ]}
    />
  );
}
