import { Router } from "express";
import { z } from "zod";
import { report, edit, comment, id } from "../../shared/src/contracts";
import { Incident, User } from "./db";
import { fail } from "./errors";
export const incidents = Router();
async function owner(value?: string | null) {
  if (value && !(await User.exists({ _id: value })))
    fail(400, "Unknown assignee");
}
export async function get(key: string) {
  const row = await Incident.findById(id.parse(key));
  if (!row) return fail(404, "Incident not found");
  return row;
}
async function stale(key: string) {
  await get(key);
  fail(409, "Incident changed. Reload before saving.");
}
incidents.post("/", async (req, r) => {
  const data = report.parse(req.body);
  await owner(data.assigneeId);
  const reporterId = r.locals.user.id;
  const row = await Incident.create({
    ...data,
    reporterId,
    events: [
      {
        actorId: reporterId,
        kind: "created",
        changes: [data.severity, ...(data.assigneeId ? [data.assigneeId] : [])],
      },
    ],
  });
  r.status(201).json({ data: row.toObject({ virtuals: true }) });
});
incidents.get("/:id", async (req, r) => {
  r.json({ data: (await get(req.params.id)).toObject({ virtuals: true }) });
});
incidents.delete("/:id", async (req, r) => {
  if (r.locals.user.role !== "admin") fail(403, "Admin required");
  const version = z
    .string()
    .regex(/^[0-9]+$/)
    .transform(Number)
    .parse(req.get("If-Match"));
  const key = id.parse(req.params.id);
  if (!(await Incident.findOneAndDelete({ _id: key, version })))
    await stale(key);
  r.sendStatus(204);
});
async function write(
  key: string,
  version: number | undefined,
  fields: object,
  events: object[],
) {
  // Reserve space for lifecycle changes even when a long history stops accepting comments.
  const limit = (version === undefined ? 12 : 15) * 1024 * 1024;
  const updated = await Incident.findOneAndUpdate(
    {
      _id: key,
      ...(version === undefined ? {} : { version }),
      $expr: { $lt: [{ $bsonSize: "$$ROOT" }, limit] },
    },
    {
      $set: fields,
      $inc: { version: 1 },
      $push: { events: { $each: events } },
    },
    { returnDocument: "after", runValidators: true },
  );
  if (!updated) {
    const current = await get(key);
    if (version !== undefined && current.version !== version) return stale(key);
    fail(413, "Timeline size limit reached");
  }
  return updated.toObject({ virtuals: true });
}
incidents.post("/:id/comments", async (req, r) => {
  const data = await write(id.parse(req.params.id), undefined, {}, [
    { kind: "comment", actorId: r.locals.user.id, ...comment.parse(req.body) },
  ]);
  r.status(201).json({ data });
});
incidents.patch("/:id", async (req, r) => {
  const { version, resolutionNote, ...fields } = edit.parse(req.body);
  const row = await get(req.params.id);
  if (row.version !== version) return stale(row.id);
  await owner(fields.assigneeId);
  const changes: string[] = [];
  const events: object[] = [];
  const add = (kind: string, changes: string[], text?: string) =>
    events.push({ actorId: r.locals.user.id, kind, changes, text });
  const update: Record<string, unknown> = {};
  for (const key of [
    "title",
    "description",
    "severity",
    "assigneeId",
    "status",
  ] as const) {
    const value = fields[key];
    const old = row[key]?.toString() ?? null;
    if (value === undefined || value === old) continue;
    update[key] = value;
    const change =
      key + ": " + (old ?? "Unassigned") + " → " + (value ?? "Unassigned");
    if (key === "status") {
      if (old === "Resolved" && value !== "Open") fail(400, "Reopen first");
      update.resolvedAt = value === "Resolved" ? new Date() : null;
      add("status", [change], resolutionNote);
    } else if (key === "assigneeId") add("assigned", [change]);
    else changes.push(key === "severity" ? change : key + " changed");
  }
  if (changes.length) add("edited", changes);
  r.json({
    data: events.length
      ? await write(row.id, version, update, events)
      : row.toObject({ virtuals: true }),
  });
});
