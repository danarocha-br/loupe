"use client";

import { useSyncExternalStore } from "react";

import { type Invitation, invitations } from "@/app/invitations";
import { type Member, members, type Role } from "@/app/members";

type Roster = { members: Member[]; invitations: Invitation[] };

// The demo has no server: what changes on the page is kept here, from one settings page to
// another, until a reload brings the stored lists back.
const stored: Roster = { members, invitations };
let roster = stored;
const listeners = new Set<() => void>();

function update(changes: Partial<Roster>) {
  roster = { ...roster, ...changes };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRoster(): Roster {
  return useSyncExternalStore(
    subscribe,
    () => roster,
    () => stored,
  );
}

export function changeRole(id: string, role: Role) {
  update({
    members: roster.members.map((member) => (member.id === id ? { ...member, role } : member)),
  });
}

export function removeMember(id: string) {
  update({ members: roster.members.filter((member) => member.id !== id) });
}

/** Sends one, dated today. It takes the place of any the email already had. */
export function sendInvitation(email: string, role: Role) {
  const now = new Date();
  // Midnight UTC of the person's own day, as the stored dates are.
  const invitedAt = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const id = `sent-${email}-${now.getTime()}`;
  const others = roster.invitations.filter((invitation) => invitation.email !== email);
  update({ invitations: [{ id, email, role, invitedAt, status: "pending" }, ...others] });
}

/** Returns its undo, which says whether the invitation is back: not if its email was invited again. */
export function withdrawInvitation(email: string): () => boolean {
  const index = roster.invitations.findIndex((invitation) => invitation.email === email);
  const withdrawn = roster.invitations[index];
  update({ invitations: roster.invitations.filter((invitation) => invitation.email !== email) });

  return () => {
    if (!withdrawn || roster.invitations.some((invitation) => invitation.email === email))
      return false;
    const invitations = [...roster.invitations];
    invitations.splice(index, 0, withdrawn);
    update({ invitations });
    return true;
  };
}

/** After a change that takes away the row the focus was in: the heading of its list. */
export function focusHeading(id: "members" | "invitations") {
  requestAnimationFrame(() => document.getElementById(`${id}-heading`)?.focus());
}
