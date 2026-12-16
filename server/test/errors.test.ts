import "./setup";
import app from "../src/app";
import request from "supertest";
import { it, expect, vi } from "vitest";
import jwt from "jsonwebtoken";
import { User } from "../src/db";
import { env } from "../src/env";
it("rejects expired and invalid tokens, oversized and malformed bodies", async () => {
  const token = jwt.sign({ sub: "a".repeat(24) }, env.JWT_SECRET, {
    expiresIn: -1,
  });
  for (const value of [token, "bad"])
    await request(app)
      .get("/api/users")
      .set("Cookie", "session=" + value)
      .expect(401);
  await request(app).post("/api/auth/login").type("json").send("{").expect(400);
  await request(app)
    .post("/api/auth/login")
    .send({ text: "x".repeat(34000) })
    .expect(413);
  await request(app)
    .post("/api/auth/login")
    .set("Content-Type", "application/json; charset=latin1")
    .send("{}")
    .expect(400);
  await request(app)
    .post("/api/auth/login")
    .type("text")
    .send("text")
    .expect(400);
});
it("sanitizes failures and checks input before writes", async () => {
  const a = request.agent(app);
  await a
    .post("/api/auth/register/")
    .send({
      name: "Sam",
      email: "sam@example.test",
      password: "temporary-sample",
    })
    .expect(201);
  await a.get("/api/incidents/invalid").expect(400);
  await a.get("/api/incidents/" + "f".repeat(24)).expect(404);
  await a
    .post("/api/incidents")
    .send({
      title: "sample",
      description: "description",
      severity: "Low",
      $set: { role: "admin" },
    })
    .expect(400);
  const mock = vi.spyOn(User, "findById").mockImplementationOnce(() => {
    throw Error("private detail");
  });
  try {
    const res = await a.get("/api/users").expect(500);
    expect(res.text).not.toContain("private detail");
  } finally {
    mock.mockRestore();
  }
});
it("rate limits repeated authentication attempts", async () => {
  const a = request(app);
  for (let i = 0; i < 25; i++) {
    const response = await a.post("/api/auth/login").send({});
    if (response.status === 429) break;
    expect(response.status).toBe(400);
  }
  await a.post("/api/auth/login").send({}).expect(429);
});
