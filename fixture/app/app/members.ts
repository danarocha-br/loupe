export type Role = "admin" | "member";

export const ROLE_LABELS: Record<Role, string> = { admin: "Admin", member: "Member" };

/** What each role is for, said wherever one is chosen. */
export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: "Full access, including members and settings.",
  member: "Can use agents, conversations and knowledge.",
};

export type Member = {
  id: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: Date;
  /** Their avatar's colour, as the identity provider would draw it. */
  tone: "pear" | "blush" | "ice" | "sand";
};

export const members: Member[] = [
  { id: "m1", name: "Ana Souza", email: "ana@example.com", role: "admin", joinedAt: new Date("2026-03-02"), tone: "pear" },
  { id: "m2", name: "Bruno Lima", email: "bruno@example.com", role: "member", joinedAt: new Date("2026-03-18"), tone: "blush" },
  { id: "m3", name: "Carla Dias", email: "carla@example.com", role: "member", joinedAt: new Date("2026-05-07"), tone: "ice" },
  { id: "m4", name: "Diego Alves", email: "diego@example.com", role: "member", joinedAt: new Date("2026-08-24"), tone: "sand" },
];
