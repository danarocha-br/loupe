import type { Role } from "./members";

export type Invitation = {
  id: string;
  email: string;
  role: Role;
  invitedAt: Date;
  status: "pending" | "expired";
};

// Newest first.
export const invitations: Invitation[] = [
  { id: "i1", email: "eva@example.com", role: "member", invitedAt: new Date("2026-10-21"), status: "pending" },
  { id: "i2", email: "fabio@example.com", role: "admin", invitedAt: new Date("2026-09-03"), status: "expired" },
];
