import { Avatar } from "@fixture/design-system/components/ui/avatar";
import { Badge } from "@fixture/design-system/components/ui/badge";
import { Button } from "@fixture/design-system/components/ui/button";
import type { Metadata } from "next";

import { AppShell } from "@/components/product/app-shell";
import { InvitationRow, SentInvitationRows } from "@/components/product/invitation-row";
import { InviteMemberDialog } from "@/components/product/invite-member-dialog";
import { MemberCount, MemberRow } from "@/components/product/member-row";
import { OrganizationHeader } from "@/components/product/organization-header";
import { PeopleTable } from "@/components/product/people-table";

import { invitations } from "./invitations";
import { members } from "./members";
import { organization, person } from "./organization";

export const metadata: Metadata = { title: `Members · ${organization.name}` };

// Orbix's members screen (orbix-ai, `configuracoes/membros`), in English and with made-up
// people. A server component: Avatar, Badge and Button render on the server, inside rows that
// the client takes away as the roster changes.
// The visual check drives this page by its 7 Buttons and its 6 DropdownMenus.
export default function MembersPage() {
  return (
    <AppShell
      section="Organization settings"
      page="Members"
      organization={organization.name}
      person={person}
    >
      <OrganizationHeader {...organization} section="members" />
      <div className="mx-auto grid w-full max-w-3xl grid-cols-1 gap-10 px-4 py-8 @md:px-6">
        <section aria-labelledby="members-heading" className="grid grid-cols-1 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div className="min-w-0">
              <h2
                id="members-heading"
                tabIndex={-1}
                className="text-base font-semibold outline-none"
              >
                Members
              </h2>
              <p className="text-sm text-muted-foreground">
                <MemberCount />
              </p>
            </div>
            <InviteMemberDialog>
              <Button>Invite members</Button>
            </InviteMemberDialog>
          </div>
          <PeopleTable
            labelledBy="members-heading"
            person="Member"
            details={[{ content: "Role" }, { content: "Since", wideOnly: true }]}
          >
            {members.map((member) => (
              <MemberRow key={member.id} id={member.id}>
                <Avatar name={member.name} tone={member.tone} />
              </MemberRow>
            ))}
          </PeopleTable>
        </section>

        <section aria-labelledby="invitations-heading" className="grid grid-cols-1 gap-4">
          <h2
            id="invitations-heading"
            tabIndex={-1}
            className="text-base font-semibold outline-none"
          >
            Invitations
          </h2>
          <PeopleTable
            labelledBy="invitations-heading"
            person="Invitation"
            details={[{ content: "Role", wideOnly: true }, { content: "Status" }]}
          >
            <SentInvitationRows />
            {invitations.map((invitation) => (
              <InvitationRow key={invitation.id} id={invitation.id}>
                <Badge variant={invitation.status === "expired" ? "muted" : "warning"}>
                  {invitation.status === "expired" ? "Expired" : "Pending"}
                </Badge>
              </InvitationRow>
            ))}
          </PeopleTable>
        </section>
      </div>
    </AppShell>
  );
}
