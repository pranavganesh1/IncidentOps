import { z } from "zod";
export const levels = ["Critical", "High", "Medium", "Low"] as const;
export const states = [
  "Open",
  "Investigating",
  "Identified",
  "Monitoring",
  "Resolved",
] as const;
export const id = z.string().regex(/^[a-f0-9]{24}$/);
const field = (max: number, min = 1) => z.string().trim().min(min).max(max);
export const password = z
  .string()
  .min(10)
  .refine((s) => new TextEncoder().encode(s).length <= 72, "Maximum 72 bytes");
export const login = z.strictObject({
  email: field(254).toLowerCase().email(),
  password,
});
export const register = login.extend({ name: field(80, 2) });
const severity = z.enum(levels),
  status = z.enum(states);
export const report = z.strictObject({
  title: field(160, 3),
  description: field(5000),
  severity,
  assigneeId: id.nullable().optional(),
});
export const edit = report
  .partial()
  .extend({
    version: z.number().int().nonnegative(),
    status: status.optional(),
    resolutionNote: field(1000).optional(),
  })
  .refine(
    (v) => (v.status === "Resolved") === !!v.resolutionNote,
    "Include a resolution note only when resolving",
  );
export const comment = z.strictObject({ text: field(2000) });
export const query = z
  .strictObject({
    q: field(100, 0).optional(),
    severity: severity.optional(),
    status: status.optional(),
    active: z.enum(["true", "false"]).optional(),
    assigneeId: z.union([id, z.literal("unassigned")]).optional(),
    sort: z.enum(["updatedAt", "createdAt", "severity"]).default("updatedAt"),
    order: z.enum(["asc", "desc"]).default("desc"),
    page: z.coerce.number().int().positive().max(1000000).default(1),
    pageSize: z.coerce.number().int().positive().max(100).default(20),
  })
  .refine(
    (v) =>
      !v.active ||
      !v.status ||
      (v.active === "true") === (v.status !== "Resolved"),
    "Use active=false for Resolved and active=true for all other statuses.",
  );
export type Person = { id: string; name: string };
export type User = Person & { email: string; role: "member" | "admin" };
export type Row = z.infer<typeof report> & {
  id: string;
  status: (typeof states)[number];
  version: number;
  reporterId: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
};
export type Detail = Row & {
  events: {
    actorId: string;
    at: string;
    kind: string;
    text?: string;
    changes: string[];
  }[];
};
export type Stats = {
  active: number;
  critical: number;
  unassigned: number;
  resolved: number;
  severity: Record<string, number>;
  status: Record<string, number>;
  days: { date: string; created: number; resolved: number }[];
};
