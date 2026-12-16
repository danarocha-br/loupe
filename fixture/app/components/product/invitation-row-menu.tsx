"use client";

import { Button } from "@fixture/design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@fixture/design-system/components/ui/dropdown-menu";
import { LineIcon } from "@fixture/design-system/components/ui/line-icon";
import { toast } from "@fixture/design-system/components/ui/toast";

import { focusHeading, sendInvitation, withdrawInvitation } from "./roster";

type InvitationRowMenuProps = {
  email: string;
  role: "admin" | "member";
  status: "pending" | "expired";
};

// The same trigger JSX as MemberRowMenu, from another file: another call site of
// Button, so a group Override on one leaves the other alone.
export function InvitationRowMenu({ email, role, status }: InvitationRowMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" aria-label={`Actions for ${email}`} />}
      >
        <LineIcon
          name="ellipsis"
          className="opacity-70 group-hover/button:opacity-100 group-aria-expanded/button:opacity-100"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem
          onClick={() => {
            sendInvitation(email, role);
            focusHeading("invitations");
            toast(`Invitation sent again to ${email}.`);
          }}
        >
          Resend invitation
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="destructive"
          onClick={() => {
            const restore = withdrawInvitation(email);
            focusHeading("invitations");
            toast(
              status === "pending"
                ? `Invitation to ${email} revoked.`
                : `Invitation to ${email} removed from the list.`,
              {
                undo: () => {
                  const restored = restore();
                  focusHeading("invitations");
                  toast(
                    restored
                      ? `Invitation to ${email} restored.`
                      : `${email} has already been invited again.`,
                  );
                },
              },
            );
          }}
        >
          {status === "pending" ? "Revoke invitation" : "Remove from the list"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
