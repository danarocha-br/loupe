"use client";

import { Button } from "@fixture/design-system/components/ui/button";
import {
  Dialog,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@fixture/design-system/components/ui/dialog";
import { InputField, SelectField } from "@fixture/design-system/components/ui/input-group";
import { toast } from "@fixture/design-system/components/ui/toast";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/app/members";

import { sendInvitation, useRoster } from "./roster";

type InviteMemberDialogProps = {
  /** The button that opens it. */
  children: ReactElement;
};

const ROLES = (["member", "admin"] as const).map((role) => ({
  value: role,
  label: ROLE_LABELS[role],
  description: ROLE_DESCRIPTIONS[role],
}));

// As long as Orbix waits after the last key before it asks its server.
const CHECK_DEBOUNCE_MS = 400;

// Checked against the page's own roster: the demo has no server, so nothing is sent. An expired
// invitation stops no one: sending takes its place.
export function InviteMemberDialog({ children }: InviteMemberDialogProps) {
  const { members, invitations } = useRoster();
  const field = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [checked, setChecked] = useState("");
  const [role, setRole] = useState<"admin" | "member">("member");
  const [refused, setRefused] = useState(false);

  const email = typed.trim().toLowerCase();
  // A name, then a domain of two labels or more, none empty: `name@company..com` is not one.
  const whole = /^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]+$/.test(email);
  const taken = (address: string) =>
    members.some((member) => member.email === address)
      ? "Already a member of this organization. Enter another email."
      : invitations.some((sent) => sent.email === address && sent.status === "pending")
        ? "Already invited. Resend it from the list of invitations, or enter another email."
        : undefined;
  const settled = whole && checked === email;
  const message = settled ? taken(checked) : undefined;

  const status = () => {
    if (!whole) return refused ? "error" : undefined;
    if (!settled) return "checking";
    return message ? "warning" : "valid";
  };

  useEffect(() => {
    const timer = setTimeout(() => setChecked(email), CHECK_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [email]);

  const change = (next: boolean) => {
    setOpen(next);
    if (next) return;
    setTyped("");
    setChecked("");
    setRole("member");
    setRefused(false);
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger render={children} />
      <DialogContent>
        <DialogTitle>Invite member</DialogTitle>
        <DialogDescription>
          Send someone an email with a link to join this organization.
        </DialogDescription>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            // Sent before the check came back: it answers now, and nothing goes out.
            if (!whole || taken(email)) {
              setRefused(!whole);
              setChecked(email);
              field.current?.focus();
              return;
            }
            sendInvitation(email, role);
            toast(`Invitation sent to ${email}.`);
            change(false);
          }}
        >
          <div className="mt-5 grid gap-4">
            <InputField
              ref={field}
              label="Email"
              name="email"
              autoComplete="off"
              icon="mail"
              type="email"
              required
              placeholder="name@company.com"
              value={typed}
              onChange={(event) => setTyped(event.currentTarget.value)}
              status={status()}
              message={refused && !whole ? "Enter an email like name@company.com." : message}
            />
            <SelectField
              label="Role"
              icon="shield"
              value={role}
              onValueChange={(next) => setRole(next === "admin" ? "admin" : "member")}
              options={ROLES}
            />
          </div>
          <DialogFooter>
            <DialogCancel>Cancel</DialogCancel>
            <Button type="submit">Send invitation</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
