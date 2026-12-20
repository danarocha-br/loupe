"use client";

import { Badge } from "@fixture/design-system/components/ui/badge";
import { LineIcon } from "@fixture/design-system/components/ui/line-icon";
import type { ReactNode } from "react";

import { type Invitation, invitations as stored } from "@/app/invitations";
import { ROLE_LABELS } from "@/app/members";
import { Day } from "@/components/product/day";
import { EmailAddress } from "@/components/product/email-address";
import { InvitationRowMenu } from "@/components/product/invitation-row-menu";
import { PersonRow } from "@/components/product/people-table";
import { useRoster } from "@/components/product/roster";

function Row({ invitation, children }: { invitation: Invitation; children: ReactNode }) {
  return (
    <PersonRow
      // As big as a member's avatar, and in no one's colour: nobody is here yet.
      mark={
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <LineIcon name="mail" />
        </span>
      }
      name={<EmailAddress>{invitation.email}</EmailAddress>}
      line={
        <>
          {/* Its own column says the role where there is room for one. */}
          <span className="@xl:hidden">{ROLE_LABELS[invitation.role]} · </span>
          <span className="hidden @md:inline">Invited </span>
          <Day date={invitation.invitedAt} />
        </>
      }
      details={[
        { content: ROLE_LABELS[invitation.role], wideOnly: true },
        { content: children },
      ]}
      actions={
        <InvitationRowMenu
          email={invitation.email}
          role={invitation.role}
          status={invitation.status}
        />
      }
    />
  );
}

/** A stored invitation's row, gone once it is withdrawn or sent again. Its badge is the page's. */
export function InvitationRow({ id, children }: { id: string; children: ReactNode }) {
  const { invitations } = useRoster();
  const invitation = invitations.find((other) => other.id === id);

  return invitation && <Row invitation={invitation}>{children}</Row>;
}

/** The rows the page didn't come with: each invitation sent since, or a line when none is left. */
export function SentInvitationRows() {
  const { invitations } = useRoster();

  if (invitations.length === 0)
    return (
      <tr>
        <td colSpan={3} className="px-3 py-4 text-muted-foreground @md:px-4">
          No invitations. Someone you invite is listed here until they join.
        </td>
        {/* The column that only a wide page has. */}
        <td className="hidden @xl:table-cell" />
      </tr>
    );

  return invitations
    .filter(({ id }) => !stored.some((other) => other.id === id))
    .map((invitation) => (
      <Row key={invitation.id} invitation={invitation}>
        <Badge variant="warning">Pending</Badge>
      </Row>
    ));
}
