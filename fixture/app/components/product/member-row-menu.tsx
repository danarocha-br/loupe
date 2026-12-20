"use client";

import { memo, useId, useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@fixture/design-system/components/ui/alert-dialog";
import { Button } from "@fixture/design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuNote,
  DropdownMenuTrigger,
} from "@fixture/design-system/components/ui/dropdown-menu";
import { LineIcon } from "@fixture/design-system/components/ui/line-icon";
import { toast } from "@fixture/design-system/components/ui/toast";

import { ROLE_DESCRIPTIONS } from "@/app/members";

import { changeRole, focusHeading, removeMember } from "./roster";

type MemberRowMenuProps = {
  id: string;
  name: string;
  role: "admin" | "member";
  isSoleAdmin: boolean;
};

// A client product component built from design-system parts: a render-prop
// trigger, menu items in a portal, and a dialog opened from app state. Memoized,
// so an Override inside it must apply without its parent rerendering.
export const MemberRowMenu = memo(function MemberRowMenu({
  id,
  name,
  role,
  isSoleAdmin,
}: MemberRowMenuProps) {
  const [confirming, setConfirming] = useState(false);
  const confirmed = useRef(false);
  const noteId = useId();
  const other = role === "admin" ? "member" : "admin";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" aria-label={`Actions for ${name}`} />}
        >
          <LineIcon
            name="ellipsis"
            className="opacity-70 group-hover/button:opacity-100 group-aria-expanded/button:opacity-100"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent aria-describedby={isSoleAdmin ? noteId : undefined}>
          <DropdownMenuItem
            disabled={isSoleAdmin}
            description={isSoleAdmin ? undefined : ROLE_DESCRIPTIONS[other]}
            onClick={() => {
              changeRole(id, other);
              toast(`${name} is now ${other === "admin" ? "an admin" : "a member"}.`);
            }}
          >
            {other === "admin" ? "Make admin" : "Make member"}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            disabled={isSoleAdmin}
            onClick={() => setConfirming(true)}
          >
            Remove
          </DropdownMenuItem>
          {isSoleAdmin && (
            <DropdownMenuNote id={noteId}>
              The only admin can’t be changed or removed. Make someone else an admin first.
            </DropdownMenuNote>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {/* The row takes this dialog away with it, so it goes once the dialog has closed. */}
      <AlertDialog
        open={confirming}
        onOpenChange={setConfirming}
        onOpenChangeComplete={(open) => {
          if (open || !confirmed.current) return;
          removeMember(id);
          focusHeading("members");
          toast(`${name} was removed.`);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle>Remove {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            They lose access to this organization right away.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                confirmed.current = true;
                setConfirming(false);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
});
