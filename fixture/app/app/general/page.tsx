import type { Metadata } from "next";

import { OrganizationDetails } from "@/components/product/organization-details";

import { organization } from "../organization";

export const metadata: Metadata = { title: `General · ${organization.name}` };

export default function GeneralPage() {
  return (
    <OrganizationDetails
      section="general"
      title="General"
      description="What everyone in the organization sees."
      details={[
        { label: "Name", value: organization.name },
        { label: "Address", value: organization.address },
        { label: "Language", value: "English" },
        { label: "Time zone", value: "São Paulo (GMT-3)" },
      ]}
    />
  );
}
