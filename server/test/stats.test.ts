import "./setup";
import request from "supertest";
import app from "../src/app";
import { it, expect } from "vitest";
it("filters before pagination and counts resolutions after reopening", async () => {
  const a = request.agent(app);
  await a
    .post("/api/auth/register")
    .send({
      name: "Mo",
      email: "stats@example.org",
      password: "stats-password",
    })
    .expect(201);
  const url = "/api/incidents";
  for (const severity of ["Critical", "Critical", "Low"])
    await a
      .post(url)
      .send({ severity, title: "Checkout timeout", description: "Cache" })
      .expect(201);
  const pages = [];
  for (const page of [1, 2]) {
    const { body } = await a
      .get(url)
      .query({
        page,
        pageSize: 1,
        sort: "severity",
        q: "Cache",
        assigneeId: "unassigned",
        active: true,
        severity: "Critical",
      })
      .expect(200);
    expect(body.meta.total).toBe(2);
    expect(body.data[0]).not.toHaveProperty("events");
    pages.push(body.data[0].id);
  }
  expect(new Set(pages).size).toBe(2);
  for (const status of ["Resolved", "Open"]) {
    const active = status !== "Resolved";
    await a.get(url).query({ status, active: !active }).expect(400, {
      error: {
        code: "INVALID_REQUEST",
        message: "Use active=false for Resolved and active=true for all other statuses.",
        fieldErrors: {},
      },
    });
    await a.get(url).query({ status, active }).expect(200);
  }
  for (const version of [0, 1, 2])
    await a
      .patch(url + "/" + pages[0])
      .send(
        version === 1
          ? { version, status: "Open" }
          : { version, status: "Resolved", resolutionNote: "Recovered" },
      )
      .expect(200);
  const {
    body: { data },
  } = await a.get("/api/analytics").expect(200);
  expect(data).toMatchObject({
    active: 2,
    resolved: 1,
    critical: 1,
    unassigned: 2,
  });
  expect(data.days).toHaveLength(14);
  expect(data.days.at(-1)).toMatchObject({ created: 3, resolved: 2 });
});
