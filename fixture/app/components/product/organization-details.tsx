import { organization, person } from "@/app/organization";
import { AppShell } from "@/components/product/app-shell";
import { OrganizationHeader } from "@/components/product/organization-header";

type OrganizationDetailsProps = {
  section: "general" | "company";
  title: string;
  description: string;
  details: { label: string; value: string }[];
};

/** A settings page that only says what is set: the General and Company tabs. */
export function OrganizationDetails({
  section,
  title,
  description,
  details,
}: OrganizationDetailsProps) {
  return (
    <AppShell
      section="Organization settings"
      page={title}
      organization={organization.name}
      person={person}
    >
      <OrganizationHeader {...organization} section={section} />
      <div className="mx-auto grid w-full max-w-3xl grid-cols-1 gap-4 px-4 py-8 @md:px-6">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <dl className="divide-y divide-border rounded-lg border border-border text-sm">
          {details.map(({ label, value }) => (
            <div key={label} className="grid gap-1 px-4 py-3 @md:grid-cols-[12rem_minmax(0,1fr)]">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </AppShell>
  );
}
