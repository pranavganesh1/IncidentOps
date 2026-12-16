import { Router } from "express";
import { Types } from "mongoose";
import { levels, states, query } from "../../shared/src/contracts";
import { Incident } from "./db";
export const reporting = Router();
reporting.get("/incidents", async (req, r) => {
  const {
    q,
    severity,
    status,
    assigneeId,
    active,
    sort,
    order,
    page,
    pageSize,
  } = query.parse(req.query);
  const filter: Record<string, unknown> = {};
  if (q) filter.$text = { $search: q };
  if (severity) filter.severity = severity;
  if (active)
    filter.status = active === "true" ? { $ne: "Resolved" } : "Resolved";
  if (status) filter.status = status;
  if (assigneeId)
    filter.assigneeId =
      assigneeId === "unassigned" ? null : new Types.ObjectId(assigneeId);
  const dir = order === "asc" ? 1 : -1;
  const [result] = await Incident.aggregate([
    { $match: filter },
    { $project: { events: 0 } },
    {
      $addFields: {
        id: { $toString: "$_id" },
        rank: { $indexOfArray: [[...levels].reverse(), "$severity"] },
      },
    },
    {
      $facet: {
        rows: [
          { $sort: { [sort === "severity" ? "rank" : sort]: dir, _id: dir } },
          { $skip: (page - 1) * pageSize },
          { $limit: pageSize },
        ],
        count: [{ $count: "total" }],
      },
    },
  ]);
  const total = result.count[0]?.total ?? 0;
  r.json({
    data: result.rows,
    meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
});
reporting.get("/analytics", async (_, r) => {
  const now = Date.now();
  const days = Array.from({ length: 14 }, (_, i) => ({
    date: new Date(now - (13 - i) * 86400000).toISOString().slice(0, 10),
    created: 0,
    resolved: 0,
  }));
  const zeros = (keys: readonly string[]): Record<string, number> =>
    Object.fromEntries(keys.map((k) => [k, 0]));
  const data = {
    active: 0,
    resolved: 0,
    critical: 0,
    unassigned: 0,
    severity: zeros(levels),
    status: zeros(states),
    days,
  };
  function bump(at: Date, key: "created" | "resolved") {
    const day = days.find((d) => d.date === at.toISOString().slice(0, 10));
    if (day) day[key]++;
  }
  for await (const row of Incident.find()
    .select(
      "createdAt status severity assigneeId events.at events.kind events.changes",
    )
    .lean()
    .cursor()) {
    data.severity[row.severity]++;
    data.status[row.status]++;
    if (row.status === "Resolved") data.resolved++;
    else {
      data.active++;
      if (row.severity === "Critical") data.critical++;
      if (!row.assigneeId) data.unassigned++;
    }
    bump(row.createdAt, "created");
    for (const e of row.events)
      if (
        e.kind === "status" &&
        e.changes.some((s) => s.endsWith("→ Resolved"))
      )
        bump(e.at, "resolved");
  }
  r.json({ data });
});
