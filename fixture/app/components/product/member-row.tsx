"use client";

import type { ReactNode } from "react";

import { ROLE_LABELS } from "@/app/members";
import { Day } from "@/components/product/day";
import { EmailAddress } from "@/components/product/email-address";
import { MemberRowMenu } from "@/components/product/member-row-menu";
import { PersonRow } from "@/components/product/people-table";
import { useRoster } from "@/components/product/roster";

export function MemberCount() {
  const { members } = useRoster();

  return members.length === 1
    ? "1 person has access to this organization."
    : `${members.length} people have access to this organization.`;
}

/** A member's row, gone once they are removed. Its avatar is the page's, drawn on the server. */
export function MemberRow({ id, children }: { id: string; children: ReactNode }) {
  const { members } = useRoster();
  const member = members.find((other) => other.id === id);
  if (!member) return null;

  const admins = members.filter(({ role }) => role === "admin").length;

  return (
    <PersonRow
      mark={children}
      name={member.name}
      line={<EmailAddress>{member.email}</EmailAddress>}
      details={[
        { content: ROLE_LABELS[member.role] },
        { content: <Day date={member.joinedAt} />, wideOnly: true },
      ]}
      actions={
        <MemberRowMenu
          id={member.id}
          name={member.name}
          role={member.role}
          isSoleAdmin={member.role === "admin" && admins === 1}
        />
      }
    />
  );
}
