import "./setup";
import request from "supertest";
import app from "../src/app";
import { User } from "../src/db";
import { it, expect } from "vitest";
it("tracks changes and prevents stale writes and unauthorized deletion", async () => {
  const a = request.agent(app);
  const uid = (
    await a
      .post("/api/auth/register")
      .send({
        name: "Mo",
        email: "mo@example.net",
        password: "development-test",
      })
  ).body.data.id;
  const row = (
    await a
      .post("/api/incidents")
      .send({ title: "Checkout", description: "Timeout", severity: "High" })
      .expect(201)
  ).body.data;
  const path = "/api/incidents/" + row.id;
  let version = 0;
  for (const fields of [
    { events: [] },
    { assigneeId: "0".repeat(24) },
    { status: "Resolved" },
  ])
    await a
      .patch(path)
      .send({ version, ...fields })
      .expect(400);
  for (const fields of [
    { assigneeId: uid },
    { severity: "Critical", title: "Timeout" },
    { status: "Investigating" },
    { status: "Resolved", resolutionNote: "Fixed" },
    { status: "Open" },
    { assigneeId: null },
  ]) {
    const { body } = await a
      .patch(path)
      .send({ version, ...fields })
      .expect(200);
    expect(body.data.version).toBe(++version);
  }
  await a
    .post(path + "/comments")
    .send({ text: "Watching" })
    .expect(201);
  await a.patch(path).send({ version, title: "stale" }).expect(409);
  const { body } = await a.get(path).expect(200);
  expect(body.data).toMatchObject({
    resolvedAt: null,
    status: "Open",
    assigneeId: null,
  });
  expect(body.data.events).toHaveLength(8);
  expect(body.data.events[4].text).toBe("Fixed");
  await a.delete(path).set("If-Match", "7").expect(403);
  await User.updateOne({ _id: uid }, { role: "admin" });
  await a.delete(path).set("If-Match", "6").expect(409);
  await a.delete(path).set("If-Match", "7").expect(204);
  await a.get(path).expect(404);
});
